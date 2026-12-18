import test from "node:test";
import assert from "node:assert/strict";
import { Vector3 } from "three";
import { strFromU8, unzipSync } from "fflate";
import { project, type Item } from "../src/lab";
import type { MeshData } from "../src/mesh";
import { solid, blankSketch, commitSketch, unoMounts, type Feature } from "../src/design/cad";
import { boardLayout, exportPcb, type Trace } from "../src/design/pcb";
import { assertDesign } from "../src/design/validate";

// Count directed mesh edges and integrate signed volume without using the CAD implementation.
function measure(mesh: MeshData) {
  let volume = 0;
  const edges = new Set<string>();
  const v = mesh.vertices.map((p) => new Vector3(...p));
  mesh.faces.forEach((f) => {
    f.forEach((i, k) => {
      const j = f[(k + 1) % f.length];
      const key = i + "," + j;
      assert.ok(!edges.has(key), "nonmanifold edge " + key);
      edges.add(key);
    });
    for (let i = 1; i < f.length - 1; i++) volume += v[f[0]].dot(v[f[i]].clone().cross(v[f[i + 1]])) / 6;
  });
  for (const edge of edges)
    assert.ok(edges.has(edge.split(",").reverse().join(",")), "missing edge " + edge);
  return volume;
}
const hole: Feature = { x: 0, y: 0, diameter: 12, op: "Subtract", height: 10 };
const circleArea = (r: number) => 24 * Math.sin(Math.PI / 24) * r * r;
test("CAD through holes and bosses are manifold with positive, dimensionally accurate volume", () => {
  const stock = 90 * 65 * 5;
  const features: Feature[] = [hole, { ...hole, x: 15, op: "Union" }, ...unoMounts];
  const expected = stock - 4 * circleArea(1.6) * 5 + circleArea(6) * (10 - 5);
  assert.ok(Math.abs(measure(solid({ ...blankSketch, features })) - expected) < 1e-5);
  const cropped = solid({ ...blankSketch, features: [{ ...hole, op: "Intersect" }] });
  assert.ok(Math.abs(measure(cropped) - circleArea(6) * 5) < 1e-5);
  const elliptic = solid({ ...blankSketch, shape: "Ellipse", features: [hole] });
  assert.ok(Math.abs(measure(elliptic) - (circleArea(1) * 45 * 32.5 - circleArea(6)) * 5) < 1e-5);
});
test("CAD rejects impossible features before committing a project", () => {
  assert.throws(() => solid({ ...blankSketch, features: [hole, hole] }), /apart/);
  assert.throws(() => solid({ ...blankSketch, features: [{ ...hole, x: 45 }] }), /inside/);
  assert.throws(
    () => solid({ ...blankSketch, features: [{ ...hole, op: "Intersect", x: 90 }] }),
    /entire/,
  );
});
test("re-editing a saved plate replaces its mesh, preserving transforms and shaft anchor ID", () => {
  const doc = project("Test", "empty");
  const sketch = { ...blankSketch, features: unoMounts };
  const first = commitSketch(doc, sketch, solid(sketch), "plate");
  assert.equal(doc.items.length, 0);
  first.items[0].pos[1] = 77;
  const edit = { ...first.cad, depth: 8 };
  const result = commitSketch(first, edit, solid(edit), "ignored");
  assert.equal(result.items.length, 1);
  assert.equal(result.items[0].id, "plate");
  assert.equal(result.items[0].sketch?.depth, 8);
  assert.equal(result.items[0].pos[1], 77);
  assertDesign(JSON.parse(JSON.stringify(result)));
});
function item(id: string, kind = "resistor"): Item {
  return { id, kind, name: id, pos: [0, 0, 0], rot: [0, 0, 0], scale: 1 };
}
const link = (from: string, to: string) => ({ from, to, color: "#abcdef" });
const trace = (from: string, to: string, layer: Trace["layer"] = "top"): Trace => ({
  from,
  to,
  width: 0.3,
  bends: [],
  layer,
});
function twoParts() {
  const doc = project("Layout", "empty");
  doc.items = [item("a"), item("b"), item("bread", "bread")];
  doc.links = [link("a.2", "bread.a3"), link("bread.e3", "b.1")];
  doc.pcb = {
    width: 70,
    height: 60,
    placements: { a: { x: 15, y: 15, rotation: 0 }, b: { x: 55, y: 15, rotation: 0 } },
    vias: [],
    traces: [],
  };
  return doc;
}
test("PCB nets include breadboard strips and reject shorts introduced through vias", () => {
  const doc = twoParts();
  assert.equal(boardLayout(doc).unrouted.length, 1);
  assert.throws(() => exportPcb(doc), /Unrouted/);
  doc.pcb!.vias = [{ id: "via_1", x: 35, y: 25 }];
  doc.pcb!.traces = [trace("a.2", "via_1"), trace("via_1", "b.2", "bottom")];
  assert.throws(() => exportPcb(doc), /Short circuit/);
  doc.pcb!.traces[1].to = "b.1";
  assert.deepEqual(boardLayout(doc).errors, []);
  const zip = unzipSync(exportPcb(doc));
  assert.match(strFromU8(zip["Top.GTL"]), /X20080000Y45000000D02\*\nX35000000Y35000000D01\*/);
  assert.match(strFromU8(zip["Bottom.GBL"]), /X35000000Y35000000D02\*\nX49920000Y45000000D01\*/);
  assert.match(strFromU8(zip["Plated.drl"]), /T02C0.450/);
  assert.match(strFromU8(zip["Plated.drl"]), /X35.000Y35.000/);
  assert.match(strFromU8(zip["Outline.GKO"]), /X70000000Y60000000D01/);
  assert.match(strFromU8(zip["BOM.csv"]), /220 Ω/);
});
test("PCB detects crossing tracks by layer, overlap, and dangling pads after schematic edits", () => {
  const doc = twoParts();
  doc.items.push(item("c"), item("d"));
  const b = doc.pcb!;
  b.placements.c = { x: 15, y: 45, rotation: 0 };
  b.placements.d = { x: 55, y: 45, rotation: 0 };
  doc.links = [link("a.2", "d.1"), link("c.2", "b.1")];
  b.traces = [trace("a.2", "d.1"), trace("c.2", "b.1")];
  assert.throws(() => exportPcb(doc), /clearance at trace/);
  b.traces[1].layer = "bottom";
  assert.deepEqual(boardLayout(doc).errors, []);
  b.placements.a.y = 45;
  assert.throws(() => exportPcb(doc), /Overlapping/);
  doc.items.pop();
  assert.throws(() => exportPcb(doc), /missing pad/);
});
test("validation allows unfinished designs and rejects malformed geometry or routing references", () => {
  const doc = twoParts();
  doc.cad = { ...blankSketch, features: [hole, hole] };
  assertDesign(doc);
  doc.pcb!.traces = [trace("a.2", "b.1")];
  doc.pcb!.traces[0].width = Infinity;
  assert.throws(() => assertDesign(doc), /PCB/);
  doc.pcb!.traces = [trace("a.2", "via_1")];
  doc.pcb!.vias = [{ id: "a.2", x: 20, y: 30 }];
  assert.throws(() => assertDesign(doc), /PCB/);
  doc.pcb = undefined;
  doc.cad.depth = -1;
  assert.throws(() => assertDesign(doc), /CAD/);
});
test("a matching schematic cannot bless a short between rails", () => {
  const doc = project("Short", "empty");
  doc.items = [item("pack", "battery")];
  doc.links = [link("pack.+", "pack.-")];
  doc.pcb = { ...boardLayout(doc).board, traces: [trace("pack.+", "pack.-")] };
  assert.throws(() => exportPcb(doc), /Short circuit on supply/);
});
test("editing board size preserves the first, centered footprint locations and pad geometry", () => {
  const doc = twoParts();
  delete doc.pcb;
  const fresh = boardLayout(doc);
  assert.equal(fresh.parts[0].y, fresh.board.height / 2);
  doc.pcb = { ...fresh.board, width: 160 };
  const wider = boardLayout(doc);
  assert.deepEqual(wider.parts, fresh.parts);
  assert.deepEqual(wider.pads, fresh.pads);
});
