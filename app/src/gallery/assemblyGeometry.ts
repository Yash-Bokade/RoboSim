import type { V3 } from "../models";
import { assemblyGroups } from "./assemblyGroups";
import { hardwareBounds, hardwarePin } from "./hardware";

// The GLBs bake the mounting rotations into each part. Bring the catalog's
// Y-up anchors and envelopes into the same coordinate system as the visual.
type Transform = (point: V3) => V3;
const mounts: Record<string, [string, Transform]> = {
  "bench:U1": ["uno-r3", (p) => p],
  "bench:B1": ["breadboard-400", (p) => p],
  "bench:R1": ["resistor-330r", (p) => p],
  "bench:L1": ["led-5mm-red", ([x, y, z]) => [-x, y, -z]],
  "scout:uno": ["uno-r3", ([x, y, z]) => [-z, y, x]],
  "scout:sonar": ["hc-sr04", ([x, y, z]) => [x, -z, y]],
  "scout:left": ["tt-motor", ([x, y, z]) => [-y, -z, x]],
  "scout:right": ["tt-motor", ([x, y, z]) => [y, z, x]],
};

export function modelPin(model: string, pin: string): V3 | undefined {
  if (model === "bench:W1" || model === "bench:W2") {
    // The baked patch cords are individual conductors, with plugs seated
    // in these sockets. Moving either part lets a connection span the gap.
    const one = model === "bench:W1";
    const board = pin === "A" ? "bench:U1" : "bench:B1";
    const socket = pin === "A" ? (one ? "D13" : "GND") : one ? "J8" : "J13";
    const tip = modelPin(board, socket);
    return tip?.map((n, i) => n + assemblyGroups[board].origin[i] - assemblyGroups[model].origin[i]) as
      | V3
      | undefined;
  }
  const [slug, orient] = mounts[model] ?? [];
  if (!slug) return hardwarePin(model, pin);
  const p = hardwarePin(slug, pin);
  return p && orient(p);
}

// Custom assembly geometry has no loose part.json. Use the GLB envelopes in
// millimetres, including both plugs and the curved insulation on each cord.
const measured: Record<string, [V3, V3]> = {
  "scout:deck": [
    [-47.01, 13.665, -64],
    [47.01, 77.67, 65.16],
  ],
  "scout:caster": [
    [-10, 0, -56],
    [10, 20, -36],
  ],
  "bench:screws": [
    [-62.047, 0, -18.096],
    [-5.523, 6.058, 34.096],
  ],
  "bench:W1": [
    [-46.079, 3.3, -23.235],
    [24.195, 41.563, -11.027],
  ],
  "bench:W2": [
    [-48.619, 3.3, -29.002],
    [36.895, 49.833, -14.825],
  ],
};

export function modelBounds(model: string) {
  if (Object.hasOwn(measured, model)) {
    const [lo, hi] = measured[model];
    return {
      center: lo.map((v, i) => (v + hi[i]) / 2 - assemblyGroups[model].origin[i]) as V3,
      size: lo.map((v, i) => hi[i] - v) as V3,
    };
  }
  if (model === "scout:leftWheel" || model === "scout:rightWheel")
    return { center: [0, 0, 0] as V3, size: [29, 63, 63] as V3 };
  const [slug, orient] = mounts[model] ?? [];
  if (!slug) return hardwareBounds(model);
  const bounds = hardwareBounds(slug);
  if (bounds) return { center: orient(bounds.center), size: orient(bounds.size).map(Math.abs) as V3 };
}
