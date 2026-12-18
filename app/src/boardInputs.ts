import { catalog, type Project, type Item } from "./lab";
import { nets } from "./circuits";
import type { SignalFrame } from "./live";

// The pulse reader receives a time-of-flight measurement only when the sensor
// has a supply, shares a return and both signal wires reach the selected board.
export function boardInputs(doc: Project, board: Item, current: SignalFrame, range: number) {
  const inputs: Record<string, number> = { RANGE_M: range };
  const pins = catalog[board.kind].pins;
  for (const pin of pins) inputs[pin] = current.voltage[board.id + "." + pin] ?? 0;
  if (!range || range > 4 || !doc.items.some((i) => i.kind === "sonar")) return inputs;
  const map = nets(doc, true);
  const gpio = pins.filter((p) => /^(D|A|GP|GPIO)\d+$/.test(p));
  for (const i of doc.items) {
    if (
      i.kind !== "sonar" ||
      map.get(i.id + ".GND") !== map.get(board.id + ".GND") ||
      !(current.voltage[i.id + ".VCC"] - current.voltage[i.id + ".GND"] > 4)
    )
      continue;
    if (!gpio.some((pin) => map.get(board.id + "." + pin) === map.get(i.id + ".TRIG"))) continue;
    for (const pin of gpio)
      if (map.get(board.id + "." + pin) === map.get(i.id + ".ECHO")) inputs["ECHO_" + pin] = range;
  }
  return inputs;
}
