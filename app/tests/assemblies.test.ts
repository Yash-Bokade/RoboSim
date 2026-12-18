import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { Box3, Matrix4, Quaternion, Vector3 } from "three";
import { getQuickJS } from "quickjs-emscripten";
import { boardInputs } from "../src/boardInputs";
import { solve } from "../src/circuits";
import { connections } from "../src/connections";
import { assemblies, assemblyKinds } from "../src/gallery/assemblies";
import { assemblyGroups } from "../src/gallery/assemblyGroups";
import { modelPin } from "../src/gallery/assemblyGeometry";
import { getHardware, hardwareItem } from "../src/gallery/hardware";
import { METRES } from "../src/learning/floor";
import { advance, cast, createWorld, RADIUS, wheelInputs } from "../src/learning/warehouse";
import { massProperties, radiusSquared } from "../src/physics/mass";
import { prepare, simulate, type Mechanics } from "../src/physics/motion";
import { attach, detach, poseAt } from "../src/physics/shaft";
import { quickEngine } from "../src/runtime/quick";

const byId = (id: string) => assemblies.find((e) => e.id === id)!.create();

test("Original assemblies partition every GLB node exactly once and preserve the rest pose", async () => {
  for (const [id, dir] of [
    ["scout", "rover"],
    ["bench", "bench"],
  ]) {
    const bytes = await readFile(new URL("../../examples/" + dir + "/assembly.glb", import.meta.url));
    const glb = JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)).toString());
    const names = byId(id).items.flatMap((item) => {
      const model = item.modelId!;
      const group = assemblyGroups[model];
      assert.equal(assemblyKinds[model], item.kind);
      assert.ok(new Vector3(...item.pos).distanceTo(new Vector3(...group.origin)) < 1e-9);
      assert.ok(item.rot.every((angle) => angle === 0));
      // Validate the same millimetre envelope the rigid-body solver uses
      // against every primitive at its original GLB placement.
      const rendered = new Box3();
      for (const name of group.names) {
        const node = glb.nodes.find((n: { name: string }) => n.name === name);
        const transform = new Matrix4().compose(
          new Vector3(...(node.translation ?? [0, 0, 0])),
          new Quaternion(...(node.rotation ?? [0, 0, 0, 1])),
          new Vector3(...(node.scale ?? [1, 1, 1])),
        );
        for (const prim of glb.meshes[node.mesh].primitives) {
          const xyz = glb.accessors[prim.attributes.POSITION];
          rendered.union(
            new Box3(new Vector3(...xyz.min), new Vector3(...xyz.max)).applyMatrix4(transform),
          );
        }
      }
      const loaded = massProperties(item)
        .bounds.clone()
        .translate(new Vector3(...item.pos));
      for (const end of ["min", "max"] as const)
        assert.ok(rendered[end].multiplyScalar(1000).distanceTo(loaded[end]) < 0.002, model + " " + end);
      return group.names;
    });
    assert.deepEqual(names.sort(), glb.nodes.map((n: { name: string }) => n.name).sort());
  }
});

test("First Light jumpers seat exactly, carry current and open when unplugged", async () => {
  const doc = byId("bench");
  assert.equal(connections(doc).children.length, 0);
  doc.items.find((i) => i.id === "W1")!.pos[1] += 4;
  assert.equal(connections(doc).children.length, 2);
  const vm = quickEngine(await getQuickJS(), { prefix: "D", code: doc.programs[0], language: 0 });
  try {
    const at = (ms: number) => solve(doc, { "U1.D13": vm.advance({ ms, inputs: {} }).outputs.D13 });
    assert.ok(at(0).leds.L1 > 0.4);
    assert.equal(at(550).leds.L1, 0);
    doc.links.shift();
    assert.equal(at(1100).leds.L1, 0);
  } finally {
    vm.close?.();
  }
});

test("Scout and loose TT tires sit on their output seats with the correct moment of inertia", () => {
  const doc = byId("scout");
  const frame = solve(doc);
  const rigs = prepare(doc);
  const mechanics = simulate(rigs, undefined, 0.25, true, frame);
  const speeds = wheelInputs(doc, frame, mechanics);
  assert.ok(speeds.left > 0.2);
  assert.equal(speeds.left, speeds.right);
  assert.ok(Math.abs(speeds.left - mechanics.shafts.get("left")!.omega * 0.0315) < 1e-9);
  for (const side of ["left", "right"]) {
    const s = rigs.get(side)!;
    const center = new Vector3(...assemblyGroups["scout:" + side + "Wheel"].origin);
    assert.ok(poseAt(s, Math.PI / 2).position.distanceTo(center) < 1e-9);
    assert.ok(Math.abs(s.inertia - (2e-6 + (0.038 * 0.0315 ** 2) / 2)) < 1e-12);
    const loose = hardwareItem(getHardware("tt-wheel")!, "loose");
    const detached = detach(doc, side);
    detached.items.push(loose);
    const remounted = prepare(attach(detached, side, "loose")).get(side)!;
    const pose = poseAt(remounted, 0);
    assert.ok(pose.center.distanceTo(center) < 1e-9);
    assert.ok(pose.position.distanceTo(s.pivot) < 1e-9);
    assert.ok(
      Math.abs(radiusSquared(massProperties(loose), new Vector3(0, 1, 0)) - 31.5 ** 2 / 2) < 1e-9,
    );
  }
});

test("All 18 Scout programs drive the physical bridge via the wired Uno, including actual sonar feedback", async () => {
  const module = await getQuickJS();
  const lessons = assemblies.filter((e) => e.id.startsWith("scout-"));
  assert.ok(lessons.length >= 18);
  assert.equal(new Set(lessons.map((e) => e.create().programs[2])).size, lessons.length);
  for (const example of lessons) {
    const doc = example.create();
    const board = doc.items.find((i) => i.kind === "uno")!;
    for (const link of doc.links)
      for (const endpoint of [link.from, link.to]) {
        const [id, pin] = endpoint.split(".");
        const model = doc.items.find((i) => i.id === id)!.modelId;
        if (model) assert.ok(modelPin(model, pin), endpoint);
      }
    const vm = quickEngine(module, {
      prefix: "D",
      language: doc.language,
      code: doc.programs[doc.language],
    });
    const rigs = prepare(doc);
    const world = createWorld(new Set(doc.warehouse!.obstacles), 1, "motors");
    const rover = world.robots[0];
    let frame = solve(doc),
      state: Mechanics | undefined;
    let powered = false;
    try {
      const duration = 10000;
      for (let ms = 0; ms <= duration; ms += 40) {
        const range = (cast(world, rover, rover.yaw).range - RADIUS) * METRES;
        const inputs = boardInputs(doc, board, frame, range);
        assert.equal(inputs.ECHO_D3, range > 4 ? undefined : range);
        const { outputs } = vm.advance({ ms, inputs });
        const pins = Object.fromEntries(Object.entries(outputs).map(([k, v]) => ["uno." + k, v]));
        frame = solve(doc, pins, frame, 0.04, state?.backEmf);
        assert.deepEqual(frame.issues, [], example.id);
        state = simulate(rigs, state, ms / 1000, true, frame);
        const { left, right } = wheelInputs(doc, frame, state);
        powered ||= Math.abs(left) + Math.abs(right) > 0.01;
        advance(world, 0.04, left, right);
      }
      assert.ok(powered, example.id);
      assert.equal(rover.collisions, 0, example.id);
      if (example.id === "scout-avoid") assert.ok(rover.x > 8);
      if (example.id === "scout-echo-odometer") assert.ok(Math.abs(rover.travelled - 0.6) < 0.02);
      if (example.id === "scout-spin" || example.id === "scout-radar") {
        assert.equal(rover.travelled, 0);
        assert.ok(Math.abs(state!.shafts.get("left")!.omega) > 1);
      }
      if (example.id === "scout-dock") {
        const gap = (cast(world, rover, rover.yaw).range - RADIUS) * METRES;
        assert.ok(Math.abs(gap - 0.15) < 0.01, String(gap));
      }
    } finally {
      vm.close?.();
    }
  }
});
