import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { getQuickJS } from "quickjs-emscripten";
import { makeProject, templates } from "../src/templates";
import { validateProject } from "../src/projectFile";
import { readGeometry } from "../src/geometryIO";
import { instruction, proposal } from "../src/ai/proposal";
import { ask, endpoint, providers, type Provider } from "../src/ai/provider";
import { prepare, simulate } from "../src/physics/motion";
import { quickEngine } from "../src/runtime/quick";
import { solve } from "../src/circuits";
import { wheelInputs } from "../src/learning/warehouse";
import { dimensions } from "../src/mesh";
import type { Project } from "../src/lab";

test("templates survive project import, including shaft mounts and program sources", () => {
  templates.forEach((_, i) => {
    const p = makeProject(i);
    const restored = validateProject(JSON.parse(JSON.stringify(p)));
    assert.equal(restored.items.length, p.items.length);
    assert.deepEqual(restored.links, p.links);
    assert.deepEqual(restored.programs, p.programs);
  });
  const p = makeProject(0);
  for (const bad of [
    { apiKey: "leak" },
    { programs: [] },
    { warehouse: { robots: 1000 } },
    { pcb: {} },
    { links: [{ from: "uno.D30", to: "led.Anode", color: "#000000" }] },
    { items: [...p.items, p.items[0]] },
  ])
    assert.throws(() => validateProject({ ...p, ...bad }));
});

test("Wired drive couples program outputs, motor current, wheel speed, back EMF and braking", async () => {
  const p = makeProject(4),
    rigs = prepare(p);
  const vm = quickEngine(await getQuickJS(), { language: 0, prefix: "D", code: p.programs[0] });
  try {
    let state,
      frame = solve(p);
    for (let tick = 0; tick <= 95; tick++) {
      const ms = tick * 10;
      const { outputs } = vm.advance({ ms, inputs: {} });
      frame = solve(p, { "uno.D13": outputs.D13 }, frame, 0.01, state?.backEmf);
      state = simulate(rigs, state, ms / 1000, true, frame);
      assert.deepEqual(frame.issues, []);
      const drive = wheelInputs(p, frame, state);
      if (tick === 45) {
        assert.ok(drive.left > 0.4);
        assert.ok(state.backEmf.motor > 4);
      }
      if (tick === 95) assert.ok(Math.abs(drive.right) < 0.05);
    }
  } finally {
    vm.close();
  }
});

const tetra = "v 0 0 0\nv 12 0 0\nv 0 24 0\nv 0 0 36\nf 1 3 2\nf 1 2 4\nf 2 3 4\nf 3 1 4\n";
test("OBJ and STL import preserve scale and topology and reject empty geometry", async () => {
  const obj = await readGeometry(new File([tetra], "weight.obj"), 10);
  assert.deepEqual(dimensions(obj), [120, 240, 360]);
  assert.equal(obj.vertices.length, 4);
  assert.equal(obj.faces.length, 4);
  const stl =
    "solid test\nfacet normal 0 0 1\nouter loop\nvertex 0 0 0\nvertex 20 0 0\nvertex 0 10 0\nendloop\nendfacet\nendsolid test";
  assert.deepEqual(dimensions(await readGeometry(new File([stl], "flag.stl"))), [20, 10, 0]);
  await assert.rejects(readGeometry(new File([""], "empty.obj")));
});

test("every starter GLB imports with materials and fits the project store", async () => {
  const path = new URL("../../assets/", import.meta.url);
  let count = 0;
  for (const dir of await readdir(path, { withFileTypes: true })) {
    if (!dir.isDirectory()) continue;
    const file = await readFile(new URL(dir.name + "/model.glb", path));
    const mesh = await readGeometry(new File([file], "part.glb"));
    const dims = dimensions(mesh);
    assert.ok(Math.max(...dims) > 1 && Math.max(...dims) < 500, dir.name + " expected mm, got " + dims);
    if (dir.name === "uno-r3") assert.ok(mesh.faceColors?.length);
    const p = makeProject(3);
    p.items[1].mesh = mesh;
    const restored = validateProject(p);
    assert.ok(prepare(restored).get("motor")!.inertia > 0);
    count++;
  }
  assert.equal(count, 26);
});

const add = (kind: string, id: string) => ({ op: "add", id, kind, pos: [2, 3, 5] });
const wire = (from: string, to: string) => ({ op: "wire", from, to });
const draft = (actions: unknown[], p: Project = makeProject(2)) =>
  proposal(JSON.stringify({ explanation: "Assemble", actions }), p);
test("AI changes are atomic. Unsafe operations, broken wiring and missing returns fail closed", () => {
  const base = makeProject(2),
    original = structuredClone(base);
  const basic = [
    add("uno", "u"),
    add("led", "l"),
    add("resistor", "r"),
    wire("u.D13", "r.1"),
    wire("r.2", "l.Anode"),
    wire("l.Cathode", "u.GND"),
  ];
  const result = draft(
    [...basic, { op: "program", language: "JavaScript", code: "digitalWrite(13,HIGH)" }],
    base,
  );
  assert.equal(result.doc.language, 2);
  assert.ok(solve(result.doc, { "u.D13": 5 }).leds.l > 0.4);
  const motor = draft([
    add("motor", "m"),
    add("wheel", "w"),
    { op: "mount", motor: "m", load: "w", source: "manual", mass: 200, offset: [20, 0, 30] },
  ]);
  assert.equal(motor.doc.items[0].motor!.loadId, "w");
  for (const action of [
    add("bogus", "bad"),
    add("uno", "u"),
    add("driver", "d"),
    wire("u.5V", "u.GND"),
    wire("u.D555", "l.Cathode"),
    { op: "share" },
    { op: "run" },
    { ...add("led", "x"), script: "run()" },
  ])
    assert.throws(() => draft([...basic, action], base));
  assert.deepEqual(base, original);
});

test("BYOK sends only opted-in context and uses direct non-redirecting requests", async (t) => {
  const p = makeProject(0);
  p.items[0].name = "PRIVATE_LABEL";
  p.programs[0] = "PRIVATE_SOURCE";
  const system = instruction(true, p, true, false);
  assert.ok(!system.includes("PRIVATE_") && system.includes("uno.D13"));
  assert.ok(instruction(false, p, false, true).includes("PRIVATE_SOURCE"));
  const key = "synthetic-token-value",
    messages = [{ role: "user" as const, content: "hello" }];
  let seen = 0;
  t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    seen++;
    assert.ok(!url.includes(key) && !String(init.body).includes(key));
    assert.equal(init.redirect, "error");
    assert.equal(init.credentials, "omit");
    assert.ok(JSON.stringify(init.headers).includes(key));
    return Response.json({
      choices: [{ message: { content: "ok" } }],
      content: [{ type: "text", text: "ok" }],
      candidates: [{ content: { parts: [{ text: "ok" }] } }],
    });
  });
  for (const provider of Object.keys(providers) as Provider[]) {
    const settings = { provider, ...providers[provider], key };
    if (provider === "Custom") {
      settings.base = "https://ai.example.edu/v1";
      settings.model = "test";
    }
    assert.equal(await ask(settings, system, messages, new AbortController().signal), "ok");
  }
  assert.equal(seen, 6);
  assert.throws(() =>
    endpoint({ provider: "Custom", key, model: "m", base: "http://insecure.example/v1" }),
  );
  assert.throws(() =>
    endpoint({ provider: "Ollama", key, model: "m", base: "https://external.example" }),
  );
});

import { advance as travel, cast, RADIUS, createWorld } from "../src/learning/warehouse";
import { barriers, METRES } from "../src/learning/floor";
import { boardInputs } from "../src/boardInputs";

test("Obstacle stop drives a two-channel bridge from the actual sonar net and brakes at 20 cm", async () => {
  const p = makeProject(5),
    rigs = prepare(p),
    uno = p.items.find((i) => i.id === "uno")!;
  const engine = await getQuickJS();
  for (const language of [2, 0]) {
    const world = createWorld(barriers(p.warehouse!), 1, "motors"),
      rover = world.robots[0];
    const range = () => Math.max(0, cast(world, rover, rover.yaw).range - RADIUS) * METRES;
    const vm = quickEngine(engine, { language, code: p.programs[language], prefix: "D" });
    let frame = solve(p),
      state;
    const inputs = (metres: number) => boardInputs(p, uno, frame, metres);
    try {
      for (let step = 0; step < 350; step++) {
        const { outputs } = vm.advance({ ms: step * 20, inputs: inputs(range()) });
        const pins = Object.fromEntries(
          Object.entries(outputs).map(([pin, value]) => ["uno." + pin, value]),
        );
        frame = solve(p, pins, frame, 0.02, state?.backEmf);
        assert.deepEqual(frame.issues, []);
        state = simulate(rigs, state, step * 0.02, true, frame);
        const w = wheelInputs(p, frame, state);
        travel(world, 0.02, w.left, w.right);
      }
      assert.ok(Math.abs(range() - 0.2) < 0.02, "Measured " + range() + " metres at rest");
      assert.equal(rover.collisions, 0);
      assert.ok(Math.abs(rover.speed) < 0.001);
      for (const metres of [0.5, 0.2, 0.15, 0]) {
        const result = vm.advance({
          ms: 7000 + Math.round((1 - metres) * 1000),
          inputs: inputs(metres),
        });
        assert.equal(result.outputs.D5 > 0, metres > 0.2);
        assert.equal(result.outputs.D6, result.outputs.D5);
      }
      const missing = { ...p, links: p.links.filter((l) => l.from !== "uno.D2") };
      assert.equal(boardInputs(missing, uno, solve(missing), 0.5).ECHO_D3, undefined);
    } finally {
      vm.close();
    }
  }
});
