import { test } from "node:test";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
import { draftBytes, loadDrafts, validDraft } from "../src/gallery/drafts";
import index from "../src/gallery/draftIndex.json";

test("draft gallery resolves only catalog IDs and retries failed loads", async (t) => {
  let requests = 0;
  t.mock.method(globalThis, "fetch", async (url: string) => {
    requests++;
    if (requests === 1 || requests === 3) return new Response(null, { status: 503 });
    return new Response(await readFile(new URL("../public" + url, import.meta.url)));
  });
  for (const id of ["", "draft:NE555P", "../model", "__proto__", "rp2040"]) {
    assert.equal(validDraft(id), false);
    await assert.rejects(draftBytes(id), /Unknown/);
  }
  assert.equal(requests, 0);
  await assert.rejects(loadDrafts(), /Could not load/);
  const [first, second] = await Promise.all([loadDrafts(), loadDrafts()]);
  assert.equal(first, second);
  assert.equal(requests, 2);
  await assert.rejects(draftBytes("RP2040"), /Could not load/);
  const [a, b] = await Promise.all([draftBytes("RP2040"), draftBytes("RP2040")]);
  assert.equal(requests, 4);
  assert.deepEqual(a, b);
  assert.notEqual(a, b);
  const chip = first.find((part) => part.id === "RP2040")!;
  assert.equal(chip.family, "QFN");
  assert.equal(chip.pins.length, 57);
  assert.deepEqual(chip.pads[56].slice(0, 2), [0, 0]);
});

test("all KiCad drafts match the original GLB bytes, with marked textures and pin maps", async (t) => {
  t.mock.method(globalThis, "fetch", async (url: string) => {
    assert.match(url, /^\/drafts\/(?:catalog|models-\d+)\.bin$/);
    return new Response(await readFile(new URL("../public" + url, import.meta.url)));
  });
  const rows = await loadDrafts();
  const parts = new Map(rows.map((part) => [part.id, part]));
  const digest = createHash("sha256");
  assert.equal(parts.size, 5244);
  assert.equal(new Set(rows.map((row) => row.family)).size, 11);
  assert.equal(new Set(rows.map((row) => row.package)).size, 346);
  for (const id of index.ids) {
    assert.ok(validDraft(id));
    const part = parts.get(id)!;
    const data = Buffer.from(await draftBytes(id));
    digest.update(data);
    assert.equal(data.readUInt32LE(0), 0x46546c67);
    assert.equal(data.readUInt32LE(8), data.length);
    const size = data.readUInt32LE(12);
    const gltf = JSON.parse(data.subarray(20, 20 + size).toString());
    assert.match(gltf.asset.copyright, /KiCad/);
    assert.equal(gltf.nodes[0].name, id);
    const extras = gltf.nodes[0].extras;
    assert.equal(extras.stage, "draft");
    assert.equal(extras.package, part.package);
    assert.equal(extras.source, part.datasheet);
    assert.equal(extras.pins.length, part.pins.length);
    const legend = gltf.bufferViews[gltf.images[0].bufferView];
    assert.equal(data.readUInt32BE(28 + size + legend.byteOffset), 0x89504e47);
  }
  assert.equal(digest.digest("hex"), index.sha256);
});
