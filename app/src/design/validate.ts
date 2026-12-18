import type { Point, Project } from "../lab";
import type { Board } from "./pcb";
import type { Sketch } from "./cad";

const number = (v: number, min: number, max: number) => Number.isFinite(v) && v >= min && v <= max;
const point = (p: Point) => !!p && number(p.x, -1000, 1000) && number(p.y, -1000, 1000);
const name = (s: string) =>
  typeof s === "string" &&
  /^[A-Za-z0-9_-]{1,128}$/.test(s) &&
  !Object.hasOwn(Object.prototype, s) &&
  s !== "prototype";
const endpoint = (s: string) =>
  typeof s === "string" &&
  /^(?:via_[a-zA-Z0-9_-]{1,80}|[a-zA-Z0-9_-]{1,128}\.[A-Za-z0-9_+:\-]{1,80})$/.test(s);
export const limit = { features: 64, traces: 600, bends: 32, segments: 1800, vias: 256, pads: 1200 };

function validSketch(s: Sketch) {
  return (
    !!s &&
    ["Rectangle", "Ellipse"].includes(s.shape) &&
    number(s.width, 1, 500) &&
    number(s.height, 1, 500) &&
    number(s.depth, 0.1, 500) &&
    typeof s.color === "string" &&
    /^#[a-f0-9]{6}$/i.test(s.color) &&
    (!("target" in s) || name(s.target!)) &&
    Array.isArray(s.features) &&
    s.features.length <= limit.features &&
    s.features.every(
      (f) =>
        point(f) &&
        ["Union", "Subtract", "Intersect"].includes(f.op) &&
        number(f.height, 0.1, 500) &&
        number(f.diameter, 0.1, 1000),
    )
  );
}
function validBoard(b: Board) {
  if (
    !b ||
    !number(b.width, 5, 500) ||
    !number(b.height, 5, 500) ||
    !b.placements ||
    typeof b.placements !== "object" ||
    Array.isArray(b.placements) ||
    Object.keys(b.placements).length > 500 ||
    !Object.entries(b.placements).every(
      ([id, p]) => name(id) && point(p) && [0, 90, 180, 270].includes(p.rotation),
    ) ||
    !Array.isArray(b.vias) ||
    b.vias.length > limit.vias ||
    !b.vias.every((v) => point(v) && endpoint(v.id) && v.id.startsWith("via_") && !v.id.includes(".")) ||
    new Set(b.vias.map((v) => v.id)).size !== b.vias.length
  )
    return false;
  let count = 0;
  return (
    Array.isArray(b.traces) &&
    b.traces.length <= limit.traces &&
    b.traces.every(
      (t) =>
        !!t &&
        endpoint(t.from) &&
        endpoint(t.to) &&
        t.from !== t.to &&
        ["top", "bottom"].includes(t.layer) &&
        number(t.width, 0.15, 3) &&
        Array.isArray(t.bends) &&
        t.bends.length <= limit.bends &&
        (count += t.bends.length + 1) <= limit.segments &&
        t.bends.every(point),
    )
  );
}

// Permit incomplete sketches and in-progress boards, but reject malformed data
// before geometry or DRC work. A stale trace is removable in the board editor.
export function assertDesign(doc: Project) {
  if (
    (doc.cad !== undefined && !validSketch(doc.cad)) ||
    doc.items.some((i) => i.sketch !== undefined && (i.kind !== "custom" || !validSketch(i.sketch)))
  )
    throw Error("Invalid CAD sketch or dimensions.");
  if (doc.pcb !== undefined && !validBoard(doc.pcb)) throw Error("Invalid PCB layout or route data.");
}
