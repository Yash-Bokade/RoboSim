import * as T from "three";
import { modelPin } from "./gallery/assemblyGeometry";
import { catalog, initialLinks, initialItems, type Project } from "./lab";
import { tube, type V3 } from "./models";

// Pin locations are in each model's own frame, before the student's transform.
export function pinPoint(kind: string, pin: string): V3 {
  const order = catalog[kind].pins.indexOf(pin);
  switch (kind) {
    case "uno":
      return [order < 14 ? -0.99 : 1.02, 0.32, 1.01 - (order % 14) * 0.141];
    case "led":
      return [pin === "Anode" ? -0.068 : 0.068, 0.089, 0];
    case "bread": {
      // The artwork uses 30 positions per bank. Rail contacts skip every sixth one.
      const rail = /^(north|south)([+-]):(\d+)$/.exec(pin);
      let row: number, column: number, sign: number;
      if (rail || pin === "+" || pin === "-") {
        sign = rail?.[1] === "south" ? 1 : -1;
        row = (rail?.[2] ?? pin) === "+" ? 6 : 5;
        column = rail ? Number(rail[3]) - 1 : 0;
        column += Math.floor(column / 5);
      } else {
        const index = pin.toUpperCase().charCodeAt(0) - 65;
        sign = index < 5 ? -1 : 1;
        row = index < 5 ? 4 - index : index - 5;
        column = Number(pin.slice(1)) - 1;
      }
      const unit = 1.595 / 768;
      return [
        sign * (42 + row * 43 + (row > 4 ? 26 : 0)) * unit,
        0.34,
        (57 + column * 54) * unit - 3.51 / 2,
      ];
    }
    case "driver": {
      const left = ["VM", "VCC", "GND", "AO1", "AO2", "BO2", "BO1"].indexOf(pin);
      const right = ["PWMA", "AIN2", "AIN1", "STBY", "BIN1", "BIN2", "PWMB"].indexOf(pin);
      return [left >= 0 ? -0.355 : 0.355, 0.035, (Math.max(left, right) - 3.5) * 0.1016];
    }
    case "battery":
      return [order ? -0.348 : 0.348, 0, order ? -1.07 : 1.19];
    case "capacitor":
      return [order ? 0.07 : -0.07, -0.18, 0];
    case "ic":
      return [order < 4 ? -0.304 : 0.304, 0.08, (order < 4 ? 1.5 - order : order - 5.5) * 0.328];
    case "switch":
      return [order ? 0.5 : -0.5, 0, 0.328];
    case "wire":
      return [order ? 1.62 : 0, 0, 0];
    case "servo":
      return [1.93, 0, 0.875 + [1, 0, 2][order] * 0.114];
    case "motor":
      return [-1.68, 0, order ? -0.21 : 0.21];
    case "camera":
      return [(order - 1.5) * 0.12, 0.15, -0.05];
    case "lidar":
      return [(order - 1.5) * 0.12, 0.09, 0.72];
    case "sonar":
      return [(order - 1.5) * 0.148, -0.436, -0.08];
    case "resistor":
      return [order ? 1 : -1, 0, 0];
    case "esp":
    case "pico":
      return [0.513, 0.084, 0.985 - 0.116 * order];
    default:
      return [order * 0.095, 0.26, 0];
  }
}
// Use the sculpted cable harness only while its actual wiring and mounts match.
export function stockHarness(doc: Project) {
  return (
    doc.items.some((i) => i.id === "wire") &&
    initialLinks.every((link) =>
      doc.links.some((l) => l.from === link.from && l.to === link.to && l.color === link.color),
    ) &&
    initialItems
      .filter((it) => it.id !== "wire" && catalog[it.kind].pins.length)
      .every((it) => {
        const current = doc.items.find((i) => i.id === it.id);
        return (
          current &&
          current.scale === 1 &&
          current.pos.every((v, k) => it.pos[k] === v) &&
          current.rot.every((r) => r === 0)
        );
      })
  );
}
export function connections(doc: Project) {
  const group = new T.Group();
  const stock = stockHarness(doc);
  function point(endpoint: string) {
    const [id, pin] = endpoint.split("."),
      item = doc.items.find((i) => i.id === id);
    if (!item) return;
    const local = item.modelId && modelPin(item.modelId, pin);
    const v = local
      ? new T.Vector3(...local).multiplyScalar(item.scale / 25)
      : new T.Vector3(...pinPoint(item.kind, pin)).multiplyScalar(item.scale);
    v.applyEuler(new T.Euler(...(item.rot.map(T.MathUtils.degToRad) as V3)));
    return v.addScaledVector(new T.Vector3(...item.pos), 1 / 25);
  }
  doc.links
    .filter((l) => !stock || !initialLinks.some((i) => l.from === i.from && l.to === i.to))
    .forEach((l, i) => {
      const a = point(l.from),
        b = point(l.to);
      // A plug already seated at its socket needs no additional cable.
      if (!a || !b || a.distanceToSquared(b) < 1e-10) return;
      const mid = a.clone().lerp(b, 0.5);
      mid.y = Math.max(a.y, b.y) + 0.64 + (i % 4) * 0.17;
      const lift = new T.Vector3(0, 0.44, 0);
      tube(
        group,
        new T.Color(l.color).getHex(),
        [a, a.clone().add(lift), mid, b.clone().add(lift), b].map((v) => v.toArray()),
        0.032,
      );
    });
  return group;
}
