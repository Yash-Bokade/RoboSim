import * as T from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

export type V3 = [number, number, number];
export const homeEye: V3 = [7, 7.6, 9];
export const homeCenter: V3 = [0, 1.97, 0];
export const homeWidth = 11.85;
const navy = 0x222b40,
  black = 0x10121b,
  rubber = 0x191e2a,
  metal = 0xc5d2e1,
  steel = 0x67778e,
  brass = 0xffb438,
  yellow = 0xffad04,
  white = 0xeff3ff,
  blue = 0x1464ce,
  pi = Math.PI;
const materials = new Map<number, T.MeshStandardMaterial>();
const shapes = new Map<string, T.BufferGeometry>();
function cached(k: string, create: () => T.BufferGeometry) {
  if (!shapes.has(k)) shapes.set(k, create());
  return shapes.get(k)!;
}
type Paint = number | T.MeshStandardMaterial;
function paint(color: Paint) {
  if (typeof color !== "number") return color;
  if (!materials.has(color)) {
    const m = [metal, steel, brass].includes(color);
    materials.set(
      color,
      new T.MeshStandardMaterial({ color, metalness: m ? 0.56 : 0.06, roughness: m ? 0.27 : 0.56 }),
    );
  }
  return materials.get(color)!;
}
function lit(color: number, intensity = 1) {
  return new T.MeshStandardMaterial({
    color,
    emissive: color,
    emissiveIntensity: intensity,
    roughness: 0.2,
  });
}
function group(parent: T.Group, x = 0, y = 0, z = 0) {
  const g = new T.Group();
  g.position.set(x, y, z);
  parent.add(g);
  return g;
}
function shape(g: T.Group, geometry: T.BufferGeometry, c: Paint, x: number, y: number, z: number) {
  const o = new T.Mesh(geometry, paint(c));
  o.position.set(x, y, z);
  o.castShadow = o.receiveShadow = true;
  g.add(o);
  return o;
}
function box(
  g: T.Group,
  c: Paint,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  r = 0,
) {
  const geo = r
    ? cached(`b${w}/${h}/${d}/${r}`, () => new RoundedBoxGeometry(w, h, d, 1, r))
    : cached("cube", () => new T.BoxGeometry());
  const o = shape(g, geo, c, x, y, z);
  if (!r) o.scale.set(w, h, d);
  return o;
}
function cyl(
  g: T.Group,
  c: Paint,
  x: number,
  y: number,
  z: number,
  r: number,
  h: number,
  n = 32,
  axis = "y",
) {
  const o = shape(
    g,
    cached(`c${n}`, () => new T.CylinderGeometry(1, 1, 1, n)),
    c,
    x,
    y,
    z,
  );
  o.scale.set(r, h, r);
  if (axis === "x") o.rotation.z = pi / 2;
  if (axis === "z") o.rotation.x = pi / 2;
  return o;
}
function ring(
  g: T.Group,
  c: Paint,
  x: number,
  y: number,
  z: number,
  r: number,
  t: number,
  axis = "y",
) {
  const o = shape(
    g,
    cached(`r${r}/${t}`, () => new T.TorusGeometry(r, t, 8, 48)),
    c,
    x,
    y,
    z,
  );
  if (axis === "y") o.rotation.x = pi / 2;
  if (axis === "x") o.rotation.y = pi / 2;
  return o;
}
function slab(g: T.Group, c: Paint, y: number, w: number, h: number, d: number, r: number) {
  const path = new T.Shape();
  path.moveTo(-w / 2 + r, -d / 2);
  path.lineTo(w / 2 - r, -d / 2);
  path.quadraticCurveTo(w / 2, -d / 2, w / 2, -d / 2 + r);
  path.lineTo(w / 2, d / 2 - r);
  path.quadraticCurveTo(w / 2, d / 2, w / 2 - r, d / 2);
  path.lineTo(-w / 2 + r, d / 2);
  path.quadraticCurveTo(-w / 2, d / 2, -w / 2, d / 2 - r);
  path.lineTo(-w / 2, -d / 2 + r);
  path.quadraticCurveTo(-w / 2, -d / 2, -w / 2 + r, -d / 2);
  shape(
    g,
    cached(
      `s${w}/${d}/${h}/${r}`,
      () =>
        new T.ExtrudeGeometry(path, {
          depth: h - 0.024,
          bevelSegments: 2,
          bevelThickness: 0.012,
          bevelSize: 0.012,
          curveSegments: 5,
        }),
    ),
    c,
    0,
    y - h / 2 + 0.012,
    0,
  ).rotation.x = -pi / 2;
}
const maps = new Map<string, T.MeshStandardMaterial>();
function decal(
  g: T.Group,
  key: string,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  top: boolean,
  draw: (ctx: CanvasRenderingContext2D) => void,
) {
  if (!maps.has(key)) {
    const can = document.createElement("canvas");
    can.width = 768;
    can.height = Math.round((768 * h) / w);
    const ctx = can.getContext("2d")!;
    ctx.scale(can.width / 768, can.height / Math.round((768 * h) / w));
    draw(ctx);
    const map = new T.CanvasTexture(can);
    map.colorSpace = T.SRGBColorSpace;
    map.anisotropy = 8;
    maps.set(
      key,
      new T.MeshStandardMaterial({ map, transparent: true, alphaTest: 0.32, roughness: 0.75 }),
    );
  }
  const o = shape(
    g,
    cached("decal", () => new T.PlaneGeometry()),
    maps.get(key)!,
    x,
    y,
    z,
  );
  o.scale.set(w, h, 1);
  if (top) o.rotation.x = -pi / 2;
  o.castShadow = false;
}
function label(
  g: T.Group,
  text: string,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  top = true,
  color = "#f1f7ff",
) {
  decal(g, text + color, x, y, z, w, h, top, (ctx) => {
    ctx.font = `bold ${ctx.canvas.height * 0.95}px DejaVu Sans, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = color;
    ctx.fillText(text, 384, ctx.canvas.height * 0.54, 768);
  });
}
function screw(g: T.Group, x: number, y: number, z: number, r = 0.09) {
  cyl(g, steel, x, y, z, r * 1.28, 0.028, 16);
  cyl(g, metal, x, y + 0.025, z, r, 0.046, 12);
  cyl(g, navy, x, y + 0.049, z, r * 0.51, 0.008, 6);
}
export function tube(g: T.Group, color: Paint, points: V3[], size = 0.037) {
  const path = new T.CatmullRomCurve3(points.map((v) => new T.Vector3(...v)));
  return shape(g, new T.TubeGeometry(path, 30, size, 8, false), color, 0, 0, 0);
}
function wheel(g: T.Group) {
  cyl(g, rubber, 0, 0, 0, 1.076, 0.94, 60, "x");
  for (let i = 0; i < 30; i++) {
    const s = group(g);
    s.rotation.x = (i * pi) / 15;
    for (const sign of [-1, 1]) {
      const b = box(s, 0x202430, sign * 0.255, 1.061, 0, 0.505, 0.178, 0.172, 0.032);
      b.rotation.y = sign * 0.21;
    }
  }
  for (const sign of [-1, 1]) {
    const side = group(g);
    side.rotation.y = (sign * pi) / 2;
    ring(side, rubber, 0, 0, 0.447, 0.914, 0.084, "z");
    ring(side, black, 0, 0, 0.498, 0.81, 0.039, "z");
    ring(side, 0x2e3442, 0, 0, 0.519, 0.935, 0.01, "z");
    cyl(side, 0xbf6404, 0, 0, 0.488, 0.786, 0.05, 56, "z");
    cyl(side, yellow, 0, 0, 0.524, 0.75, 0.072, 56, "z");
    ring(side, 0xffc521, 0, 0, 0.563, 0.69, 0.051, "z");
    cyl(side, 0xd77b03, 0, 0, 0.558, 0.62, 0.026, 56, "z");
    cyl(side, yellow, 0, 0, 0.573, 0.565, 0.025, 48, "z");
    for (let i = 0; i < 6; i++) {
      const a = group(side);
      a.rotation.z = (i * pi) / 3;
      cyl(a, 0xc17406, 0, 0.442, 0.586, 0.122, 0.012, 16, "z");
      cyl(a, 0x241d1b, 0, 0.442, 0.593, 0.099, 0.01, 16, "z");
    }
    cyl(side, 0xffbf0b, 0, 0, 0.61, 0.303, 0.105, 36, "z");
    cyl(side, black, 0, 0, 0.675, 0.21, 0.045, 32, "z");
    cyl(side, metal, 0, 0, 0.716, 0.143, 0.091, 6, "z");
    cyl(side, steel, 0, 0, 0.767, 0.083, 0.02, 24, "z");
    cyl(side, navy, 0, 0, 0.78, 0.051, 0.02, 6, "z");
  }
}
function chassis(g: T.Group) {
  slab(g, 0x282f46, 1.01, 4.43, 0.18, 6.49, 0.55);
  slab(g, steel, 1.096, 4.42, 0.045, 6.48, 0.54);
  box(g, black, 0, 1.6, 0, 3.94, 1, 5.94, 0.18);
  for (const x of [-1, 1])
    for (const z of [-1, 1]) {
      const a = group(g, x * 1.9, 0, z * 2.94);
      cyl(a, brass, 0, 1.65, 0, 0.115, 1.1, 6);
      for (const y of [1.17, 2.086]) cyl(a, steel, 0, y, 0, 0.155, 0.078, 16);
      screw(a, 0, 2.393, 0, 0.111);
      const mount = group(g, x * 2.12, 1.31, z * 1.74);
      box(mount, yellow, 0, 0, 0, 0.42, 0.65, 1.46, 0.089);
      cyl(mount, steel, 0, -0.15, 0, 0.28, 0.65, 24, "x");
    }
  for (const x of [-1, 1]) {
    box(g, navy, x * 2.04, 1.63, 0, 0.21, 0.82, 1.32, 0.08);
    for (let i = -2; i <= 2; i++)
      box(g, black, x * 2.148, 1.64, i * 0.213, 0.03, 0.48, 0.088, 0.012).rotation.x = -0.18;
    cyl(g, brass, x * 2.17, 1.63, 0.7, 0.075, 1, 6);
    cyl(g, brass, x * 2.17, 1.63, -0.7, 0.075, 1, 6);
  }
  slab(g, 0x13192b, 2.198, 4.65, 0.18, 6.65, 0.5);
  slab(g, steel, 2.29, 4.655, 0.044, 6.655, 0.5);
  slab(g, 0x353e56, 2.35, 4.63, 0.081, 6.63, 0.5);
  for (const x of [-1, 1]) {
    for (let i = -3; i <= 3; i++) cyl(g, black, x * 2.167, 2.394, i * 0.39, 0.075, 0.009, 14);
    for (const z of [-2.26, 2.26]) {
      screw(g, x * 2.08, 2.395, z);
      box(g, black, x * 1.71, 2.393, z, 0.135, 0.52 / 100, 0.43, 0.002);
    }
    box(g, black, x * 1.67, 1.624, 3.15, 0.67, 0.58, 0.26, 0.11);
    box(g, steel, x * 1.67, 1.64, 3.29, 0.475, 0.257, 0.08, 0.039);
    box(g, lit(0x3efffa, 1.6), x * 1.67, 1.64, 3.338, 0.39, 0.167, 0.04, 0.018);
  }
  box(g, navy, 0, 1.624, 3.18, 2.6, 0.824, 0.32, 0.13);
  box(g, black, 0, 1.624, 3.34, 2.39, 0.607, 0.077, 0.033);
  label(g, "RoboSim", 0, 1.625, 3.383, 1.55, 0.354, false);
  for (const x of [-1, 1]) {
    cyl(g, steel, x * 1.03, 1.64, 3.389, 0.064, 0.04, 10, "z");
    cyl(g, black, x * 1.03, 1.64, 3.416, 0.035, 0.018, 6, "z");
  }
  for (const x of [-1.5, -0.54, -0.15, 1.76])
    for (const z of [-1.38, 1.18]) cyl(g, brass, x, 2.52, z, 0.095, 0.26, 6);
}
function header(g: T.Group, x: number, z: number, n: number) {
  box(g, black, x, 0.157, z, 0.149, 0.231, n * 0.119, 0.015);
  for (let i = 0; i < n; i++) {
    const dz = z + (i - (n - 1) * 0.5) * 0.119;
    box(g, steel, x, 0.274, dz, 0.078, 0.007, 0.078);
    box(g, 0x060712, x, 0.28, dz, 0.056, 0.008, 0.056);
    box(g, brass, x, -0.061, dz, 0.034, 0.05, 0.035);
  }
}
function chip(g: T.Group, x: number, y: number, z: number, w: number, d: number, n: number) {
  box(g, 0x181b26, x, y, z, w, 0.168, d, 0.032);
  for (const s of [-1, 1])
    for (let i = 0; i < n; i++)
      box(
        g,
        metal,
        x + s * w * 0.52,
        y - 0.033,
        z + d * 0.925 * ((i + 0.5) / n - 0.5),
        0.102,
        0.118,
        (d / n) * 0.5,
      );
  cyl(g, 0x383e50, x - w * 0.29, y + 0.087, z + d * 0.39, 0.046, 0.01, 14);
}
function arduino(g: T.Group) {
  slab(g, 0x006d9b, 0, 2.34, 0.098, 3.053, 0.105);
  decal(g, "uno", 0, 0.052, 0, 2.317, 3.03, true, (ctx) => {
    ctx.fillStyle = "#007faa";
    ctx.fillRect(0, 0, 768, 1010);
    ctx.strokeStyle = "#2695b2";
    ctx.lineWidth = 3;
    for (let i = 0; i < 18; i++) {
      ctx.beginPath();
      ctx.moveTo(120, i * 41 + 64);
      ctx.lineTo(355, i * 41 + 64);
      ctx.lineTo(416, i * 41 + 124);
      ctx.lineTo(672, i * 41 + 124);
      ctx.stroke();
    }
    ctx.fillStyle = "white";
    ctx.font = "bold 22px sans-serif";
    ctx.fillText("DIGITAL (PWM~)", 116, 81);
    ctx.fillText("ANALOG IN", 458, 86);
    ctx.fillText("POWER", 499, 496);
    ctx.font = "bold 16px monospace";
    for (let i = 0; i < 14; i++) {
      ctx.fillText(String(i), 106, 133 + 39 * i);
      ctx.fillText(i < 6 ? "A" + i : "V" + i, 609, 129 + 39 * i);
    }
    ctx.font = "bold 108px sans-serif";
    ctx.fillText("∞", 197, 361);
    ctx.font = "bold 38px sans-serif";
    ctx.fillText("UNO", 193, 410);
    ctx.font = "bold 26px sans-serif";
    ctx.fillText("ARDUINO", 177, 451);
    ctx.font = "bold 18px monospace";
    ctx.fillText("ON", 308, 680);
    ctx.fillText("RX", 161, 556);
    ctx.fillText("TX", 161, 614);
  });
  for (const x of [-1, 1])
    for (const z of [-1.36, 1.36]) {
      cyl(g, metal, x, 0.055, z, 0.092, 0.009);
      cyl(g, navy, x, 0.061, z, 0.06, 0.01);
    }
  for (const s of [-1, 1]) {
    header(g, s * 1.02, -0.733, 9);
    header(g, s * 1.02, 0.344, 8);
  }
  box(g, metal, -0.507, 0.254, 1.26, 0.565, 0.437, 0.703, 0.052);
  box(g, steel, -0.507, 0.254, 1.621, 0.495, 0.347, 0.023, 0.01);
  box(g, black, -0.507, 0.254, 1.636, 0.413, 0.301, 0.02, 0.01);
  box(g, white, -0.507, 0.269, 1.65, 0.26, 0.1, 0.026);
  for (const s of [-1, 1]) box(g, steel, -0.507 + s * 0.14, 0.475, 1.26, 0.068, 0.009, 0.115);
  box(g, black, 0.77, 0.218, 1.237, 0.449, 0.35, 0.591, 0.059);
  cyl(g, black, 0.77, 0.236, 1.49, 0.205, 0.39, 32, "z");
  cyl(g, steel, 0.77, 0.236, 1.69, 0.135, 0.018, 24, "z");
  cyl(g, black, 0.77, 0.236, 1.7, 0.112, 0.02, 24, "z");
  cyl(g, brass, 0.77, 0.236, 1.72, 0.038, 0.06, 16, "z");
  chip(g, 0.316, 0.157, -0.39, 0.427, 1.5, 14);
  const a = group(g, 0.317, 0.247, -0.39);
  a.rotation.y = -pi / 2;
  label(a, "ATMEGA328P", 0, 0, 0, 1, 0.106, true, "#a1aaba");
  chip(g, -0.38, 0.141, 0.563, 0.305, 0.324, 6);
  for (const x of [0.089, 0.39]) {
    cyl(g, navy, x, 0.209, 1.109, 0.131, 0.3);
    cyl(g, metal, x, 0.373, 1.109, 0.123, 0.043);
    box(g, steel, x, 0.399, 1.109, 0.135, 0.006, 0.01);
  }
  box(g, metal, -0.99, 0.129, 1.092, 0.25, 0.149, 0.262, 0.015);
  cyl(g, 0xff3838, -0.99, 0.223, 1.092, 0.097, 0.073);
  for (const x of [-0.62, -0.49])
    for (const z of [-1.193, -1.06, -0.927]) {
      box(g, black, x, 0.102, z, 0.128, 0.115, 0.127);
      box(g, brass, x, 0.213, z, 0.046, 0.289, 0.046);
    }
  for (let i = 0; i < 7; i++) {
    box(g, metal, 0.709, 0.087, -0.929 + i * 0.229, 0.154, 0.07, 0.087);
    box(g, i === 3 ? 0xce9235 : navy, 0.709, 0.119, -0.929 + i * 0.229, 0.098, 0.026, 0.087);
  }
  box(g, lit(0x31ff66, 2), -0.176, 0.103, 0.51, 0.119, 0.062, 0.081);
  box(g, lit(0xff8223), -0.48, 0.102, 0.149, 0.12, 0.062, 0.081);
  box(g, metal, 0.115, 0.139, 0.607, 0.21, 0.18, 0.354, 0.072);
}
function bread(g: T.Group) {
  box(g, 0xd8deec, 0, 0.139, 0, 1.683, 0.277, 3.63, 0.054);
  for (const s of [-1, 1]) {
    box(g, white, 0.421 * s, 0.285, 0, 0.77, 0.077, 3.566, 0.017);
    box(g, 0xaab2c2, 0.504 * s, 0.325, 0, 0.009, 0.006, 3.51);
  }
  decal(g, "bread", 0, 0.328, 0, 1.595, 3.51, true, (ctx) => {
    for (const s of [-1, 1]) {
      ctx.fillStyle = "#ff4148";
      ctx.fillRect(384 + s * 353, 23, 6, 1642);
      ctx.fillStyle = "#237af7";
      ctx.fillRect(384 + s * 254, 23, 6, 1642);
      for (let i = 0; i < 30; i++)
        for (let j = 0; j < 7; j++) {
          const x = 384 + s * (42 + j * 43 + (j > 4 ? 26 : 0)),
            y = 57 + i * 54;
          ctx.fillStyle = "#a1abc2";
          ctx.fillRect(x - 15, y - 15, 30, 30);
          ctx.fillStyle = "#242935";
          ctx.fillRect(x - 10, y - 10, 20, 20);
        }
    }
  });
}
function ultrasonic(g: T.Group) {
  box(g, 0x1158c0, 0, 0, 0, 2.37, 1.044, 0.113, 0.052);
  for (const x of [-1, 1])
    for (const y of [-0.414, 0.414]) {
      cyl(g, metal, x * 1.08, y, 0.065, 0.062, 0.022, 16, "z");
      cyl(g, navy, x * 1.08, y, 0.079, 0.038, 0.016, 16, "z");
    }
  for (const x of [-0.637, 0.637]) {
    cyl(g, navy, x, 0, 0.116, 0.456, 0.128, 48, "z");
    cyl(g, metal, x, 0, 0.412, 0.435, 0.572, 48, "z");
    cyl(g, steel, x, 0, 0.701, 0.373, 0.026, 48, "z");
    ring(g, metal, x, 0, 0.708, 0.402, 0.046, "z");
    cyl(g, black, x, 0, 0.723, 0.338, 0.015, 48, "z");
    ring(g, 0x323849, x, 0, 0.737, 0.32, 0.014, "z");
    for (let i = -6; i <= 6; i++)
      for (let j = -6; j <= 6; j++)
        if (i * i + j * j < 39)
          cyl(g, 0x424d62, x + i * 0.048, j * 0.048, 0.733, 0.013, 0.009, 6, "z");
    label(g, x < 0 ? "T" : "R", x * 1.68, -0.199, 0.06, 0.092, 0.103, false);
  }
  label(g, "HC-SR04", 0, 0.368, 0.06, 0.491, 0.105, false);
  box(g, metal, 0, -0.031, 0.119, 0.214, 0.388, 0.12, 0.051);
  box(g, black, 0, -0.469, -0.094, 0.614, 0.173, 0.211, 0.032);
  for (let i = 0; i < 4; i++) box(g, brass, (i - 1.5) * 0.149, -0.544, -0.105, 0.047, 0.211, 0.047);
}
function led(g: T.Group, color: number, on = true) {
  for (const x of [-0.067, 0.067]) box(g, metal, x, 0.158, 0, 0.033, 0.358, 0.036);
  const c = lit(color, on ? 0.73 : 0.1);
  c.transparent = true;
  c.opacity = 0.92;
  cyl(g, c, 0, 0.35, 0, 0.168, 0.086);
  cyl(g, c, 0, 0.491, 0, 0.144, 0.244);
  shape(
    g,
    cached("led", () => new T.SphereGeometry(0.144, 24, 10, 0, 2 * pi, 0, pi / 2)),
    c,
    0,
    0.612,
    0,
  );
  cyl(g, lit(color, on ? 2 : 0.3), 0, 0.49, 0, 0.105, 0.208);
}
function lidar(g: T.Group) {
  slab(g, navy, 0.061, 1.452, 0.12, 1.452, 0.242);
  for (const x of [-0.583, 0.583]) for (const z of [-0.583, 0.583]) screw(g, x, 0.129, z, 0.067);
  cyl(g, black, 0, 0.231, 0, 0.718, 0.289, 48);
  ring(g, steel, 0, 0.311, 0, 0.693, 0.027);
  cyl(g, 0x12141e, 0, 0.482, 0, 0.618, 0.325, 48);
  cyl(g, lit(0x15e5ff), 0, 0.547, 0, 0.643, 0.069, 48);
  cyl(g, navy, 0, 0.773, 0, 0.701, 0.345, 48);
  ring(g, navy, 0, 0.924, 0, 0.653, 0.049);
  cyl(g, rubber, 0, 0.961, 0, 0.6, 0.053, 48);
  ring(g, 0x444e66, 0, 0.989, 0, 0.441, 0.013);
  label(g, "LiDAR", 0, 0.994, 0, 0.609, 0.167);
}
function moduleBoard(g: T.Group, pico: boolean) {
  slab(g, pico ? 0x099959 : 0x20242a, 0.01, 1.18, 0.1, 2.21, 0.12);
  for (const s of [-1, 1])
    for (let i = 0; i < 18; i++) {
      cyl(g, brass, s * 0.513, 0.076, i * 0.116 - 0.985, 0.058, 0.033, 12);
      box(g, metal, s * 0.513, -0.12, i * 0.116 - 0.985, 0.039, 0.48, 0.039);
    }
  box(g, metal, 0, 0.135, 1, 0.433, 0.184, 0.373, 0.043);
  box(g, black, 0, 0.135, 1.193, 0.344, 0.09, 0.012);
  chip(g, 0, 0.161, 0.129, 0.58, 0.571, 8);
  if (!pico) {
    box(g, metal, 0, 0.157, -0.539, 0.861, 0.204, 0.745, 0.04);
    label(g, "ESP32", 0, 0.264, -0.591, 0.697, 0.186);
  } else label(g, "PICO", 0, 0.068, -0.724, 0.594, 0.216);
  for (let i = -1; i <= 1; i++) box(g, metal, i * 0.24, 0.126, 0.658, 0.107, 0.13, 0.134);
}
function servo(g: T.Group) {
  box(g, 0x1155d4, 0, 0.729, 0, 1.56, 1.46, 0.81, 0.086);
  box(g, 0x1241a5, 0, 1.116, 0, 2.16, 0.162, 0.804, 0.064);
  box(g, navy, 0, 0.697, 0.407, 1.234, 0.563, 0.019);
  label(g, "SG90", 0, 0.723, 0.425, 0.997, 0.339, false, "#ffcf42");
  cyl(g, blue, -0.297, 1.467, 0, 0.42, 0.303);
  cyl(g, white, -0.297, 1.692, 0, 0.196, 0.2);
  const horn = group(g, -0.297, 1.835);
  horn.name = "rotorHorn";
  horn.rotation.y = 0.44;
  box(horn, white, 0, 0, 0, 2.18, 0.138, 0.209, 0.054);
  screw(horn, 0, 0.083, 0);
  for (let i = 0; i < 3; i++)
    tube(
      g,
      [0xff2020, 0xff9d00, 0x4f301f][i],
      [
        [0.61, 0.22, i * 0.114],
        [1.26, 0.228, i * 0.114],
        [1.79, 0.028, 0.34 + i * 0.114],
        [1.93, 0, 0.875 + i * 0.114],
      ],
      0.045,
    );
}
function motor(g: T.Group) {
  box(g, yellow, 0, 0, 0, 1.617, 0.902, 0.847, 0.092);
  cyl(g, metal, -1.193, 0, 0, 0.431, 0.9, 32, "x");
  cyl(g, black, -1.623, 0, 0, 0.393, 0.14, 32, "x");
  cyl(g, white, 0.413, 0, 0.49, 0.23, 0.28, 32, "z");
  box(g, white, 0.413, 0, 0.76, 0.26, 0.256, 0.38, 0.076);
  g.children[g.children.length-1].name = "rotorShaft";
  for (const x of [-0.49, 0.176, 0.667]) cyl(g, metal, x, 0.214, 0.434, 0.068, 0.051, 12, "z");
}
function jump(g: T.Group, c: number, p: V3[]) {
  for (const [x, y, z] of [p[0], p[p.length - 1]]) {
    box(g, black, x, y + 0.092, z, 0.108, 0.206, 0.108, 0.02);
    box(g, brass, x, y, z, 0.042, 0.114, 0.042);
  }
  tube(
    g,
    c,
    p.map(([x, y, z], i) => [x, y + (!i || i === p.length - 1 ? 0.172 : 0), z]),
    0.035,
  );
}
export const assembly: Record<string, V3> = {
  chassis: [0, 0, 0],
  wheel: [2.68, 1.15, 1.76],
  wheel2: [2.68, 1.15, -1.76],
  wheel3: [-2.68, 1.15, 1.76],
  wheel4: [-2.68, 1.15, -1.76],
  uno: [0.81, 2.64, 0.083],
  bread: [-1.405, 2.567, -0.159],
  sonar: [0, 3.062, 2.671],
  lidar: [0.138, 2.403, -2.468],
  led: [-1.46, 2.905, 0.642],
  led2: [-1.46, 2.905, 0.257],
  led3: [-1.46, 2.905, -0.124],
  wire: [0, 0, 0],
};
export const pinColors = [0xff2933, 0xffc300, 0x009dff, 0x12d671, 0xfc6025, 0xaf59ff];
function cables(g: T.Group) {
  for (let i = 0; i < 5; i++) {
    const z = -1.064 + i * 0.237;
    jump(g, [0x296bff, 0xf92e33, 0xffb300, 0x00cd65, 0x9e52fa][i], [
      [-0.207, 2.917, z],
      [-0.23, 3.45, z],
      [-0.48, 3.77 + i * 0.021, z - 0.136],
      [-0.837 - i * 0.074, 3.83 + i * 0.02, z - 0.144],
      [-1.193 - i * 0.088, 3.515, z - 0.084],
      [-1.214 - i * 0.09, 2.903, z],
    ]);
  }
  for (let i = 0; i < 4; i++) {
    const z = 0.231 + i * 0.119;
    jump(g, [0xff3822, 0xffbb04, 0x2475ff, 0x29cb71][i], [
      [-0.21, 2.916, z],
      [-0.23 + i * 0.077, 3.48, z + 0.11],
      [0.079 + i * 0.161, 3.62 - i * 0.082, 1.09 + i * 0.18],
      [0.18 + i * 0.109, 3.415, 1.967],
      [0.229 - i * 0.148, 2.99, 2.465],
    ]);
  }
  for (let i = 0; i < 3; i++)
    jump(g, [0xff3020, 0xffc400, 0x151822][i], [
      [1.83, 2.916, -0.895 + i * 0.238],
      [1.85 + i * 0.095, 3.543, -1.425],
      [1.491 + i * 0.078, 3.76, -1.976 - i * 0.129],
      [0.71, 2.58, -2.078 - i * 0.163],
    ]);
  for (let i = 0; i < 2; i++)
    jump(g, [0xff3424, 0x1d68fa][i], [
      [-1.99, 2.906, 0.91 + i * 0.123],
      [-1.94, 3.23, 1.447 + i * 0.151],
      [-1.277, 3.387, 1.436 + i * 0.159],
      [-0.802, 2.91, 0.91 + i * 0.13],
    ]);
}
export function partModel(id: string, on = true) {
  const g = new T.Group();
  switch (id) {
    case "chassis":
      chassis(g);
      break;
    case "wheel":
      wheel(g);
      break;
    case "uno":
      arduino(g);
      break;
    case "bread":
      bread(g);
      break;
    case "sonar":
      ultrasonic(g);
      break;
    case "led":
      led(g, 0xff1022, on);
      break;
    case "green":
      led(g, 0x0aff53, on);
      break;
    case "amber":
      led(g, 0xff9600, on);
      break;
    case "lidar":
      lidar(g);
      break;
    case "esp":
    case "pico":
      moduleBoard(g, id === "pico");
      break;
    case "motor":
      motor(g);
      break;
    case "servo":
      servo(g);
      break;
    case "resistor":
      cyl(g, metal, 0, 0, 0, 0.024, 2.396, 16, "x");
      cyl(g, 0xffd28d, 0, 0, 0, 0.155, 1.115, 28, "x");
      for (const s of [-1, 1]) ring(g, 0xffd28d, s * 0.449, 0, 0, 0.107, 0.083, "x");
      for (let i = 0; i < 4; i++)
        cyl(
          g,
          [0xa52c14, black, 0xff6c18, brass][i],
          i * 0.19 - 0.292,
          0,
          0,
          0.163,
          0.084,
          24,
          "x",
        );
      break;
    case "capacitor":
      cyl(g, 0x24549b, 0,.24,0,.16,.48,32);
      cyl(g, metal, 0,.486,0,.149,.015,32);
      box(g, 0xcbddfe, .148,.24,0,.026,.41,.12);
      for(const x of [-.07,.07]) cyl(g,metal,x,-.10,0,.012,.2,12);
      break;
    case "driver":
      box(g, 0xb52539,0,0,0,.813,.064,.813,.024);
      chip(g,0,.059,0,.216,.405,24);
      for(const x of [-.355,.355]) for(let i=0;i<8;i++)
        ring(g,brass,x,.035,(i-3.5)*.1016,.029,.01,"y");
      label(g,"TB6612",0,.039,.304,.426,.074);
      break;
    case "battery":
      for (const s of [-1, 1]) {
        cyl(g, 0x2774d0, s * 0.348, 0, 0, 0.345, 2.141, 32, "z");
        cyl(g, metal, s * 0.348, 0, 1.094, 0.261, 0.069, 32, "z");
        cyl(g, metal, s * 0.348, 0, 1.151, 0.152, 0.092, 32, "z");
        label(g, "+", s * 0.348, 0.353, 0.859, 0.202, 0.178);
      }
      break;
    case "switch":
      box(g, black, 0, 0.084, 0, 0.865, 0.155, 0.87, 0.052);
      box(g, metal, 0, 0.216, 0, 0.848, 0.166, 0.857, 0.036);
      cyl(g, 0xf23025, 0, 0.372, 0, 0.267, 0.249);
      for (const x of [-0.5, 0.5])
        for (const z of [-0.328, 0.328]) box(g, metal, x, -0.11, z, 0.076, 0.43, 0.112);
      break;
    case "camera":
      box(g, 0x13634a, 0, 0.55, 0, 1.426, 1.11, 0.099, 0.046);
      box(g, navy, 0, 0.55, 0.192, 0.821, 0.824, 0.36, 0.05);
      cyl(g, black, 0, 0.55, 0.45, 0.342, 0.242, 32, "z");
      ring(g, steel, 0, 0.55, 0.574, 0.249, 0.014, "z");
      cyl(g, 0x293d7b, 0, 0.55, 0.586, 0.157, 0.023, 24, "z");
      break;
    case "ic":
      chip(g, 0, 0.114, 0, 0.584, 1.42, 8);
      label(g, "NE555", 0, 0.206, 0, 0.518, 0.124);
      break;
    case "wire":
      for (let i = 0; i < 4; i++)
        jump(g, pinColors[i], [
          [0, 0, i * 0.15],
          [0, 1, i * 0.15],
          [1, 1.32, i * 0.15],
          [1.62, 0, i * 0.15],
        ]);
      break;
  }
  return g;
}
export function buildPart(id: string, kind: string, on = true) {
  if (id === "wire") {
    const obj = new T.Group();
    cables(obj);
    return obj;
  }
  return partModel(id === "led2" ? "amber" : id === "led3" ? "green" : kind, on);
}
