import { unzlibSync } from "fflate";
import index from "./draftIndex.json";

export interface Draft {
  id: string;
  library: string;
  family: string;
  package: string;
  description: string;
  keywords: string;
  datasheet: string;
  pins: [string, string][];
  /** Package envelope and land centers in millimetres, KiCad top view with +Y up. */
  body: [number, number];
  pads: [number, number, number, number][];
  sides: string;
  height: number;
}

type Footprint = Pick<Draft, "family" | "body" | "pads" | "sides" | "height">;
type Catalog = {
  parts: Omit<Draft, keyof Footprint>[];
  footprints: Record<string, Footprint>;
};

const positions = new Map(index.ids.map((name, position) => [name, position]));

export const draftCount=positions.size;

export function validDraft(id: string): boolean {
  return positions.has(id);
}

// Paths only use trusted pack numbers. Project-supplied identifiers never form a URL.
async function readPack(name: string, expected: number) {
  const response = await fetch("/drafts/" + name);
  if (!response.ok) throw Error("Could not load the KiCad library. Please try again.");
  const bytes = new Uint8Array(await response.arrayBuffer());
  const raw = unzlibSync(bytes, { out: new Uint8Array(expected) });
  if (raw.length !== expected) throw Error("The KiCad library is incomplete. Refresh and try again.");
  return raw;
}

async function readCatalog(): Promise<Draft[]> {
  const data = await readPack("catalog.bin", index.catalogBytes);
  const catalog: Catalog = JSON.parse(new TextDecoder().decode(data));
  if (catalog.parts.length !== positions.size) throw Error("Incorrect KiCad catalog version.");
  const rows = catalog.parts.map((part, i) => {
    const fp = catalog.footprints[part.package];
    if (!fp || part.id !== index.ids[i] || fp.pads.length !== part.pins.length)
      throw Error("KiCad pin data is inconsistent.");
    return {
      ...part,
      family: fp.family,
      body: fp.body,
      pads: fp.pads,
      sides: fp.sides,
      height: fp.height,
    };
  });
  return rows.sort((a, b) => a.id.localeCompare(b.id, "en"));
}

let catalog: Promise<Draft[]> | undefined;

/** Search metadata is independent of the geometry and only requested when needed. */
export function loadDrafts(): Promise<Draft[]> {
  return (catalog ??= readCatalog().catch((error) => {
    catalog = undefined;
    throw error;
  }));
}

// Keep recently used pages for rapid previews. Cache failures must not disable retry.
const recent = new Map<number, Promise<Uint8Array>>();
function getPage(page: number) {
  const prior = recent.get(page);
  if (prior) {
    recent.delete(page);
    recent.set(page, prior);
    return prior;
  }
  const request = readPack("models-" + page + ".bin", index.sizes[page]).catch((error) => {
    if (recent.get(page) === request) recent.delete(page);
    throw error;
  });
  recent.set(page, request);
  if (recent.size > 3) recent.delete(recent.keys().next().value!);
  return request;
}

/** Reassemble the original GLB with its marked PNG, pin map, material and copyright. */
export async function draftBytes(id: string): Promise<ArrayBuffer> {
  const position = positions.get(id);
  if (position === undefined) throw Error("Unknown KiCad draft.");
  const raw = await getPage(Math.floor(position / index.perPack));
  // tools/pack_drafts.py stores five little-endian offsets per model.
  const offsets = new DataView(raw.buffer, raw.byteOffset + (position % index.perPack) * 20, 20);
  const mesh = offsets.getUint32(0, true),
    meshEnd = offsets.getUint32(4, true);
  const header = offsets.getUint32(8, true),
    legend = offsets.getUint32(12, true),
    end = offsets.getUint32(16, true);
  if (!(mesh < meshEnd && meshEnd <= header && header < legend && legend < end && end <= raw.length))
    throw Error("Invalid KiCad draft record.");
  const glb = new Uint8Array(end - header + meshEnd - mesh);
  glb.set(raw.subarray(header, legend));
  glb.set(raw.subarray(mesh, meshEnd), legend - header);
  glb.set(raw.subarray(legend, end), legend - header + meshEnd - mesh);
  return glb.buffer;
}
