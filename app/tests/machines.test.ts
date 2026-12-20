import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { unzipSync } from "fflate";
import { machines } from "../src/gallery/machines";
import { validateProject } from "../src/projectFile";
import { solid } from "../src/design/cad";
import { boardLayout, exportPcb } from "../src/design/pcb";
import { solve } from "../src/circuits";
import { advance, command, prepare } from "../src/physics/motion";
import { massProperties } from "../src/physics/mass";

const fresh = (key: string) => machines.find((e) => e.id === "me-" + key)!.create();
test("machine lessons restore from a file and include a distinct model rendering", () => {
  const images = new Set<string>();
  for (const e of machines) {
    const source = e.create();
    const doc = validateProject(JSON.parse(JSON.stringify(source)));
    assert.equal(doc.exampleId, e.id);
    assert.equal(doc.title, e.title);
    if (e.focus) assert.ok(doc.items.some((i) => i.id === e.focus));
    const image = readFileSync(new URL("../public" + e.image, import.meta.url));
    assert.equal(image.toString("ascii", 8, 12), "WEBP");
    images.add(image.toString("base64"));
  }
  assert.equal(images.size, machines.length);
});
test("CAD examples contain editable sketches producing closed solids", () => {
  const designs = machines.filter((e) => e.category === "CAD");
  assert.equal(designs.length, 12);
  for (const e of designs) {
    const doc = e.create();
    const part = doc.items[0];
    assert.equal(doc.cad!.target, part.id);
    assert.deepEqual(solid(doc.cad!), part.mesh);
    assert.equal(massProperties(part).model, "solid", e.title);
    part.sketch!.features.length = 0;
    assert.ok(e.create().items[0].sketch!.features.length);
  }
});
test("fully routed boards pass checks, have live nets and export drills, BOM and copper", () => {
  const boards = machines.filter((e) => e.category === "PCB");
  assert.equal(boards.length, 10);
  for (const e of boards) {
    const doc = e.create(),
      layout = boardLayout(doc);
    assert.equal(layout.parts.length, doc.items.length);
    assert.deepEqual(layout.errors, [], e.title);
    assert.deepEqual(layout.unrouted, [], e.title);
    const frame = solve(doc);
    assert.deepEqual(frame.issues, [], e.title);
    for (const l of doc.links) assert.ok(Math.abs(frame.voltage[l.from] - frame.voltage[l.to]) < 1e-7);
    const files = unzipSync(exportPcb(doc));
    for (const file of ["Top.GTL", "Bottom.GBL", "Plated.drl", "BOM.csv"])
      assert.ok(files[file].length > 0, file);
  }
});
test("PCB experiments demonstrate loading, division, timing and switching", () => {
  const parallel = solve(fresh("parallel"));
  assert.ok(parallel.leds.D1 > 2 * parallel.leds.D2);
  const ladder = solve(fresh("ladder"));
  assert.ok(Math.abs(ladder.voltage["R1.2"] - 4) < 0.001);
  assert.ok(Math.abs(ladder.voltage["R2.2"] - 2) < 0.001);
  const call = fresh("call");
  for (const i of call.items) if (i.kind === "switch") i.closed = false;
  assert.equal(solve(call).leds.D1, 0);
  call.items.find((i) => i.id === "S2")!.closed = true;
  assert.ok(solve(call).leds.D1 > 0);
  const rc = fresh("charge"),
    osc = fresh("oscillator");
  let a = solve(rc),
    b = solve(osc),
    changes = 0;
  for (let i = 0; i < 100; i++) {
    a = solve(rc, {}, a, 0.01);
    const next = solve(osc, {}, b, 0.01);
    if (b.leds.D1 > 0 !== next.leds.D1 > 0) changes++;
    b = next;
  }
  assert.ok(Math.abs(a.voltage["C1.+"] / 5 - 0.632) < 0.005);
  assert.ok(changes >= 3);
});
test("every mechanics example starts a loaded shaft and demonstrates its expected response", () => {
  const lessons = machines.filter((e) => e.category === "Mechanics");
  assert.equal(lessons.length, 14);
  for (const e of lessons) {
    const doc = e.create(),
      shafts = [...prepare(doc).values()];
    assert.ok(shafts.length);
    for (const s of shafts) {
      const payload = doc.items.find((i) => i.id === s.drive.loadId)!;
      assert.equal(massProperties(payload).model, "solid", e.title);
      assert.deepEqual(solid(payload.sketch!), payload.mesh);
      const next = advance(s, { angle: 0, omega: 0 }, command(s.drive), 0.1);
      assert.ok(Number.isFinite(next.omega) && Math.abs(next.omega) > 0.01, e.title);
    }
  }
  function sample(key: string, seconds: number) {
    return [...prepare(fresh(key)).values()].map((s) =>
      advance(s, { angle: 0, omega: 0 }, command(s.drive), seconds),
    );
  }
  const [disk, rim] = sample("inertia", 0.1),
    [left, right] = sample("reverse", 0.2);
  assert.ok(disk.omega > rim.omega);
  assert.ok(left.omega > 0 && right.omega < 0);
  assert.ok(sample("stall", 0.1)[0].angle < 0);
  assert.ok(Math.abs((sample("step", 2)[0].angle * 180) / Math.PI - 21.6) < 1e-6);
  assert.ok(Math.abs(sample("pan", 2)[0].angle + Math.PI / 3) < 1e-6);
});
