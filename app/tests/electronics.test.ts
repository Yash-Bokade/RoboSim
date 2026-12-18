import assert from "node:assert/strict";
import { test } from "node:test";
import { readFile } from "node:fs/promises";
import { loadPyodide } from "pyodide";
import { getQuickJS } from "quickjs-emscripten";
import { boardInputs } from "../src/boardInputs";
import { solve } from "../src/circuits";
import { electronics } from "../src/gallery/electronics";
import { prepare, simulate, type Mechanics } from "../src/physics/motion";
import { validateProject } from "../src/projectFile";
import { quickEngine } from "../src/runtime/quick";
import type { Engine, Program } from "../src/runtime/types";

function near(actual: number, expected: number, tolerance = 0.01) {
  assert.ok(
    Math.abs(actual - expected) <= tolerance,
    "Expected " + expected + " ± " + tolerance + ", measured " + actual,
  );
}

// Advance simulation time in 20 ms steps, using the circuit itself as input to
// the controller and carrying charge, latch state and motor back EMF forward.
function bench(id: string, engine?: (program: Program) => Engine) {
  const example = electronics.find((e) => e.id === "el-" + id)!;
  const doc = validateProject(JSON.parse(JSON.stringify(example.create())));
  const board = doc.items.find((item) => ["uno", "esp", "pico"].includes(item.kind));
  const vm =
    board &&
    engine?.({
      language: doc.language,
      code: doc.programs[doc.language],
      prefix: board.kind === "pico" ? "GP" : board.kind === "esp" ? "GPIO" : "D",
    });
  const serial: string[] = [];
  const item = (key: string) => doc.items.find((i) => i.id === key)!;
  const rigs = prepare(doc);
  let frame = solve(doc),
    t = 0,
    mechanics: Mechanics | undefined;
  function run(ms = 20) {
    for (let dt = 0; dt < ms; dt += 20) {
      const response = board && vm?.advance({ ms: t, inputs: boardInputs(doc, board, frame, 0) });
      const pins: Record<string, number> = {};
      if (response && board) {
        for (const [pin, value] of Object.entries(response.outputs)) pins[board.id + "." + pin] = value;
        serial.push(...response.serial);
      }
      t += 20;
      frame = solve(doc, pins, frame, 0.02, mechanics?.backEmf);
      assert.deepEqual(frame.issues, [], id + " at " + t + " ms");
      mechanics = simulate(rigs, mechanics, t / 1000, true, frame);
    }
    return frame;
  }
  return {
    run,
    serial,
    item,
    set: (key: string, closed = true) => {
      item(key).closed = closed;
    },
    close: () => vm?.close?.(),
    angle: (key: string) => (mechanics!.shafts.get(key)!.angle * 180) / Math.PI,
  };
}

test("All electronics labs open as independent projects with a complete schematic", () => {
  assert.ok(electronics.length >= 44);
  const sources = new Set<string>();
  for (const example of electronics) {
    const p = validateProject(JSON.parse(JSON.stringify(example.create())));
    assert.equal(p.exampleId, example.id);
    assert.equal(p.title, example.title);
    assert.ok(p.items.some((item) => item.id === example.focus));
    assert.deepEqual(solve(p).issues, [], example.title);
    assert.ok(
      p.items.every(
        (i) =>
          i.schematic && p.links.some((l) => [l.from, l.to].some((key) => key.startsWith(i.id + "."))),
      ),
    );
    const source = p.programs[p.language];
    assert.ok(source && !sources.has(source));
    sources.add(source);
    p.items[0].pos[0] = 999;
    assert.notEqual(example.create().items[0].pos[0], 999);
  }
});

test("Resistive circuits satisfy each stated current and voltage target", () => {
  const ohm = bench("ohm");
  near(ohm.run().current!.R1 * 1000, 5);
  ohm.item("R1").resistance = 2000;
  near(ohm.run().current!.R1 * 1000, 2.5);
  near(bench("split").run().voltage["R2.1"], 2);
  const load = bench("load");
  near(load.run().voltage["R2.1"], 2.5);
  load.set("load");
  near(load.run().voltage["R2.1"], 1.67);
  const branches = bench("branches").run().current!;
  near(branches.cell * 1000, 15);
  near(branches.R1 * 1000, 10);
  near(branches.R2 * 1000, 5);
  const bridge = bench("bridge");
  near(bridge.run().current!.R5, 0, 1e-9);
  bridge.item("R4").resistance = 3000;
  assert.ok(Math.abs(bridge.run().current!.R5) > 0.0001);
  near(bench("stack").run().current!.R1 * 1000, 4.5);
  near(bench("shunt").run().voltage["R2.1"], 0.1);
});

test("LED circuits respond to series, parallel, bypass, interlock and strip wiring", () => {
  const series = bench("series-light");
  near(series.run().current!.led * 1000, 8.33);
  series.item("cell").supply = 3;
  assert.deepEqual(series.run().leds, { led: 0, led2: 0 });
  const panel = bench("side-by-side");
  let light = panel.run().leds;
  assert.ok(light.led > light.led3);
  panel.item("R2").resistance = 330;
  light = panel.run().leds;
  near(light.led, light.led3);
  const bypass = bench("bypass");
  near(bypass.run().current!.led * 1000, 3, 0.1);
  bypass.set("key");
  near(bypass.run().current!.led * 1000, 8.8, 0.1);
  const lock = bench("interlock");
  assert.equal(lock.run().leds.led3, 0);
  lock.set("guard");
  assert.ok(lock.run().leds.led3 > 0);
  lock.set("permit", false);
  assert.equal(lock.run().leds.led3, 0);
  const alarm = bench("parallel-alarm");
  for (const a of [false, true])
    for (const b of [false, true]) {
      alarm.set("stationA", a);
      alarm.set("stationB", b);
      assert.equal(alarm.run().leds.led > 0, a || b);
    }
  assert.ok(bench("strips").run().leds.led2 > 0);
  const rails = bench("rails");
  assert.equal(rails.run().leds.led3, 0);
  rails.set("tie");
  light = rails.run().leds;
  assert.ok(light.led > 0 && light.led3 > 0);
});

test("Transient labs charge, discharge, lag, retain memory, time pulses and move the servo", () => {
  near(bench("time").run(1000).voltage["C1.+"], 3.15, 0.04);
  const reserve = bench("reservoir");
  const on = reserve.run(3000).leds.led;
  reserve.set("feed", false);
  const fading = reserve.run(500).leds.led;
  assert.ok(on > fading && fading > 0);
  const lag = bench("lag").run(500).voltage;
  assert.ok(lag["C1.+"] > lag["C2.+"] && lag["C2.+"] > 0);
  const threshold = bench("threshold");
  assert.ok(threshold.run().leds.led2 > 0);
  threshold.set("trip");
  assert.equal(threshold.run().leds.led2, 0);
  const clock = bench("clock");
  let last = false,
    pulses = 0;
  for (let i = 0; i < 150; i++) {
    const high = clock.run().leds.led2 > 0;
    if (high && !last) pulses++;
    last = high;
  }
  assert.ok(pulses >= 3);
  const latch = bench("latch");
  latch.set("set");
  latch.run();
  latch.set("set", false);
  assert.ok(latch.run().leds.led3 > 0);
  latch.set("reset");
  assert.equal(latch.run().leds.led3, 0);
  const pulse = bench("one-shot");
  pulse.run(300);
  pulse.set("start", false);
  assert.ok(pulse.run(2000).leds.led > 0);
  assert.equal(pulse.run(300).leds.led, 0);
  const pointer = bench("pointer");
  pointer.run(1200);
  near(pointer.angle("arm"), 45, 0.1);
  const transfer = bench("transfer");
  transfer.run(4000);
  transfer.set("feed", false);
  transfer.set("transfer");
  const v = transfer.run(3000).voltage;
  near(v["C1.+"], 2.5);
  near(v["C2.+"], 2.5);
});

test("Programming labs drive their actual circuits with QuickJS and CPython", async (t) => {
  const quick = await getQuickJS(),
    lines: string[] = [];
  const py = await loadPyodide({ stdout: (s) => lines.push(s) });
  const prelude = await readFile(new URL("../src/runtime/python.py", import.meta.url), "utf8");
  function runtime(p: Program): Engine {
    if (p.language !== 1) return quickEngine(quick, p);
    lines.length = 0;
    py.globals.set("_source", p.code);
    py.globals.set("_prefix", p.prefix);
    py.globals.set("_rail", p.prefix === "D" ? 5 : 3.3);
    py.runPython(prelude);
    return {
      advance({ ms, inputs }) {
        py.globals.set("_inputs_json", JSON.stringify(inputs));
        return {
          outputs: JSON.parse(py.runPython("_advance(" + ms + ",_inputs_json)")),
          serial: lines.splice(0),
        };
      },
    };
  }
  for (const e of electronics.filter((e) => e.category === "Programming"))
    await t.test(e.title, () => {
      const id = e.id.slice(3),
        b = bench(id, runtime);
      const { run, set, serial, angle } = b;
      const bits = (ms: number) =>
        Object.values(run(ms).leds)
          .map((light) => Number(light > 0.01))
          .join("");
      try {
        switch (id) {
          case "signal":
            assert.deepEqual(
              [bits(20), bits(3000), bits(1000), bits(2000)],
              ["001", "010", "100", "001"],
            );
            break;
          case "breath":
            assert.ok(run().leds.led < 0.01 && run(1000).leds.led > 0.2 && run(1000).leds.led < 0.01);
            break;
          case "binary":
            for (let i = 0; i < 9; i++)
              assert.equal(bits(i ? 500 : 20), (i % 8).toString(2).padStart(3, "0"));
            break;
          case "gray": {
            const codes = Array.from({ length: 9 }, (_, i) => bits(i ? 500 : 20));
            for (let i = 1; i < 9; i++)
              assert.equal([...codes[i]].filter((ch, n) => ch !== codes[i - 1][n]).length, 1);
            assert.equal(new Set(codes).size, 8);
            break;
          }
          case "sos":
            assert.deepEqual(
              [bits(20), bits(200), bits(1400), bits(580), bits(20)],
              ["1", "0", "1", "1", "0"],
            );
            break;
          case "beats":
            assert.deepEqual([bits(320), bits(100), bits(200)], ["100", "111", "010"]);
            break;
          case "launch":
            assert.deepEqual(
              [bits(20), bits(1000), bits(1000), bits(1000), bits(500), bits(500)],
              ["111", "110", "100", "000", "111", "000"],
            );
            assert.equal(serial.at(-1), "Launch");
            break;
          case "shift":
            assert.equal(new Set(Array.from({ length: 7 }, (_, i) => bits(i ? 400 : 20))).size, 7);
            assert.ok(!serial.includes("0"));
            break;
          case "blend": {
            assert.equal(bits(20), "01");
            const both = run(1140).leds;
            near(both.led, both.led2);
            assert.equal(bits(1160), "10");
            break;
          }
          case "heartbeat":
            assert.deepEqual([bits(60), bits(140), bits(160), bits(400)], ["1", "0", "1", "0"]);
            assert.match(serial[0], /Samples/);
            break;
          case "edge":
            run(60);
            set("key2");
            assert.equal(bits(100), "1");
            set("key2", false);
            assert.equal(bits(100), "1");
            set("key2");
            assert.equal(bits(100), "0");
            break;
          case "hold":
            set("key6");
            assert.equal(bits(100), "10");
            assert.equal(bits(800), "11");
            set("key6", false);
            assert.equal(bits(100), "00");
            break;
          case "xor":
            for (const a of [false, true])
              for (const c of [false, true]) {
                set("key2", a);
                set("key3", c);
                assert.equal(bits(100), a !== c ? "1" : "0");
              }
            break;
          case "tickets":
            assert.equal(bits(100), "111");
            for (const stock of ["110", "100", "000", "000"]) {
              set("key12");
              assert.equal(bits(100), stock);
              set("key12", false);
              run(100);
            }
            set("key14");
            assert.equal(bits(100), "111");
            break;
          case "quiz":
            set("key6");
            assert.equal(bits(100), "01");
            set("key5");
            assert.equal(bits(100), "01");
            set("key6", false);
            set("key5", false);
            assert.equal(bits(100), "00");
            break;
          case "meter":
            run(300);
            near(Number(serial[0].split(" ")[3]), 1.25);
            break;
          case "sample":
            run(1020);
            near(Number(serial.at(-1)), 2.1, 0.05);
            break;
          case "hysteresis":
            assert.equal(bits(100), "0");
            set("key");
            assert.equal(bits(1000), "1");
            set("key", false);
            assert.equal(bits(700), "1");
            assert.equal(bits(1300), "0");
            break;
          case "feedback":
            near(run(7000).voltage["uno.A0"], 3, 0.05);
            near(Number(serial.at(-1)), 3, 0.05);
            break;
          case "sweep":
            run(420);
            assert.ok(angle("arm") < 0);
            run(1200);
            assert.ok(angle("arm") > 45);
            break;
          case "mirror":
            run(700);
            assert.ok(angle("arm") < -50);
            near(angle("arm"), -angle("right"), 0.1);
            break;
          case "gauge":
            run(500);
            assert.ok(angle("arm") < 0);
            run(5000);
            assert.ok(angle("arm") > 50);
            break;
          case "reversing":
            assert.ok(run(1200).motors.motor > 3);
            near(run(700).motors.motor, 0, 0.1);
            assert.ok(run(500).motors.motor < -3);
            break;
          case "ramp": {
            const half = run(1000).motors;
            assert.ok(half.fast > 4 && half.soft > 2 && half.soft < 3);
            const top = run(1400).motors;
            near(top.fast, top.soft, 0.1);
            break;
          }
          default:
            assert.fail("No behavior assertion for " + id);
        }
      } finally {
        b.close();
      }
    });
});
