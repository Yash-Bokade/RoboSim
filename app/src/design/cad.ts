import { ShapeUtils, Vector2 } from "three";
import type { Item, Project } from "../lab";
import { isMesh, type MeshData } from "../mesh";
import type { V3 } from "../models";

export type Feature = {
  op: "Subtract" | "Union" | "Intersect";
  x: number;
  y: number;
  diameter: number;
  height: number;
};
export interface Sketch {
  width: number;
  height: number;
  depth: number;
  shape: "Rectangle" | "Ellipse";
  features: Feature[];
  color: string;
  target?: string;
}

declare module "../lab" {
  interface Project {
    cad?: Sketch;
  }
  interface Item {
    sketch?: Sketch;
  }
}

export const blankSketch: Sketch = {
  width: 90,
  height: 65,
  depth: 5,
  shape: "Rectangle",
  features: [],
  color: "#779ceb",
};

// A000066 Rev3e hole centres from assets/uno-r3, projected onto sketch X/Z.
export const unoMounts: Feature[] = [
  [-20.32, 24.13],
  [-19.05, -24.13],
  [31.75, -8.89],
  [31.75, 19.05],
].map(([x, y]) => ({ x, y, diameter: 3.2, height: 1, op: "Subtract" }));

const circle = (x: number, y: number, rx: number, ry = rx) =>
  Array.from({ length: 48 }, (_, i) => {
    const a = (2 * Math.PI * i) / 48;
    return new Vector2(x + rx * Math.cos(a), y + ry * Math.sin(a));
  });

// Both the plate and a circular clipping feature are convex. Clip against
// one half-plane per edge so the sketch and solid use the same boundary.
export function outline(sketch: Sketch) {
  const w = sketch.width / 2,
    h = sketch.height / 2;
  let points =
    sketch.shape === "Ellipse"
      ? circle(0, 0, w, h)
      : [new Vector2(-w, -h), new Vector2(w, -h), new Vector2(w, h), new Vector2(-w, h)];
  for (const feature of sketch.features.filter((f) => f.op === "Intersect")) {
    const crop = circle(feature.x, feature.y, feature.diameter / 2);
    for (let i = 0; i < crop.length; i++) {
      const a = crop[i],
        edge = crop[(i + 1) % crop.length].clone().sub(a);
      const side = (v: Vector2) => edge.cross(v.clone().sub(a));
      const out: Vector2[] = [];
      points.forEach((p, j) => {
        const q = points[(j + 1) % points.length],
          d = side(p),
          e = side(q);
        if (d >= 0) out.push(p);
        if (d < 0 !== e < 0) out.push(p.clone().lerp(q, d / (d - e)));
      });
      points = out.filter((p, j) => p.distanceTo(out[(j + 1) % out.length]) > 1e-6);
    }
  }
  return points;
}

export function solid(sketch: Sketch): MeshData {
  const border = outline(sketch);
  if (border.length < 3 || ShapeUtils.area(border) < 0.01)
    throw Error("The intersection removes the entire plate.");
  const details = sketch.features.filter((f) => f.op !== "Intersect");
  const inner = details.map((feature, i) => {
    const { x, y, diameter } = feature,
      radius = diameter / 2;
    for (let k = 0; k < border.length; k++) {
      const a = border[k],
        edge = border[(k + 1) % border.length].clone().sub(a).normalize();
      if (edge.cross(new Vector2(x, y).sub(a)) < radius + 0.01)
        throw Error("Move the hole or boss fully inside the outline.");
    }
    if (details.slice(0, i).some((f) => Math.hypot(x - f.x, y - f.y) < radius + f.diameter / 2 + 0.01))
      throw Error("Move the circular features apart to leave a wall.");
    return circle(x, y, radius);
  });
  const vertices: V3[] = [],
    faces: number[][] = [];
  const ring = (points: Vector2[], y: number) => points.map((p) => vertices.push([p.x, y, p.y]) - 1);
  function skin(low: number[], high: number[], invert = false) {
    low.forEach((v, i) => {
      const j = (i + 1) % low.length;
      const wall = [v, high[i], high[j], low[j]];
      faces.push(invert ? wall.reverse() : wall);
    });
  }
  function cap(points: Vector2[], ids: number[], loops: Vector2[][], indices: number[][], top: boolean) {
    const map = [...ids, ...indices.flat()];
    for (const tri of ShapeUtils.triangulateShape(points, loops)) {
      const face = tri.map((i) => map[i]);
      faces.push(top ? face.reverse() : face);
    }
  }
  // All adjacent faces share vertex indices, including the hole walls and boss shoulders.
  const half = sketch.depth / 2,
    low = ring(border, -half),
    high = ring(border, half);
  skin(low, high);
  const bottomHoles: Vector2[][] = [],
    bottomIds: number[][] = [],
    topIds: number[][] = [];
  details.forEach((f, i) => {
    const upper = ring(inner[i], half);
    topIds.push(upper);
    if (f.op === "Union") {
      const end = ring(inner[i], half + f.height);
      skin(upper, end);
      cap(inner[i], end, [], [], true);
    } else {
      const start = ring(inner[i], -half);
      bottomHoles.push(inner[i]);
      bottomIds.push(start);
      skin(start, upper, true);
    }
  });
  cap(border, high, inner, topIds, true);
  cap(border, low, bottomHoles, bottomIds, false);
  const mesh = { vertices, faces, color: sketch.color };
  if (!isMesh(mesh)) throw Error("Unable to create a closed mesh for this sketch.");
  return mesh;
}

export function commitSketch(doc: Project, sketch: Sketch, mesh: MeshData, id: string) {
  const { target, ...source } = sketch;
  const existing = doc.items.find((i) => i.id === target && i.kind === "custom" && i.sketch);
  const item: Item = {
    id,
    kind: "custom",
    name: "CAD plate",
    pos: [doc.items.length ? 110 : 0, source.depth / 2, 0],
    rot: [0, 0, 0],
    scale: 1,
    ...existing,
    mesh,
    sketch: source,
  };
  return {
    ...doc,
    cad: { ...source, target: item.id },
    items: existing ? doc.items.map((i) => (i === existing ? item : i)) : [...doc.items, item],
  };
}
