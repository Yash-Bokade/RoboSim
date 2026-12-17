import * as T from "three";
import { catalog, initialLinks, initialItems, type Project } from "./lab";
import { tube, type V3 } from "./models";

// Pin locations are in each model's own frame, before the student's transform.
function pinPoint(kind: string, pin: string): V3 {
  const order = catalog[kind].pins.indexOf(pin);
  switch (kind) {
    case "uno":
      return [order < 14 ? -0.99 : 1.02, 0.32, 1.01 - (order % 14) * 0.141];
    case "led":
      return [pin === "Anode" ? -0.068 : 0.068, 0.089, 0];
    case "bread":
      return [
        order < 2 ? -0.71 + 0.14 * order : order < 6 ? -0.122 : 0.122,
        0.34,
        0.9 - ((order - 2) % 4) * 0.114,
      ];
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
    const v = new T.Vector3(...pinPoint(item.kind, pin)).multiplyScalar(item.scale);
    v.applyEuler(new T.Euler(...(item.rot.map(T.MathUtils.degToRad) as V3)));
    return v.addScaledVector(new T.Vector3(...item.pos), 1 / 25);
  }
  doc.links
    .filter((l) => !stock || !initialLinks.some((i) => l.from === i.from && l.to === i.to))
    .forEach((l, i) => {
      const a = point(l.from),
        b = point(l.to);
      if (!a || !b) return;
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
