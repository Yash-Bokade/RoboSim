import * as T from "three";
import type { V3 } from "./models";
import type { Item } from "./lab";

// Local mesh coordinates are in millimeters, like the inspector and project file.
export type MeshData = { vertices: V3[]; faces: number[][]; color: string; faceColors?: string[] };
export const shapes = ["Cube", "Cylinder", "Sphere", "Cone", "Torus", "Plane"] as const;
export type Shape = (typeof shapes)[number];
export type EditMode = "Object" | "Face" | "Vertex";
export type Modeling = { mode: EditMode; index: number; pick: (id: string, index: number) => void };
export const palette = ["#9b96f4", "#8abafa", "#63cfb1", "#ffc36a", "#f78b91", "#c0c9dc", "#535d76"];
const tau = Math.PI * 2;
const round = (n: number) => +n.toFixed(3);
export function primitive(name: Shape, color = palette[0]): MeshData {
  const vertices: V3[] = [],
    faces: number[][] = [];
  // Each ring winds counterclockwise when viewed from above the part.
  function ring(radius: number, y: number, count: number) {
    return Array.from({ length: count }, (_, i) => {
      const a = (i * tau) / count + (count === 4 ? Math.PI / 4 : 0);
      return vertices.push([round(radius * Math.cos(a)), round(y), round(-radius * Math.sin(a))]) - 1;
    });
  }
  function bridge(a: number[], b: number[]) {
    const size = Math.max(a.length, b.length);
    for (let i = 0; i < size; i++) {
      const next = (i + 1) % size;
      faces.push([
        ...new Set([a[i % a.length], a[next % a.length], b[next % b.length], b[i % b.length]]),
      ]);
    }
  }
  if (name === "Cube" || name === "Cylinder" || name === "Cone" || name === "Plane") {
    const square = name === "Cube" || name === "Plane",
      r = square ? 25 * Math.SQRT2 : 25,
      n = square ? 4 : 24;
    const base = ring(r, name === "Plane" ? 0 : -25, n);
    if (name === "Plane") faces.push(base);
    else {
      const top = ring(name === "Cone" ? 0 : r, 25, name === "Cone" ? 1 : n);
      if (top.length > 1) faces.push(top);
      faces.push([...base].reverse());
      bridge(base, top);
    }
  } else if (name === "Sphere") {
    let last = ring(0, -25, 1);
    for (let i = 1; i <= 12; i++) {
      const angle = (i * Math.PI) / 12,
        next = ring(25 * Math.sin(angle), -25 * Math.cos(angle), i === 12 ? 1 : 20);
      bridge(last, next);
      last = next;
    }
  } else {
    const rings = Array.from({ length: 12 }, (_, i) =>
      ring(21 + 7 * Math.cos((i * tau) / 12), 7 * Math.sin((i * tau) / 12), 24),
    );
    rings.forEach((a, i) => bridge(a, rings[(i + 1) % rings.length]));
  }
  return { vertices, faces, color };
}
export function isMesh(data: MeshData) {
  return (
    !!data &&
    /^#[0-9a-f]{6}$/i.test(data.color) &&
    Array.isArray(data.vertices) &&
    data.vertices.length > 2 &&
    data.vertices.length <= 120000 &&
    data.vertices.every((v) => Array.isArray(v) && v.length === 3 && v.every(Number.isFinite)) &&
    Array.isArray(data.faces) &&
    (data.faceColors === undefined ||
      (Array.isArray(data.faceColors) &&
        data.faceColors.length <= data.faces.length &&
        data.faceColors.every((c) => typeof c === "string" && /^#[0-9a-f]{6}$/i.test(c)))) &&
    data.faces.length > 0 &&
    data.faces.length <= 120000 &&
    data.faces.every(
      (f) =>
        Array.isArray(f) &&
        f.length >= 3 &&
        f.length <= 64 &&
        f.every((n) => Number.isInteger(n) && n >= 0 && n < data.vertices.length),
    )
  );
}
export function faceNormal(data: MeshData, index: number) {
  const [a, b, c] = data.faces[index].map((id) => new T.Vector3(...data.vertices[id]));
  return b.sub(a).cross(c.sub(a)).normalize();
}
export function faceCenter(data: MeshData, index: number) {
  const f = data.faces[index];
  return f
    .reduce((v, i) => v.add(new T.Vector3(...data.vertices[i])), new T.Vector3())
    .divideScalar(f.length);
}
export function offsetPoints(data: MeshData, ids: number[], delta: V3): MeshData {
  const affected = new Set(ids);
  return {
    ...data,
    vertices: data.vertices.map((v, i) =>
      affected.has(i) ? (v.map((n, k) => round(n + delta[k])) as V3) : v,
    ),
  };
}
export function extrude(data: MeshData, index: number, distance: number, inset = 0): MeshData {
  const face = data.faces[index],
    vertices = [...data.vertices],
    faces = [...data.faces];
  const normal = faceNormal(data, index),
    center = faceCenter(data, index);
  const cap = face.map((i) => {
    const v = new T.Vector3(...vertices[i]).lerp(center, inset).addScaledVector(normal, distance);
    return vertices.push(v.toArray().map(round) as V3) - 1;
  });
  faces[index] = cap;
  face.forEach((id, i) => {
    const j = (i + 1) % face.length;
    faces.push([id, face[j], cap[j], cap[i]]);
  });
  return { ...data, vertices, faces };
}
export function dimensions(mesh: MeshData) {
  return new T.Box3()
    .setFromPoints(mesh.vertices.map((v) => new T.Vector3(...v)))
    .getSize(new T.Vector3())
    .toArray();
}
export function meshGeometry(mesh: MeshData) {
  const positions: number[] = [],
    polygons: number[] = [];
  mesh.faces.forEach((f, i) => {
    for (let j = 1; j < f.length - 1; j++) {
      for (const id of [f[0], f[j], f[j + 1]]) positions.push(...mesh.vertices[id]);
      polygons.push(i);
    }
  });
  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
  if (mesh.faceColors) {
    const c = new T.Color(),
      colors = new Float32Array(positions.length);
    polygons.forEach((face, i) => {
      c.set(mesh.faceColors?.[face] ?? mesh.color);
      for (let j = 0; j < 3; j++) c.toArray(colors, i * 9 + j * 3);
    });
    geometry.setAttribute("color", new T.BufferAttribute(colors, 3));
  }
  geometry.scale(0.04, 0.04, 0.04);
  geometry.computeVertexNormals();
  geometry.userData.polygons = polygons;
  return geometry;
}
export function meshObject(data: MeshData) {
  const group = new T.Group(),
    mesh = new T.Mesh(
      meshGeometry(data),
      new T.MeshStandardMaterial({
        color: data.faceColors ? "#ffffff" : data.color,
        vertexColors: !!data.faceColors,
        roughness: 0.57,
        metalness: 0.12,
        side: T.DoubleSide,
      }),
    );
  mesh.castShadow = mesh.receiveShadow = true;
  group.add(mesh);
  group.userData.data = data;
  return group;
}
export function disposeMesh(group: T.Group) {
  if (!group.userData.data) return;
  const obj = group.children[0] as T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>;
  obj.geometry.dispose();
  obj.material.dispose();
}
export function resize(item: Item, axis: number, factor: number) {
  const mesh = item.mesh!;
  return {
    ...item,
    mesh: {
      ...mesh,
      vertices: mesh.vertices.map((v) => v.map((n, i) => (axis === i ? round(n * factor) : n)) as V3),
    },
  };
}
