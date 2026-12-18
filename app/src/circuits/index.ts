import { catalog, type Item, type Project } from "../lab";
import { emptyFrame, type SignalFrame } from "../live";
import { nets, shortPath } from "./nets";
import { potentials, type Branch } from "./nodal";
export { nets, isBreadPin, breadStrip } from "./nets";

declare module "../live" {
  interface SignalFrame {
    /** A, positive into the first terminal, except supplies (positive out). */
    current?: Record<string, number>;
    faults?: string[];
    faultLinks?: number[];
    /** Pin of reference ground for each independent island. */
    reference?: Record<string, string>;
    floating?: string[];
    timers?: Record<string, boolean>;
    transient?: boolean;
  }
}

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
const bounded = (n: number | undefined, fallback: number, lo: number, hi: number) =>
  Number.isFinite(n) ? clamp(n!, lo, hi) : fallback;
export function resistance(item: Item) {
  const sku = Number(/^R-([.\d]+)-/.exec(item.sku ?? "")?.[1]);
  return bounded(item.resistance, bounded(sku, 220, 0.01, 1e9), 0.01, 1e9);
}
const board = (kind: string) => ["uno", "esp", "pico"].includes(kind);
const devicePower: Record<string, string> = {
  sonar: "VCC",
  lidar: "5V",
  camera: "3V3",
  servo: "5V",
  driver: "VCC",
  ic: "VCC",
};
const signalOut: Record<string, string[]> = { sonar: ["ECHO"], lidar: ["TX"], camera: ["SDA"] };
const LED_DROP = 2;
const LED_SLOPE = 10;

/**
 * Supply pins use a small output resistance, GPIOs use 25 Ω. PWM inputs are
 * cycle-average voltages. Omit dt for the DC operating point, or pass a positive
 * timestep (seconds) and the last frame for backward Euler RC and timer state.
 */
export function solve(
  doc: Project,
  pins: Record<string, number> = {},
  previous?: SignalFrame,
  dt = 0,
  backEmf: Record<string, number> = {},
): SignalFrame {
  const frame = emptyFrame();
  frame.pins = { ...pins };
  const current: Record<string, number> = (frame.current = {});
  const timers: Record<string, boolean> = (frame.timers = {});
  const net = nets(doc, true);
  const root = (key: string) => net.get(key) ?? key;
  const base: Branch[] = [];
  const grounds: string[] = [];
  const outputs = new Map<string, Branch & { ground: string }>();
  const loads = new Map<string, Branch>();
  const diodes = new Map<string, Branch>();
  const issues = new Set<string>();
  const faults = new Set<string>();
  const branch = (a: string, b: string, emf: number, ohms: number): Branch => ({
    a: root(a),
    b: root(b),
    emf,
    ohms,
  });
  function source(key: string, ground: string, volts: number, ohms: number) {
    const item = branch(key, ground, volts, ohms);
    outputs.set(key, { ...item, ground });
    base.push(item);
  }
  const tick = Number.isFinite(dt) && dt > 0;
  frame.transient = tick;
  const controls: Item[] = [];

  for (const item of doc.items) {
    const { id, kind } = item;
    const p = id + ".";
    if (board(kind)) {
      grounds.unshift(root(p + "GND"));
      const limit = kind === "uno" ? 5 : 3.3;
      for (const pin of catalog[kind].pins) {
        if (pin === "5V" || pin === "3V3") source(p + pin, p + "GND", pin === "5V" ? 5 : 3.3, 0.05);
        else if (/^(D|GP|GPIO|A)\d+$/.test(pin) && Number.isFinite(pins[p + pin]))
          source(p + pin, p + "GND", clamp(pins[p + pin], 0, limit), 25);
      }
    } else if (kind === "battery") {
      grounds.push(root(p + "-"));
      source(p + "+", p + "-", bounded(item.supply, 7.4, 0, 48), 0.08);
    } else if (kind === "resistor") {
      loads.set(id, branch(p + "1", p + "2", 0, resistance(item)));
    } else if (kind === "led") {
      diodes.set(
        id,
        branch(
          p + "Anode",
          p + "Cathode",
          LED_DROP,
          LED_SLOPE + bounded(item.seriesResistance, 0, 0, 1e9),
        ),
      );
    } else if (kind === "motor") {
      loads.set(id, branch(p + "M+", p + "M-", bounded(backEmf[id], 0, -48, 48), 6));
    } else if (kind === "capacitor" && tick) {
      // A fresh run starts with uncharged capacitors, even after a DC preview.
      const last = previous?.transient
        ? (previous.voltage[p + "+"] ?? 0) - (previous.voltage[p + "-"] ?? 0)
        : 0;
      const c = bounded(item.capacitance, 330, 0.001, 1e6) * 1e-6;
      loads.set(
        id,
        branch(p + "+", p + "-", bounded(last, 0, -1e4, 1e4), clamp(dt / c, 1e-6, 1e12)),
      );
    } else if (devicePower[kind]) {
      // A quiescent load makes an absent return wire measurable.
      const supply = p + devicePower[kind];
      const load = branch(supply, p + "GND", 0, kind === "servo" ? 250 : 1000);
      loads.set(id, load);
      if (kind === "driver") {
        base.push(branch(p + "VM", p + "GND", 0, 1e5));
        for (const pin of ["STBY", "AIN1", "AIN2", "BIN1", "BIN2", "PWMA", "PWMB"])
          base.push(branch(p + pin, p + "GND", 0, 1e5)); // input pull-downs
      } else if (kind === "ic") {
        base.push(branch(p + "VCC", p + "CTRL", 0, 5000), branch(p + "CTRL", p + "GND", 0, 10000));
        base.push(branch(p + "VCC", p + "RST", 0, 1e5));
      }
      if (
        kind === "driver" ||
        kind === "ic" ||
        signalOut[kind]?.some((pin) => Number.isFinite(pins[p + pin]))
      )
        controls.push(item);
    }
  }
  base.push(...loads.values());
  const off = new Map(Array.from(diodes, ([id, b]) => [id, { ...b, emf: 0, ohms: 1e9 }]));
  const on = new Set<string>();
  function calculate() {
    const branches = [...base];
    for (const [id, b] of diodes) branches.push(on.has(id) ? b : off.get(id)!);
    return potentials(branches, grounds);
  }
  let result: ReturnType<typeof potentials>;
  function operatingPoint() {
    // Re-linearize the piecewise LED I-V curve until conduction is consistent.
    for (let pass = 0; pass <= diodes.size + 3; pass++) {
      result = calculate();
      let changed = false;
      for (const [id, b] of diodes) {
        const active = result.voltage(b.a) - result.voltage(b.b) > b.emf + 1e-9;
        if (active !== on.has(id)) {
          if (active) on.add(id);
          else on.delete(id);
          changed = true;
        }
      }
      if (!changed) return;
    }
    issues.add("LED operating point did not converge. Check the wiring.");
  }
  function relative(key: string, ref: string) {
    const a = root(key),
      b = root(ref);
    return result.connected(a, b) ? result.voltage(a) - result.voltage(b) : 0;
  }
  try {
    operatingPoint();
    for (const { id, kind } of controls) {
      const p = id + ".",
        gnd = p + "GND";
      const read = (pin: string) => relative(p + pin, gnd);
      const logic = read(devicePower[kind]);
      if (kind === "driver") {
        const vm = read("VM");
        if (vm < 2.5 || logic < 2.5 || read("STBY") < logic * 0.5) continue;
        for (const side of ["A", "B"]) {
          const a = read(side + "IN1") > logic * 0.5,
            b = read(side + "IN2") > logic * 0.5;
          const duty = clamp(read("PWM" + side) / logic, 0, 1);
          if (!a && !b && duty > 0.99) continue; // coast
          // Cycle-averaged H-bridge; high leg draws current from VM.
          for (const output of [1, 2]) {
            const high = a !== b && (output === 1 ? a : b) && duty > 0;
            source(
              p + side + "O" + output,
              high ? p + "VM" : gnd,
              high ? vm * (duty - 1) : 0,
              0.35,
            );
          }
        }
      } else if (kind === "ic") {
        if (logic < 4.5) continue;
        const ctrl = read("CTRL");
        const high =
          read("RST") > 0.7 &&
          (read("TRIG") < ctrl / 2 || (read("THR") < ctrl && previous?.timers?.[id] === true));
        timers[id] = high;
        source(p + "OUT", gnd, high ? Math.max(0, logic - 1.2) : 0, 15);
        if (!high) source(p + "DIS", gnd, 0, 10);
      } else if (logic >= 2.5) {
        for (const pin of signalOut[kind])
          if (Number.isFinite(pins[p + pin]))
            source(p + pin, gnd, clamp(pins[p + pin], 0, logic), 25);
      }
    }
    if (controls.length) operatingPoint();
  } catch {
    frame.issues.push("Circuit could not be solved. Check component values and return paths.");
    return frame;
  }

  const branches = new Map<string, { pin: string; volts: number; ground: string }>();
  const faultLinks = new Set<number>();
  for (const [key, b] of outputs) {
    const pair = b.a < b.b ? [b.a, b.b] : [b.b, b.a];
    const common = JSON.stringify(pair);
    const volts = b.a < b.b ? b.emf : -b.emf;
    const other = branches.get(common);
    const out = (b.emf - result!.voltage(b.a) + result!.voltage(b.b)) / b.ohms;
    current[key] = out;
    if (key.endsWith(".+")) current[key.slice(0, -2)] = out;
    if ((b.a === b.b && b.emf !== 0) || (other && Math.abs(other.volts - volts) > 0.05)) {
      issues.add("Short circuit at " + key + (other ? " and " + other.pin : " to return"));
      faults.add(b.a);
      const opposing =
        other && b.a !== b.b ? (root(other.pin) === b.a ? other.pin : other.ground) : b.ground;
      for (const index of shortPath(doc, key, opposing)) faultLinks.add(index);
    } else if (b.ohms === 25 && Math.abs(out) > 0.0201)
      issues.add(key + " exceeds 20 mA. Use a resistor or motor driver.");
    else if (Math.abs(out) > 2) issues.add(key + " supply current exceeds 2 A.");
    branches.set(common, { pin: key, volts, ground: b.ground });
  }
  frame.reference = {};
  frame.floating = [];
  for (const [key, node] of net) {
    frame.voltage[key] = result!.voltage(node);
    frame.reference[key] = result!.reference(node);
    if (result!.floating(node)) frame.floating.push(key);
  }
  frame.faultLinks = [...faultLinks];
  frame.faults = Array.from(net)
    .filter(([, node]) => faults.has(node))
    .map(([pin]) => pin);

  for (const { id, kind, name, sku } of doc.items) {
    const p = id + ".";
    const b = diodes.get(id) ?? loads.get(id);
    if (!b) continue;
    const volts = result!.voltage(b.a) - result!.voltage(b.b);
    const amps = (volts - b.emf) / b.ohms;
    current[id] = Math.abs(amps) < 1e-9 ? 0 : amps;
    const safe = !faults.has(b.a) && !faults.has(b.b);
    if (kind === "led") {
      current[id] = on.has(id) ? Math.max(0, amps) : 0;
      frame.leds[id] = safe ? clamp(current[id] / 0.02, 0, 1) : 0;
      if (current[id] > 0.0201) issues.add(name + " exceeds 20 mA. Increase series resistance.");
      if (volts < -5) issues.add(name + " exceeds 5 V reverse bias. Reverse the LED.");
    } else if (kind === "motor") {
      // An unloaded generator has terminal voltage but no current or electrical torque.
      const connected =
        doc.links.some((l) => l.from === p + "M+" || l.to === p + "M+") &&
        doc.links.some((l) => l.from === p + "M-" || l.to === p + "M-");
      frame.motors[id] = safe && connected ? volts : 0;
      if (Math.abs(volts) > 6.1) issues.add(name + " exceeds its 6 V rating.");
    } else if (kind === "servo") {
      frame.motors[id] = safe && volts >= 4 ? clamp(relative(p + "PWM", p + "GND"), 0, 5) : 0;
    } else if (kind === "resistor") {
      const rating = Number(sku?.split("-")[2]) || 0.25;
      if (volts * amps > rating) issues.add(name + " exceeds " + rating + " W.");
    } else if (kind === "capacitor" && volts < -0.5) {
      issues.add(name + " has reverse polarity.");
    }
  }
  frame.issues = [...issues];
  return frame;
}
