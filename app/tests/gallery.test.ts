import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { catalog, project } from "../src/lab";
import { solve } from "../src/circuits";
import { validateProject } from "../src/projectFile";
import { exampleProject, examples, initialSelection, subjects } from "../src/gallery/examples";
import { navigation } from "../src/gallery/navigation";
import { barriers, starts, pickup, delivery, pathfind } from "../src/learning/floor";
import { advance, createWorld } from "../src/learning/warehouse";
import { hardware, hardwareItem, hardwarePin, modelImage } from "../src/gallery/hardware";

test("all examples open as distinct editable projects and survive the file boundary", () => {
  assert.ok(examples.length > 100);
  for (const key of ["id", "title", "goal"] as const)
    assert.equal(new Set(examples.map(e => e[key])).size, examples.length, key);
  for (const category of subjects) assert.ok(examples.some(e => e.category === category));
  const signatures = new Set<string>();
  for (const e of examples) {
    const p = exampleProject(e);
    assert.ok(e.goal && e.title && e.summary, e.id);
    assert.equal(p.exampleId, e.id);
    assert.equal(p.title, e.title);
    if (e.focus) assert.equal(initialSelection(p), e.focus, e.id);
    if (e.image)
      assert.ok(existsSync(new URL("../public" + e.image, import.meta.url)), e.id + " cover " + e.image);
    else assert.ok(e.id.startsWith("nav-") && p.warehouse, e.id + " missing cover");
    const wire = JSON.stringify(p);
    const copy = validateProject(JSON.parse(wire));
    assert.equal(copy.exampleId, e.id);
    assert.equal(copy.items.length, p.items.length);
    assert.deepEqual(copy.links, p.links);
    assert.deepEqual(copy.programs, p.programs);
    assert.deepEqual(copy.items.map(i => i.modelId), p.items.map(i => i.modelId));
    assert.ok(!solve(copy).issues.some(i => i.startsWith("Short")), e.id + " short");
    const { title, folder, exampleId, ...content } = p;
    assert.ok(!signatures.has(JSON.stringify(content)), "duplicate project " + title);
    signatures.add(JSON.stringify(content));
    p.items.splice(0);
    p.links.splice(0);
    p.programs[0] = "edited";
    assert.equal(JSON.stringify(exampleProject(e)), wire, e.id + " mutated the template");
  }
});

test("each navigation course has a unique floor and delivers with every robot", () => {
  const maps = new Set<string>();
  for (const e of navigation) {
    const config = e.create().warehouse!;
    const wall = barriers(config);
    const key = [...wall].sort((a, b) => a - b).join(",");
    assert.ok(!maps.has(key), e.id);
    maps.add(key);
    for (const start of starts.slice(0, config.robots))
      assert.ok(pathfind(start, pickup, wall).length, e.id);
    assert.ok(pathfind(pickup, delivery, wall).length, e.id);
    const world = createWorld(wall, config.robots, "planner");
    advance(world, 60);
    for (const robot of world.robots) {
      assert.ok(robot.delivered > 0, e.id);
      assert.equal(robot.collisions, 0, e.id);
    }
  }
});

test("detailed hardware references have geometry, thumbnails and anchors for simulated pins", () => {
  assert.equal(hardware.length, 26);
  const doc = project("All parts", "empty");
  for (const p of hardware) {
    const item = hardwareItem(p, p.id);
    doc.items.push(item);
    assert.ok(existsSync(new URL("../../assets/" + p.id + "/model.glb", import.meta.url)), p.id);
    assert.ok(existsSync(new URL("../public" + modelImage(p.id), import.meta.url)), p.id);
    for (const pin of catalog[item.kind].pins)
      assert.ok(hardwarePin(p.id, pin)?.every(Number.isFinite), p.id + "." + pin);
  }
  const restored = validateProject(JSON.parse(JSON.stringify(doc)));
  assert.deepEqual(restored.items.map(i => i.modelId), hardware.map(p => p.id));
});

test("project imports accept known chips and reject unexpected or mismatched model references", () => {
  const doc = project("Safe models", "empty");
  const chip = hardwareItem(hardware[0], "chip");
  chip.kind = "hardware";
  chip.modelId = "draft:RP2040";
  doc.items = [chip];
  assert.equal(validateProject(doc).items[0].modelId, chip.modelId);
  for (const modelId of [undefined, "", "__proto__", "constructor", "unknown", "draft:../part", "draft:missing", "https://example.org", "scout:uno", "uno-r3", 7])
    assert.throws(() => validateProject({ ...doc, items: [{ ...chip, modelId }] }));
  assert.throws(() => validateProject({ ...doc, exampleId: ["bad"] }));
});
