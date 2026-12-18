import { strToU8, zipSync } from "fflate";
import { assertDesign, limit } from "./validate";
import { catalog, component, type Item, type Point, type Project } from "../lab";
import { Groups, nets } from "../circuits/nets";

export type Layer = "top" | "bottom";
export type Trace = { from: string; to: string; layer: Layer; width: number; bends: Point[] };
export type Placement = Point & { rotation: 0 | 90 | 180 | 270 };
export type Via = Point & { id: string };
export interface Board {
  width: number;
  height: number;
  placements: Record<string, Placement>;
  traces: Trace[];
  vias: Via[];
}
declare module "../lab" {
  interface Project {
    pcb?: Board;
  }
}

export const emptyBoard: Board = { width: 120, height: 80, placements: {}, traces: [], vias: [] };
export type Pad = Via & { net?: string; pin: string; diameter: number; drill: number };
export type Footprint = Placement & {
  id: string;
  name: string;
  type: string;
  width: number;
  height: number;
  pads: Pad[];
};
type Segment = { a: Point; b: Point; layer: Layer; width: number; trace: number; net?: string };
export interface Layout {
  board: Board;
  parts: Footprint[];
  pads: Map<string, Pad>;
  segments: Segment[];
  unrouted: [Pad, Pad][];
  errors: string[];
}

const pitch = 2.54;
const round = (value: number) => Math.round(value * 1000) / 1000;
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
function footprint(item: Item, placement: Placement, schematic: Map<string, string>): Footprint {
  const pins = catalog[item.kind].pins;
  const dip = item.kind === "ic" && pins.length === 8;
  const axial = item.kind === "resistor";
  const led = item.kind === "led" && !item.seriesResistance;
  const part = component(item.sku ?? item.kind);
  const body = axial ? Number(part?.dims.split(" ")[0]) || 6 : 0;
  const spacing = axial ? Math.max(4, Math.ceil((body + 3) / pitch)) * pitch : pitch;
  const type = dip
    ? "DIP-8 7.62 mm"
    : axial
      ? "Axial " + spacing.toFixed(2) + " mm"
      : led
        ? "LED 5 mm"
        : "Header 1×" + pins.length + " 2.54 mm";
  const radians = (placement.rotation * Math.PI) / 180;
  const pads = pins.map((pin, i) => {
    const id = item.id + "." + pin;
    const x = dip ? (i < 4 ? -3.81 : 3.81) : spacing * (i - (pins.length - 1) / 2);
    const y = dip ? ((i < 4 ? i : 7 - i) - 1.5) * pitch : 0;
    return {
      id,
      pin,
      net: schematic.get(id) ?? id,
      diameter: 1.8,
      drill: 1,
      x: round(placement.x + x * Math.cos(radians) - y * Math.sin(radians)),
      y: round(placement.y + x * Math.sin(radians) + y * Math.cos(radians)),
    };
  });
  const width = dip ? 10.2 : led ? 5.8 : spacing * (pins.length - 1) + pitch;
  const height = dip
    ? 10.2
    : led
      ? 5.8
      : axial
        ? Math.max(3.5, Number(part?.dims.split("× ")[1]) || 3.5)
        : pitch;
  const sideways = placement.rotation % 180 !== 0;
  return {
    id: item.id,
    name: item.name,
    type,
    ...placement,
    pads,
    width: sideways ? height : width,
    height: sideways ? width : height,
  };
}

function pointDistance(p: Point, { a, b }: Segment) {
  const dx = b.x - a.x,
    dy = b.y - a.y;
  if (!dx && !dy) return distance(p, a);
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy)));
  return distance(p, { x: a.x + t * dx, y: a.y + t * dy });
}

function traceDistance(a: Segment, b: Segment) {
  const side = ({ a, b }: Segment, p: Point) => (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x);
  if (side(a, b.a) * side(a, b.b) < 0 && side(b, a.a) * side(b, a.b) < 0) return 0;
  return Math.min(
    pointDistance(a.a, b),
    pointDistance(a.b, b),
    pointDistance(b.a, a),
    pointDistance(b.b, a),
  );
}

// Keep the 0.2 mm copper spacing and 0.3 mm edge setback separate from
// schematic connectivity. A correct netlist can still produce a short.
function checkGeometry(
  { board, parts, pads, segments }: Omit<Layout, "errors" | "unrouted">,
  errors: Set<string>,
) {
  const outside = ({ x, y }: Point, rx: number, ry = rx) =>
    Math.min(x - rx, y - ry, board.width - x - rx, board.height - y - ry) < 0.29999;
  parts.forEach((p, i) => {
    if (errors.size >= 100) return;
    if (outside(p, p.width / 2, p.height / 2)) errors.add("Move " + p.id + " inside the board.");
    for (let j = 0; j < i; j++) {
      const q = parts[j];
      if (
        Math.abs(p.x - q.x) < (p.width + q.width) / 2 &&
        Math.abs(p.y - q.y) < (p.height + q.height) / 2
      )
        errors.add("Overlapping footprints: " + p.id + " and " + q.id);
    }
  });
  const holes = [...pads.values()];
  holes.forEach((p, i) => {
    if (errors.size >= 100) return;
    if (outside(p, p.diameter / 2)) errors.add("Edge clearance: " + p.id);
    for (let j = 0; j < i; j++) {
      const q = holes[j];
      if (distance(p, q) < (p.diameter + q.diameter) / 2 + 0.19999)
        errors.add("Pad clearance: " + p.id + " and " + q.id);
    }
  });
  segments.forEach((s, i) => {
    if (errors.size >= 100) return;
    const label = "Trace " + (s.trace + 1);
    if (outside(s.a, s.width / 2) || outside(s.b, s.width / 2))
      errors.add(label + " is too close to an edge.");
    for (const p of holes) {
      if ((!s.net || s.net !== p.net) && pointDistance(p, s) < (p.diameter + s.width) / 2 + 0.19999)
        errors.add(label + " violates clearance at " + p.id + ".");
    }
    for (let j = 0; j < i; j++) {
      const t = segments[j];
      if (
        s.layer === t.layer &&
        s.trace !== t.trace &&
        (!s.net || s.net !== t.net) &&
        traceDistance(s, t) < (s.width + t.width) / 2 + 0.19999
      )
        errors.add(label + " violates clearance at trace " + (t.trace + 1) + ".");
    }
  });
}

export function boardLayout(doc: Project): Layout {
  const schematic = nets(doc);
  const source = doc.pcb ?? emptyBoard;
  const placements: Board["placements"] = Object.create(null);
  const board: Board = { ...source, placements };
  const parts: Footprint[] = [],
    pads = new Map<string, Pad>(),
    segments: Segment[] = [];
  const errors = new Set<string>();
  let x = 7,
    y = 12;
  for (const item of doc.items) {
    if (["wire", "bread"].includes(item.kind) || !catalog[item.kind]?.pins.length) continue;
    const sample = footprint(item, { x: 0, y: 0, rotation: 0 }, schematic);
    if (pads.size + sample.pads.length > limit.pads) {
      errors.add("This board exceeds the " + limit.pads + " pad limit.");
      break;
    }
    if (x > 7 && x + sample.width > board.width - 5) {
      x = 7;
      y = Math.min(500, y + 18);
    }
    const placement = Object.hasOwn(source.placements, item.id)
      ? source.placements[item.id]
      : { x: round(x + sample.width / 2), y, rotation: 0 as const };
    placements[item.id] = placement;
    const part = footprint(item, placement, schematic);
    parts.push(part);
    for (const p of part.pads) pads.set(p.id, p);
    x += sample.width + 12;
  }
  // Spread a new layout across the board once. On later edits keep every placed
  // footprint fixed, even if parts are removed or the board size changes.
  if (!doc.pcb && parts.length) {
    board.height = Math.min(500, Math.max(board.height, y + 12));
    const rows = new Map<number, Footprint[]>();
    for (const part of parts) {
      const row = rows.get(part.y) ?? [];
      row.push(part);
      rows.set(part.y, row);
    }
    let row = 0;
    for (const items of rows.values()) {
      const targetY = (board.height * ++row) / (rows.size + 1);
      const total = items.reduce((size, p) => size + p.width, 0);
      const gap = Math.max(0, (board.width - total) / (items.length + 1));
      let left = gap;
      for (const part of items) {
        const x = round(Math.min(500, left + part.width / 2)),
          y = round(targetY);
        for (const pad of part.pads) {
          pad.x = round(pad.x + x - part.x);
          pad.y = round(pad.y + y - part.y);
        }
        placements[part.id] = { x, y, rotation: 0 };
        part.x = x;
        part.y = y;
        left += part.width + gap;
      }
    }
  }
  // Bringing two rails of the same supply to one conductor is a real short,
  // even if the traces match the schematic exactly.
  for (const i of doc.items) {
    const pins =
      i.kind === "battery"
        ? ["+", "-"]
        : i.kind === "uno"
          ? ["GND", "5V", "3V3"]
          : ["pico", "esp"].includes(i.kind)
            ? ["GND", "3V3"]
            : [];
    const connected = new Set(pins.map((pin) => schematic.get(i.id + "." + pin)));
    if (connected.size < pins.length) errors.add("Short circuit on supply pins of " + i.id);
  }
  if (!parts.length) errors.add("Add electrical parts in Build.");
  const copper = new Groups();
  for (const via of board.vias) pads.set(via.id, { ...via, pin: "Via", diameter: 1, drill: 0.45 });
  const attached = new Set<string>();
  board.traces.forEach((trace, i) => {
    if (!pads.has(trace.from) || !pads.has(trace.to)) {
      errors.add("Delete trace " + (i + 1) + " with missing pad.");
      return;
    }
    attached.add(trace.from);
    attached.add(trace.to);
    copper.join(trace.from, trace.to);
  });

  const assigned = new Map<string, string>();
  const byNet = new Map<string, Map<string, Pad>>();
  for (const pad of pads.values()) {
    if (!pad.net) continue;
    const actual = copper.root(pad.id);
    const net = assigned.get(actual);
    if (net && net !== pad.net) errors.add("Short circuit: " + net + " and " + pad.net);
    assigned.set(actual, pad.net);
    const islands = byNet.get(pad.net) ?? new Map<string, Pad>();
    islands.set(actual, pad);
    byNet.set(pad.net, islands);
  }
  const unrouted: Layout["unrouted"] = [];
  for (const islands of byNet.values()) {
    const [head, ...tail] = islands.values();
    for (const pad of tail) unrouted.push([head, pad]);
  }
  if (unrouted.length) errors.add("Unrouted connections: " + unrouted.length);
  for (const via of board.vias) {
    const pad = pads.get(via.id)!;
    pad.net = assigned.get(copper.root(via.id));
    if (!attached.has(via.id) || !pad.net) errors.add("Unconnected via " + via.id);
  }
  board.traces.forEach((trace, i) => {
    const from = pads.get(trace.from),
      to = pads.get(trace.to);
    if (!from || !to) return;
    let a: Point = from;
    for (const b of [...trace.bends, to]) {
      if (distance(a, b) > 0.00001)
        segments.push({ a, b, layer: trace.layer, width: trace.width, trace: i, net: from.net });
      a = b;
    }
  });
  checkGeometry({ board, parts, pads, segments }, errors);
  return { board, parts, pads, segments, unrouted, errors: [...errors] };
}

function gerber({ board, pads, segments }: Layout, layer: Layer | "mask" | "edge") {
  const apertures = new Map<number, number>();
  const use = (width: number) => {
    if (!apertures.has(width)) apertures.set(width, 10 + apertures.size);
    return "D" + apertures.get(width) + "*";
  };
  const xy = ({ x, y }: Point) => "X" + Math.round(x * 1e6) + "Y" + Math.round((board.height - y) * 1e6);
  const body: string[] = [];
  if (layer === "edge") {
    const w = board.width,
      h = board.height;
    body.push(use(0.1));
    [
      [0, 0],
      [w, 0],
      [w, h],
      [0, h],
      [0, 0],
    ].forEach(([x, y], i) => body.push(xy({ x, y }) + (i ? "D01*" : "D02*")));
  } else {
    for (const p of pads.values()) {
      body.push(use(p.diameter + (layer === "mask" ? 0.1 : 0)), xy(p) + "D03*");
    }
    for (const line of segments.filter((s) => s.layer === layer)) {
      body.push(use(line.width), xy(line.a) + "D02*", xy(line.b) + "D01*");
    }
  }
  return [
    "G04 RoboSim " + layer + "*",
    "%FSLAX36Y36*%",
    "%MOMM*%",
    "%LPD*%",
    ...[...apertures].map(([size, id]) => "%ADD" + id + "C," + size.toFixed(3) + "*%"),
    "G01*",
    ...body,
    "M02*",
    "",
  ].join("\n");
}

function drills({ board, pads }: Layout) {
  const points = [...pads.values()];
  const tools = [...new Set(points.map((p) => p.drill))];
  const tool = (i: number) => "T" + String(i + 1).padStart(2, "0");
  return [
    "M48",
    "METRIC",
    ...tools.map((size, i) => tool(i) + "C" + size.toFixed(3)),
    "%",
    "G90",
    ...tools.flatMap((size, i) => [
      tool(i),
      ...points
        .filter((p) => p.drill === size)
        .map((p) => "X" + p.x.toFixed(3) + "Y" + (board.height - p.y).toFixed(3)),
    ]),
    "M30",
    "",
  ].join("\n");
}

function csvCell(value: string) {
  const safe = /^\s*[=+@-]/.test(value) ? "'" + value : value;
  return '"' + safe.replaceAll('"', '""') + '"';
}

export function exportPcb(doc: Project): Uint8Array {
  assertDesign(doc);
  const layout = boardLayout(doc);
  if (layout.errors.length) throw Error("PCB checks failed. " + layout.errors[0]);
  const { board, parts } = layout;
  function value(id: string) {
    const i = doc.items.find((item) => item.id === id)!;
    if (i.kind === "led" && i.seriesResistance)
      return "LED module with " + i.seriesResistance + " ohm series resistance";
    if (i.kind === "resistor")
      return i.resistance !== undefined
        ? i.resistance + " ohm"
        : (component(i.sku ?? i.kind)?.specs.Resistance ?? "220 ohm");
    if (i.kind === "capacitor" && i.capacitance !== undefined) return i.capacitance + " uF";
    return i.sku ?? i.kind;
  }
  const bom =
    [
      "Reference,Name,Value,Footprint,CenterXmm,CenterYmm,ClockwiseDegrees",
      ...parts.map((p) =>
        [
          p.id,
          p.name,
          value(p.id),
          p.type,
          p.x.toFixed(3),
          (board.height - p.y).toFixed(3),
          String(p.rotation),
        ]
          .map(csvCell)
          .join(","),
      ),
    ].join("\r\n") + "\r\n";
  const mask = strToU8(gerber(layout, "mask"));
  return zipSync({
    "Top.GTL": strToU8(gerber(layout, "top")),
    "Bottom.GBL": strToU8(gerber(layout, "bottom")),
    "Top.GTS": mask,
    "Bottom.GBS": mask,
    "Outline.GKO": strToU8(gerber(layout, "edge")),
    "Plated.drl": strToU8(drills(layout)),
    "BOM.csv": strToU8(bom),
    "layout.json": strToU8(JSON.stringify({ board, parts }, null, 2)),
    "README.txt": strToU8(
      [
        "RoboSim educational two-layer board. Independently verify against datasheets before fabrication.",
        "Metric Gerber and plated drill coordinates use a bottom-left origin. Board thickness 1.6 mm.",
        "Layout JSON has a top-left origin, clockwise rotation and schematic pin to pad mapping.",
        "Module headers are cable breakouts. They do not replicate the physical module pin layout.",
        "Verify pin assignments, drill diameters, current limits and fabricator rules. No assembly or silk layer.",
      ].join("\n"),
    ),
  });
}
