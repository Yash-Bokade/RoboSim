import assert from "node:assert/strict";
import test from "node:test";
import { solve, nets, isBreadPin, breadStrip } from "../src/circuits";
import { breadRowPins, breadRows } from "../src/circuits/nets";
import { append, emptyTrace, serialValue } from "../src/circuits/traces";
import { pinPoint } from "../src/connections";
import { project, type Item, type Project } from "../src/lab";

function circuit(parts: Record<string, Partial<Item>>, links: string[]): Project {
  return {
    ...project("test", "empty"),
    items: Object.entries(parts).map(([id, p]) => ({
      id,
      name: id,
      kind: id,
      pos: [0, 0, 0],
      rot: [0, 0, 0],
      scale: 1,
      ...p,
    })),
    links: links.map((pair) => {
      const [from, to] = pair.split(" ");
      return { from, to, color: "#ffffff" };
    }),
  };
}

function near(actual: number, expected: number, error = 1e-6) {
  assert.ok(Math.abs(actual - expected) <= error, actual + " expected ≈ " + expected);
}

test("current-limited LED, reversed diode and disconnected return", () => {
  const doc = circuit({ uno: {}, led: {}, resistor: { sku: "R-330-0.25-5" } }, [
    "uno.D13 resistor.1",
    "resistor.2 led.Anode",
    "led.Cathode uno.GND",
  ]);
  const on = solve(doc, { "uno.D13": 5 });
  const current = (5 - 2) / (25 + 330 + 10);
  near(on.current!.led, current);
  near(on.current!["uno.D13"], current);
  near(on.current!.resistor, current);
  near(on.leds.led, current / 0.02);
  near(on.voltage["led.Anode"], 2 + current * 10);
  assert.deepEqual(on.issues, []);
  near(solve(doc, { "uno.D13": 0 }).leds.led, 0);
  doc.links[1].to = "led.Cathode";
  doc.links[2].from = "led.Anode";
  near(solve(doc, { "uno.D13": 5 }).leds.led, 0);
  doc.links[1].to = "led.Anode";
  doc.links.pop();
  near(solve(doc, { "uno.D13": 5 }).leds.led, 0);
});

test("unprotected LED and overloaded resistor have distinct diagnostics", () => {
  const doc = circuit({ uno: {}, led: {}, resistor: { resistance: 20 } }, [
    "uno.5V led.Anode",
    "led.Cathode uno.GND",
    "uno.5V resistor.1",
    "resistor.2 uno.GND",
  ]);
  const frame = solve(doc);
  assert.ok(frame.issues.some((m) => m.includes("led") && m.includes("20 mA")));
  assert.ok(frame.issues.some((m) => m.includes("resistor") && m.includes("0.25 W")));
  assert.ok(!frame.issues.some((m) => m.startsWith("Short")));
});

test("400 unique registered holes and 64 strips in two banks and four independent rails", () => {
  const pins = breadRows.flatMap(breadRowPins);
  assert.equal(new Set(pins).size, 400);
  assert.equal(new Set(pins.map((p) => String(pinPoint("bread", p)))).size, 400);
  assert.equal(new Set(pins.map(breadStrip)).size, 64);
  for (const p of pins) assert.ok(isBreadPin(p));
  for (const p of ["north+:26", "north-", "A00", "AA1", "J31", "K2"]) assert.ok(!isBreadPin(p));
  assert.equal(breadStrip("+"), breadStrip("north+:19"));
  assert.equal(breadStrip("-"), breadStrip("north-:3"));
  assert.notEqual(breadStrip("E20"), breadStrip("F20"));
  assert.equal(breadStrip("j13"), breadStrip("F13"));
});

test("short through a switch, jumper and breadboard is located, copper ignores switch state", () => {
  const doc = circuit({ uno: {}, wire: {}, bread: {}, switch: {} }, [
    "uno.5V wire.B",
    "wire.A bread.E20",
    "bread.A20 switch.A",
    "switch.B bread.north-:25",
    "bread.- uno.GND",
  ]);
  assert.deepEqual(solve(doc).issues, []);
  doc.links.push({ from: "uno.GND", to: "bread.F8", color: "#333333" });
  const copper = nets(doc);
  doc.items[3].closed = true;
  assert.deepEqual(nets(doc), copper);
  const frame = solve(doc);
  assert.ok(frame.issues.some((m) => m.startsWith("Short")));
  assert.deepEqual(new Set(frame.faultLinks), new Set([0, 1, 2, 3, 4]));
  assert.ok(frame.faults?.includes("wire.A") && frame.faults?.includes("bread.north-:25"));
  doc.links[2].from = "bread.F20";
  assert.deepEqual(solve(doc).issues, []);
});

test("separate voltage references and a series battery stack", () => {
  const doc = circuit(
    { battery: { supply: 5 }, second: { kind: "battery", supply: 2 }, motor: {} },
    [],
  );
  const separate = solve(doc);
  near(separate.voltage["battery.+"], 5);
  near(separate.voltage["second.+"], 2);
  assert.ok(separate.floating?.includes("motor.M+"));
  assert.notEqual(separate.reference!["battery.+"], separate.reference!["second.+"]);
  doc.links.push({ from: "battery.+", to: "second.-", color: "#ff0000" });
  near(solve(doc).voltage["second.+"], 7);
});

test("GPIO voltage limits, pull-downs, high-impedance input and output conflict", () => {
  const doc = circuit({ esp: {}, resistor: { resistance: 10000 } }, [
    "esp.GPIO2 esp.GPIO4",
    "esp.GPIO2 resistor.1",
    "resistor.2 esp.GND",
  ]);
  const ok = solve(doc, { "esp.GPIO2": 5 });
  near(ok.voltage["esp.GPIO4"], (3.3 * 10000) / 10025);
  assert.deepEqual(ok.issues, []);
  assert.ok(
    solve(doc, { "esp.GPIO2": 3.3, "esp.GPIO4": 0 }).issues.some((m) => m.startsWith("Short")),
  );
});

test("unbalanced resistor bridge obeys KCL, independent of link direction and order", () => {
  const doc = circuit(
    {
      uno: {},
      a: { kind: "resistor", resistance: 1000 },
      b: { kind: "resistor", resistance: 3000 },
      c: { kind: "resistor", resistance: 2000 },
      d: { kind: "resistor", resistance: 1000 },
      e: { kind: "resistor", resistance: 200 },
    },
    [
      "uno.5V a.1",
      "uno.5V c.1",
      "a.2 b.1",
      "c.2 d.1",
      "a.2 e.1",
      "c.2 e.2",
      "b.2 uno.GND",
      "d.2 uno.GND",
    ],
  );
  const { voltage, current: i } = solve(doc);
  near(i!.a, i!.b + i!.e);
  near(i!.c + i!.e, i!.d);
  near(i!.a + i!.c, i!["uno.5V"]);
  doc.links = doc.links.reverse().map(({ from, to, color }) => ({ from: to, to: from, color }));
  const reversed = solve(doc);
  for (const key of Object.keys(voltage)) near(reversed.voltage[key], voltage[key]);
});

test("RC startup, charge and discharge use simulation time in seconds", () => {
  const doc = circuit(
    { uno: {}, resistor: { resistance: 1000 }, capacitor: { capacitance: 1000 } },
    ["uno.D5 resistor.1", "resistor.2 capacitor.+", "capacitor.- uno.GND"],
  );
  const high = { "uno.D5": 5 };
  let frame = solve(doc, high);
  near(frame.voltage["capacitor.+"], 5);
  for (let i = 0; i < 100; i++) frame = solve(doc, high, frame, 0.01);
  near(frame.voltage["capacitor.+"], 5 * (1 - Math.exp(-1 / 1.025)), 0.011);
  const max = frame.voltage["capacitor.+"];
  for (let i = 0; i < 100; i++) frame = solve(doc, { "uno.D5": 0 }, frame, 0.01);
  near(frame.voltage["capacitor.+"], max * Math.exp(-1 / 1.025), 0.01);
});

test("NE555 triggers below 1/3 Vcc, latches, resets above 2/3 and drives discharge", () => {
  const doc = circuit({ uno: {}, ic: {}, resistor: { resistance: 1000 } }, [
    "uno.5V ic.VCC",
    "uno.GND ic.GND",
    "uno.D5 ic.TRIG",
    "ic.TRIG ic.THR",
    "ic.DIS resistor.1",
    "resistor.2 uno.5V",
  ]);
  const start = solve(doc, { "uno.D5": 1 });
  assert.ok(start.voltage["ic.OUT"] > 3.5);
  const latch = solve(doc, { "uno.D5": 2.5 }, start);
  assert.ok(latch.voltage["ic.OUT"] > 3.5);
  const reset = solve(doc, { "uno.D5": 4 }, latch);
  near(reset.voltage["ic.OUT"], 0);
  assert.ok(reset.voltage["ic.DIS"] < 0.08);
});

test("PWM dual H-bridge sends power from VM, reverses and responds to back EMF", () => {
  const doc = circuit(
    { uno: {}, driver: {}, battery: { supply: 6 }, motor: {}, m2: { kind: "motor" } },
    [
      "uno.GND driver.GND",
      "driver.GND battery.-",
      "uno.5V driver.VCC",
      "battery.+ driver.VM",
      "uno.D13 driver.STBY",
      "uno.D5 driver.PWMA",
      "uno.D8 driver.AIN1",
      "uno.D9 driver.AIN2",
      "driver.AO1 motor.M+",
      "driver.AO2 motor.M-",
      "driver.BO1 m2.M+",
      "driver.BO2 m2.M-",
      "uno.5V driver.PWMB",
      "uno.5V driver.BIN2",
    ],
  );
  const pins = { "uno.D13": 5, "uno.D5": 5, "uno.D8": 5, "uno.D9": 0 };
  const forward = solve(doc, pins);
  assert.ok(forward.motors.motor > 5 && forward.motors.m2 < -5);
  assert.deepEqual(forward.issues, []);
  near(forward.current!.battery, forward.current!.motor - forward.current!.m2, 0.001);
  assert.ok(
    solve(doc, pins, forward, 0.01, { motor: 4 }).current!.motor < forward.current!.motor / 2,
  );
  near(solve(doc, { ...pins, "uno.D13": 0 }).motors.motor, 0);
  near(solve(doc, { ...pins, "uno.D5": 2.5 }).motors.motor, forward.motors.motor / 2, 0.12);
  near(solve(doc, { ...pins, "uno.D8": 0, "uno.D9": 5 }).motors.motor, -forward.motors.motor);
});

test("servo and sonar depend on power, a shared return and a signal", () => {
  const doc = circuit({ uno: {}, servo: {}, sonar: {} }, [
    "uno.D9 servo.PWM",
    "uno.GND servo.GND",
    "servo.5V uno.5V",
    "sonar.VCC uno.5V",
    "sonar.GND uno.GND",
    "sonar.ECHO uno.D8",
  ]);
  const pins = { "uno.D9": 3, "sonar.ECHO": 5 };
  const powered = solve(doc, pins);
  near(powered.motors.servo, 3);
  near(powered.voltage["uno.D8"], 5, 0.01);
  doc.links.splice(2, 2);
  const unpowered = solve(doc, pins);
  near(unpowered.motors.servo, 0);
  near(unpowered.voltage["uno.D8"], 0);
});

test("serial parsing and bounded oscilloscope history use real values", () => {
  assert.equal(serialValue("D13 high"), undefined);
  assert.equal(serialValue("distance: -3.14e-1 cm"), -0.314);
  assert.equal(serialValue("37"), 37);
  let trace = emptyTrace("D5");
  for (let i = 0; i < 350; i++) trace = append(trace, "D5", i % 5, i);
  assert.equal(trace.values.length, 300);
  assert.equal(trace.times[0], 50);
  trace = append(trace, "D5", 1, 0);
  assert.deepEqual(trace.values, [1]);
  assert.deepEqual(append(trace, "D6", 2, 1).values, [2]);
});
