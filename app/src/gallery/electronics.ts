import { catalog, colors, project, partImage, type Item } from "../lab";
import { defaultDrive } from "../physics/shaft";
import type {} from "../circuits/nets";
import type { Example } from "./types";

// A column represents a physical group on the workbench. The same column order
// is used in Wire, with extra space for controllers and breadboard contacts.
type Component = Pick<Item, "id" | "kind" | "name"> &
  Partial<Pick<Item, "resistance" | "seriesResistance" | "supply" | "closed" | "capacitance">>;
type Board = "uno" | "pico" | "esp";
type Lesson = Pick<Example, "title" | "summary" | "goal" | "focus" | "mode"> & {
  id: string;
  columns: Component[][];
  nets: string[];
  language?: 0 | 1 | 2 | 3;
  source?: string;
};
const part = (kind: string, id = kind, name = catalog[kind].name): Component => ({ id, kind, name });
const cell = (supply = 5, id = "cell") => ({ ...part("battery", id, supply + " V supply"), supply });
const resistor = (id: string, resistance: number) => ({
  ...part(
    "resistor",
    id,
    id + " · " + (resistance >= 1000 ? resistance / 1000 + " kΩ" : resistance + " Ω"),
  ),
  resistance,
});
const cap = (id: string, capacitance: number) => ({
  ...part("capacitor", id, id + " · " + capacitance + " µF"),
  capacitance,
});
const button = (id: string, name: string, closed = false) => ({ ...part("switch", id, name), closed });
const lamp = (id = "led", name = "Red LED", seriesResistance = 0) => ({
  ...part("led", id, name),
  seriesResistance,
});
const timer = () => part("ic", "chip", "NE555");
const actuator = (name = "Pointer", id = "arm") => part("servo", id, name);
const chipPower = ["cell.+ chip.VCC chip.RST", "cell.- chip.GND"];
function lesson({
  id,
  title,
  summary,
  goal,
  focus,
  columns,
  nets,
  mode,
  source,
  language,
}: Lesson): Example {
  const exampleId = "el-" + id;
  const category = source ? "Programming" : "Circuits";
  const items = columns.flat();
  const cover =
    ["driver", "ic", "bread", "servo"].map((kind) => items.find((i) => i.kind === kind)).find(Boolean) ??
    items.find((i) => i.id === focus) ??
    items[0];
  return {
    id: exampleId,
    title,
    summary,
    goal,
    category,
    mode,
    focus,
    image: partImage(cover.kind),
    create: () => {
      const doc = project(title, "empty", category);
      doc.exampleId = exampleId;
      doc.programs = ["", "", "", ""];
      doc.language = language ?? 2;
      doc.programs[doc.language] =
        source ??
        "// Passive experiment. No controller is required.\nconsole.log(" + JSON.stringify(goal) + ");";
      columns.forEach((column, x) => {
        const heights = column.map(
          (i) =>
            (
              ({ uno: 460, bread: 330, driver: 230, esp: 205, pico: 190, ic: 165 }) as Record<
                string,
                number
              >
            )[i.kind] ?? 120,
        );
        let y = -heights.reduce((sum, h) => sum + h + 34, 0) / 2;
        const depths = column.map((i) =>
          ["bread", "uno"].includes(i.kind)
            ? 106
            : ["pico", "esp", "battery"].includes(i.kind)
              ? 78
              : i.kind === "servo"
                ? 58
                : 40,
        );
        let z = -depths.reduce((sum, h) => sum + h, 0) / 2;
        column.forEach((spec, row) => {
          const item: Item = {
            ...spec,
            scale: 1,
            pos: [(x - (columns.length - 1) / 2) * 76, 18, z + depths[row] / 2],
            rot: [0, 0, 0],
            schematic: { x: x * 345, y },
          };
          if (item.kind === "servo" || item.kind === "motor")
            item.motor = { ...defaultDrive(item), source: "circuit" };
          doc.items.push(item);
          y += heights[row] + 34;
          z += depths[row];
        });
      });
      // Every token on a line is the same net. Keep junctions explicit so a
      // student can disconnect a single branch and measure the remaining path.
      nets.forEach((line, n) => {
        const [from, ...ends] = line.split(" ");
        const color = /\.(GND|-)$/.test(from)
          ? colors[2]
          : /\.(5V|3V3|\+)$/.test(from)
            ? colors[0]
            : [colors[3], colors[1], colors[4], colors[5]][n % 4];
        for (const to of ends) doc.links.push({ from, to, color });
      });
      return doc;
    },
  };
}

const circuits: Lesson[] = [
  {
    id: "ohm",
    title: "Ohm’s law ammeter",
    summary: "Measure a single resistor across a 5 V source.",
    goal: "In the Circuit inspector, verify 5 mA through R1. Double R1 to 2 kΩ and predict the new current.",
    mode: "Build",
    focus: "R1",
    columns: [[cell()], [resistor("R1", 1000)]],
    nets: ["cell.+ R1.1", "cell.- R1.2"],
  },
  {
    id: "split",
    title: "Two-resistor voltage divider",
    summary: "Turn a 6 V source into a 2 V reference.",
    goal: "Check the voltage across R2. Exchange the resistor values to raise the output to 4 V.",
    mode: "Build",
    focus: "R2",
    columns: [[cell(6)], [resistor("R1", 2000), resistor("R2", 1000)]],
    nets: ["cell.+ R1.1", "R1.2 R2.1", "cell.- R2.2"],
  },
  {
    id: "load",
    title: "Loading a reference",
    summary: "Add a switchable load to a symmetric voltage divider.",
    goal: "Measure 2.5 V on R2. Close Load and measure the drop to about 1.67 V.",
    mode: "Build",
    focus: "R2",
    columns: [
      [cell()],
      [resistor("R1", 1000), resistor("R2", 1000)],
      [button("load", "Load"), resistor("R3", 1000)],
    ],
    nets: ["cell.+ R1.1", "R1.2 R2.1 load.A", "load.B R3.1", "cell.- R2.2 R3.2"],
  },
  {
    id: "branches",
    title: "Kirchhoff’s junction rule",
    summary: "Trace current in two parallel branches of different resistance.",
    goal: "Measure 15 mA at the supply and verify it equals the 10 mA and 5 mA branch currents.",
    mode: "Wire",
    focus: "cell",
    columns: [[cell()], [resistor("R1", 500), resistor("R2", 1000)]],
    nets: ["cell.+ R1.1 R2.1", "cell.- R1.2 R2.2"],
  },
  {
    id: "bridge",
    title: "Null a Wheatstone bridge",
    summary: "Compare two dividers using a resistor across their midpoints.",
    goal: "R5 reads 0 mA at balance. Change R4 to 3 kΩ to make a current flow across the bridge.",
    mode: "Build",
    focus: "R5",
    columns: [
      [cell()],
      [resistor("R1", 1000), resistor("R2", 1000)],
      [resistor("R5", 470)],
      [resistor("R3", 2000), resistor("R4", 2000)],
    ],
    nets: ["cell.+ R1.1 R3.1", "R1.2 R2.1 R5.1", "R3.2 R4.1 R5.2", "cell.- R2.2 R4.2"],
  },
  {
    id: "stack",
    title: "Stacking battery cells",
    summary: "Combine a 1.5 V cell and a 3 V cell in series.",
    goal: "Check the 4.5 V drop across R1 and the common 4.5 mA current in both sources.",
    mode: "Wire",
    focus: "R1",
    columns: [[cell(1.5, "low"), cell(3, "high")], [resistor("R1", 1000)]],
    nets: ["low.+ high.-", "high.+ R1.1", "low.- R1.2"],
  },
  {
    id: "shunt",
    title: "Current sense resistor",
    summary: "Read load current with a 10 Ω resistor in the return path.",
    goal: "Find about 100 mV across R2. Divide that reading by 10 Ω and compare with the supply current.",
    mode: "Build",
    focus: "R2",
    columns: [[cell()], [resistor("R1", 490), resistor("R2", 10)]],
    nets: ["cell.+ R1.1", "R1.2 R2.1", "cell.- R2.2"],
  },
  {
    id: "series-light",
    title: "Two LEDs on one current path",
    summary: "Share a ballast resistor between two series LEDs.",
    goal: "Read about 8.3 mA through both LEDs. Lower the source from 6 V to 3 V to extinguish the string.",
    mode: "Build",
    focus: "led",
    columns: [[cell(6)], [resistor("R1", 220)], [lamp(), lamp("led2", "Amber LED")]],
    nets: ["cell.+ R1.1", "R1.2 led.Anode", "led.Cathode led2.Anode", "cell.- led2.Cathode"],
  },
  {
    id: "side-by-side",
    title: "Balancing a light panel",
    summary: "Each parallel LED has its own current limiter.",
    goal: "Compare red and green brightness. Set both resistors to 330 Ω and verify the currents match.",
    mode: "Build",
    focus: "R2",
    columns: [
      [cell()],
      [resistor("R1", 330), resistor("R2", 1000)],
      [lamp(), lamp("led3", "Green LED")],
    ],
    nets: ["cell.+ R1.1 R2.1", "R1.2 led.Anode", "R2.2 led3.Anode", "cell.- led.Cathode led3.Cathode"],
  },
  {
    id: "bypass",
    title: "Two-level inspection lamp",
    summary: "Bypass a dimming resistor while retaining fixed current protection.",
    goal: "Close Boost to raise the lamp from about 3 mA to 8.8 mA. R1 always limits current.",
    mode: "Build",
    focus: "key",
    columns: [[cell()], [resistor("R1", 330), resistor("R2", 680)], [button("key", "Boost"), lamp()]],
    nets: ["cell.+ R1.1", "R1.2 R2.1 key.A", "R2.2 key.B led.Anode", "cell.- led.Cathode"],
  },
  {
    id: "interlock",
    title: "Two-key safety interlock",
    summary: "Use series switches to require both conditions before enabling a lamp.",
    goal: "Close Guard to light the green indicator. Opening either contact breaks the path.",
    mode: "Build",
    focus: "guard",
    columns: [
      [cell()],
      [button("permit", "Permit", true), button("guard", "Guard")],
      [lamp("led3", "Enabled", 330)],
    ],
    nets: ["cell.+ permit.A", "permit.B guard.A", "guard.B led3.Anode", "cell.- led3.Cathode"],
  },
  {
    id: "parallel-alarm",
    title: "Dual alarm stations",
    summary: "Either of two parallel switches can power the same alarm.",
    goal: "Close Station B and then A. Reopen B to verify the alarm stays on until both stations are open.",
    mode: "Build",
    focus: "stationB",
    columns: [
      [cell()],
      [button("stationA", "Station A"), button("stationB", "Station B")],
      [lamp("led", "Alarm", 330)],
    ],
    nets: ["cell.+ stationA.A stationB.A", "led.Anode stationA.B stationB.B", "cell.- led.Cathode"],
  },
  {
    id: "strips",
    title: "Across the breadboard gap",
    summary: "Bridge isolated strip banks with a jumper and power a lamp.",
    goal: "Trace C10 through the jumper to F10. Disconnect either jumper end and check the lamp current.",
    mode: "Wire",
    focus: "jumper",
    columns: [
      [cell(), part("wire", "jumper", "Gap jumper")],
      [part("bread", "board")],
      [lamp("led2", "Row 10", 330)],
    ],
    nets: [
      "cell.+ board.A10",
      "board.C10 jumper.A",
      "jumper.B board.F10",
      "board.J10 led2.Anode",
      "cell.- led2.Cathode",
    ],
  },
  {
    id: "rails",
    title: "Independent power rails",
    summary: "Switch a second breadboard supply rail without disturbing the first.",
    goal: "The red pilot stays on. Close Rail link in Build to feed the remote green lamp.",
    mode: "Wire",
    focus: "tie",
    columns: [
      [cell(), button("tie", "Rail link")],
      [part("bread", "board")],
      [lamp("led", "Pilot", 330), lamp("led3", "Remote", 330)],
    ],
    nets: [
      "cell.+ board.north+:1",
      "board.north+:5 tie.A",
      "tie.B board.south+:1",
      "board.north+:25 led.Anode",
      "board.south+:25 led3.Anode",
      "cell.- board.north-:1",
      "board.north-:14 led.Cathode",
      "board.north-:25 led3.Cathode",
    ],
  },
  {
    id: "time",
    title: "One time constant",
    summary: "Measure a 1 kΩ and 1,000 µF charging circuit.",
    goal: "Run from reset. At one second C1 reaches about 3.15 V, then approaches 5 V.",
    mode: "Build",
    focus: "C1",
    columns: [[cell()], [resistor("R1", 1000)], [cap("C1", 1000)]],
    nets: ["cell.+ R1.1", "R1.2 C1.+", "cell.- C1.-"],
  },
  {
    id: "reservoir",
    title: "Power-loss indicator",
    summary: "Keep an LED lit briefly with energy stored in a capacitor.",
    goal: "Run for three seconds, then open Feed. Watch the lamp fade as the 4,700 µF reservoir discharges.",
    mode: "Build",
    focus: "feed",
    columns: [
      [cell(), button("feed", "Feed", true)],
      [resistor("R1", 220), cap("C1", 4700)],
      [lamp("led", "Reserve", 680)],
    ],
    nets: ["cell.+ feed.A", "feed.B R1.1", "R1.2 C1.+ led.Anode", "cell.- C1.- led.Cathode"],
  },
  {
    id: "lag",
    title: "Two-stage RC ladder",
    summary: "Use a second low-pass stage to delay a rising voltage.",
    goal: "Run and compare C2 with C1 on the oscilloscope. C2 starts more slowly, but both approach 5 V.",
    mode: "Build",
    focus: "C2",
    columns: [[cell()], [resistor("R1", 1000), cap("C1", 470)], [resistor("R2", 1000), cap("C2", 470)]],
    nets: ["cell.+ R1.1", "R1.2 C1.+ R2.1", "R2.2 C2.+", "cell.- C1.- C2.-"],
  },
  {
    id: "threshold",
    title: "NE555 threshold detector",
    summary: "Feed the trigger and threshold pins from a switchable divider.",
    goal: "Closing Trip raises the input above two thirds of the supply and turns off the output LED. Reopen it to reset.",
    mode: "Build",
    focus: "trip",
    columns: [
      [cell(), button("trip", "Trip")],
      [resistor("R1", 1000), resistor("R2", 4700)],
      [timer(), lamp("led2", "Output", 330)],
    ],
    nets: [
      ...chipPower,
      "cell.+ trip.A",
      "trip.B R1.1",
      "R1.2 R2.1 chip.TRIG chip.THR",
      "cell.- R2.2 led2.Cathode",
      "chip.OUT led2.Anode",
    ],
  },
  {
    id: "clock",
    title: "Free-running 555 clock",
    summary: "Let a capacitor repeatedly charge and discharge through the timer.",
    goal: "Run and watch the amber clock pulse. Probe THR to see the ramp between about 1.67 V and 3.33 V.",
    mode: "Build",
    focus: "chip",
    columns: [
      [cell(), resistor("RA", 2200)],
      [timer()],
      [resistor("RB", 4700), cap("C1", 100), lamp("led2", "Clock", 330)],
    ],
    nets: [
      ...chipPower,
      "cell.+ RA.1",
      "RA.2 chip.DIS RB.1",
      "RB.2 chip.TRIG chip.THR C1.+",
      "cell.- C1.- led2.Cathode",
      "chip.OUT led2.Anode",
    ],
  },
  {
    id: "latch",
    title: "Set and reset memory",
    summary: "Hold one bit with a 555 latch and two push contacts.",
    goal: "Run, close Set and reopen it. The lamp stays lit until you close Reset.",
    mode: "Build",
    focus: "set",
    columns: [
      [cell(), resistor("R1", 10000), resistor("R2", 10000)],
      [button("set", "Set"), button("reset", "Reset")],
      [timer(), lamp("led3", "Memory", 330)],
    ],
    nets: [
      "cell.+ chip.VCC R1.1 R2.1",
      "cell.- chip.GND chip.THR set.B reset.B led3.Cathode",
      "R1.2 chip.TRIG set.A",
      "R2.2 chip.RST reset.A",
      "chip.OUT led3.Anode",
    ],
  },
  {
    id: "one-shot",
    title: "One-shot pulse timer",
    summary: "Discharge the timing capacitor after each triggered pulse.",
    goal: "Run with Trigger closed. Open it within a second and watch the lamp go dark after about 2.4 seconds. Pulse Trigger again.",
    mode: "Build",
    focus: "start",
    columns: [
      [cell(), resistor("RA", 10000), button("start", "Trigger", true)],
      [timer()],
      [resistor("RB", 10000), cap("C1", 220), lamp("led", "Pulse", 330)],
    ],
    nets: [
      ...chipPower,
      "cell.+ RA.1 RB.1",
      "RA.2 chip.TRIG start.A",
      "cell.- start.B C1.- led.Cathode",
      "RB.2 C1.+ chip.THR chip.DIS",
      "chip.OUT led.Anode",
    ],
  },
  {
    id: "pointer",
    title: "Analog servo pointer",
    summary: "Command a servo directly from a reference divider.",
    goal: "Run to move the pointer to about +45°. Swap the 1 kΩ and 3 kΩ resistors for a negative command.",
    mode: "Build",
    focus: "arm",
    columns: [[cell()], [resistor("R1", 1000), resistor("R2", 3000)], [actuator()]],
    nets: ["cell.+ arm.5V R1.1", "cell.- arm.GND R2.2", "R1.2 R2.1 arm.PWM"],
  },
  {
    id: "transfer",
    title: "Charge sharing",
    summary: "Transfer stored charge between two capacitors through a resistor.",
    goal: "Run until C1 reaches 5 V. Open Feed, then close Transfer. The equal capacitors settle near 2.5 V.",
    mode: "Build",
    focus: "feed",
    columns: [
      [cell(), button("feed", "Feed", true)],
      [resistor("R1", 470), cap("C1", 1000)],
      [button("transfer", "Transfer"), resistor("R2", 470), cap("C2", 1000)],
    ],
    nets: [
      "cell.+ feed.A",
      "feed.B R1.1",
      "R1.2 C1.+ transfer.A",
      "transfer.B R2.1",
      "R2.2 C2.+",
      "cell.- C1.- C2.-",
    ],
  },
];

const pin = (board: Board, n: number) => board + "." + { uno: "D", pico: "GP", esp: "GPIO" }[board] + n;
function signals(board: Board, outputs: number[], keys: [number, string][] = []) {
  const names = ["Red", "Amber", "Green"];
  const lights = outputs.map((p, i) =>
    lamp(
      i ? "led" + (i + 1) : "led",
      names[i] + " · " + pin(board, p).split(".")[1],
      board === "uno" ? 330 : 220,
    ),
  );
  const columns: Component[][] = [[part(board)], lights];
  const nets = lights.flatMap((light, i) => [
    pin(board, outputs[i]) + " " + light.id + ".Anode",
    board + ".GND " + light.id + ".Cathode",
  ]);
  const contacts: Component[] = [];
  for (const [n, name] of keys) {
    const key = "key" + n,
      r = "R" + n;
    contacts.push(button(key, name), resistor(r, 10000));
    nets.push(
      board + (board === "uno" ? ".5V " : ".3V3 ") + key + ".A",
      pin(board, n) + " " + key + ".B " + r + ".1",
      board + ".GND " + r + ".2",
    );
  }
  if (contacts.length) columns.unshift(contacts);
  return { columns, nets, focus: keys.length ? "key" + keys[0][0] : board };
}

const programs: Lesson[] = [
  {
    id: "signal",
    title: "Traffic light state machine",
    summary: "Schedule three phases of unequal duration on an Uno.",
    goal: "Run one cycle. Green lasts three seconds, amber one and red two. Change the order in the phase table.",
    mode: "Code",
    language: 2,
    ...signals("uno", [13, 12, 11]),
    source: `// [active pin, duration in milliseconds]
const phases = [[11, 3000], [12, 1000], [13, 2000]];
function show(index) {
  const [active, duration] = phases[index];
  for (const [pin] of phases) digitalWrite(pin, pin === active);
  console.log("Active pin", active);
  setTimeout(() => show((index + 1) % phases.length), duration);
}
show(0);`,
  },
  {
    id: "breath",
    title: "Breathing Pico status light",
    summary: "Turn a cosine wave into smooth PWM brightness.",
    goal: "Run and select GP0 on the oscilloscope. Compare the simulated mean voltage at the crest and trough of each two-second cycle.",
    mode: "Code",
    language: 1,
    ...signals("pico", [0]),
    source: `from machine import Pin, PWM
from math import cos, pi
import time

status = PWM(Pin(0))
while True:
    for step in range(50):
        wave = (1 - cos(2 * pi * step / 50)) / 2
        # Start near the LED's 2 V threshold.
        status.duty_u16(round(40000 + 25535 * wave))
        time.sleep_ms(40)`,
  },
  {
    id: "binary",
    title: "Three-bit binary counter",
    summary: "Display an unsigned number with three Arduino pins.",
    goal: "Match the serial count to the lamps. Red represents 4, amber 2 and green 1. Watch the rollover after 7.",
    mode: "Code",
    language: 0,
    ...signals("uno", [10, 9, 8]),
    source: `void setup() {
  Serial.begin(9600);
  for (int pin = 8; pin <= 10; pin++) pinMode(pin, OUTPUT);
}

void loop() {
  for (int n = 0; n < 8; n++) {
    for (int bit = 0; bit < 3; bit++) {
      digitalWrite(8 + bit, (n >> bit) & 1);
    }
    Serial.println(n);
    delay(500);
  }
}`,
  },
  {
    id: "gray",
    title: "Gray code encoder",
    summary: "Encode adjacent positions with one changing bit on an ESP32.",
    goal: "Inspect all eight transitions, including the wraparound. Only one lamp flips at each step.",
    mode: "Code",
    language: 1,
    ...signals("esp", [2, 4, 5]),
    source: `from machine import Pin
import time

leds = [Pin(pin, Pin.OUT) for pin in (2, 4, 5)]
while True:
    for position in range(8):
        gray = position ^ (position >> 1)
        for bit, led in enumerate(leds):
            led.value(gray & (1 << bit))
        print(position, format(gray, "03b"))
        time.sleep_ms(500)`,
  },
  {
    id: "sos",
    title: "Morse rescue beacon",
    summary: "Use C++ functions to encode short and long flashes.",
    goal: "On D13, look for three dots, three dashes and three dots. Each dash lasts three times as long as a dot.",
    mode: "Code",
    language: 3,
    ...signals("uno", [13]),
    source: `#include <Arduino.h>
const int unit = 200;

void letter(int length) {
  for (int i = 0; i < 3; i++) {
    digitalWrite(13, HIGH);
    delay(length * unit);
    digitalWrite(13, LOW);
    delay(unit);
  }
  delay(2 * unit);
}

int main() {
  pinMode(13, OUTPUT);
  while (true) {
    letter(1);
    letter(3);
    letter(1);
    delay(4 * unit);
  }
}`,
  },
  {
    id: "beats",
    title: "Rhythm coincidence detector",
    summary: "Run two independent clocks and illuminate a third LED when both are high.",
    goal: "Compare GP0 and GP1. Green shows the logical AND of the two waves, which repeat together every 2.4 seconds.",
    mode: "Code",
    language: 2,
    ...signals("pico", [0, 1, 2]),
    source: `function toggle(pin) {
  digitalWrite(pin, !digitalRead(pin));
  digitalWrite(2, digitalRead(0) && digitalRead(1));
}
setInterval(() => toggle(0), 300);
setInterval(() => toggle(1), 400);`,
  },
  {
    id: "launch",
    title: "Launch countdown",
    summary: "Schedule a one-time sequence and stop the interval at zero.",
    goal: "Watch the three lamps extinguish one by one. When the serial monitor says Launch, all three flash together once.",
    mode: "Code",
    language: 2,
    ...signals("esp", [2, 4, 5]),
    source: `const lamps = [2, 4, 5];
function all(level) {
  for (const pin of lamps) digitalWrite(pin, level);
}
all(HIGH);
let remaining = lamps.length;
const timer = setInterval(() => {
  digitalWrite(lamps[--remaining], LOW);
  console.log(remaining);
  if (remaining === 0) {
    clearInterval(timer);
    setTimeout(() => {
      console.log("Launch");
      all(HIGH);
    }, 500);
    setTimeout(() => all(LOW), 1000);
  }
}, 1000);`,
  },
  {
    id: "shift",
    title: "Feedback shift register",
    summary: "Generate a repeatable pseudorandom sequence with three bits of memory.",
    goal: "Look for the seven distinct nonzero codes. Set the initial register to zero and explain why it gets stuck.",
    mode: "Code",
    language: 1,
    ...signals("pico", [2, 3, 4]),
    source: `from machine import Pin
import time

lamps = [Pin(i, Pin.OUT) for i in (2, 3, 4)]
state = 1
while True:
    for bit, lamp in enumerate(lamps):
        lamp.value((state >> bit) & 1)
    print(state)
    feedback = (state ^ (state >> 1)) & 1
    state = (state >> 1) | (feedback << 2)
    time.sleep_ms(400)`,
  },
  {
    id: "blend",
    title: "Constant-sum crossfade",
    summary: "Blend two PWM channels while keeping their commanded sum constant.",
    goal: "Compare the two lamp currents during a fade. Halfway through, both channels have equal brightness.",
    mode: "Code",
    language: 0,
    ...signals("uno", [5, 6]),
    source: `int mix = 0;
int direction = 1;

void setup() {
  pinMode(5, OUTPUT);
  pinMode(6, OUTPUT);
}

void loop() {
  // 102/255 gives about 2 V, where conduction starts.
  analogWrite(5, 102 + mix);
  analogWrite(6, 255 - mix);
  mix += direction;
  if (mix == 153 || mix == 0) direction = -direction;
  delay(15);
}`,
  },
  {
    id: "heartbeat",
    title: "Nonblocking heartbeat",
    summary: "Use a millisecond clock to play a double pulse while counting samples.",
    goal: "Look for two quick flashes followed by a pause. Verify the serial sample counter keeps increasing during the pause.",
    mode: "Code",
    language: 2,
    ...signals("esp", [16]),
    source: `let samples = 0;
function loop() {
  const phase = millis() % 1200;
  const pulse = phase < 140 || (phase >= 280 && phase < 420);
  digitalWrite(16, pulse);
  samples++;
}
setInterval(() => console.log("Samples", samples), 500);`,
  },
  {
    id: "edge",
    title: "Push-on, push-off memory",
    summary: "Detect rising edges with a pull-down resistor on D2.",
    goal: "Run, then close and open Select. The light holds its state until the next closure.",
    mode: "Build",
    language: 2,
    ...signals("uno", [13], [[2, "Select"]]),
    source: `let previous = LOW;
let lit = false;
function loop() {
  const level = digitalRead(2);
  if (level && !previous) lit = !lit;
  digitalWrite(13, lit);
  previous = level;
}`,
  },
  {
    id: "hold",
    title: "Long-press confirmation",
    summary: "Distinguish a quick tap from a sustained input on a Pico.",
    goal: "Run and close Confirm. The first lamp comes on immediately and the second after 0.8 s. Open it to clear both.",
    mode: "Build",
    language: 1,
    ...signals("pico", [0, 1], [[6, "Confirm"]]),
    source: `from machine import Pin
import time

key = Pin(6, Pin.IN)
pressed = Pin(0, Pin.OUT)
confirmed = Pin(1, Pin.OUT)
held_ms = 0
while True:
    pressed.value(key.value())
    held_ms = held_ms + 20 if key.value() else 0
    confirmed.value(held_ms >= 800)
    time.sleep_ms(20)`,
  },
  {
    id: "xor",
    title: "Two-way stair lighting",
    summary: "Implement exclusive OR with two switches and Arduino inputs.",
    goal: "Run and toggle either switch. Exactly one closed switch lights the stair lamp. Check all four combinations.",
    mode: "Build",
    language: 0,
    ...signals(
      "uno",
      [9],
      [
        [2, "Upstairs"],
        [3, "Downstairs"],
      ],
    ),
    source: `void setup() {
  pinMode(2, INPUT);
  pinMode(3, INPUT);
  pinMode(9, OUTPUT);
}

void loop() {
  bool upstairs = digitalRead(2);
  bool downstairs = digitalRead(3);
  digitalWrite(9, upstairs != downstairs);
  delay(20);
}`,
  },
  {
    id: "tickets",
    title: "Three-ticket dispenser",
    summary: "Use a saturating counter to track the remaining inventory.",
    goal: "Run, then close and reopen Dispense three times. A fourth request has no effect. Close Refill to restore all lamps.",
    mode: "Build",
    language: 1,
    ...signals(
      "esp",
      [2, 4, 5],
      [
        [12, "Dispense"],
        [14, "Refill"],
      ],
    ),
    source: `from machine import Pin
import time

dispense, refill = Pin(12), Pin(14)
lamps = [Pin(i, Pin.OUT) for i in (2, 4, 5)]
stock = 3
last = 0
while True:
    now = dispense.value()
    if refill.value():
        stock = 3
    elif now and not last:
        stock = max(0, stock - 1)
    for index, lamp in enumerate(lamps):
        lamp.value(index < stock)
    last = now
    time.sleep_ms(25)`,
  },
  {
    id: "quiz",
    title: "First-to-answer lockout",
    summary: "Remember which of two contestants closed a contact first.",
    goal: "Run and close B, then A. Amber keeps the win. Open both contacts to start a new round.",
    mode: "Build",
    language: 2,
    ...signals(
      "pico",
      [0, 1],
      [
        [5, "Contestant A"],
        [6, "Contestant B"],
      ],
    ),
    source: `let winner = null;
function loop() {
  const a = digitalRead(5), b = digitalRead(6);
  if (!a && !b) winner = null;
  if (winner === null && (a || b)) {
    winner = a ? "A" : "B";
    console.log("First", winner);
  }
  digitalWrite(0, winner === "A");
  digitalWrite(1, winner === "B");
}`,
  },
  {
    id: "meter",
    title: "Build a digital voltmeter",
    summary: "Convert a 10-bit Uno reading to volts and inspect ADC quantization.",
    goal: "Run and check the serial reading near 1.25 V. Make the resistors equal to measure half the supply.",
    mode: "Code",
    language: 2,
    focus: "uno",
    columns: [[resistor("R1", 3000), resistor("R2", 1000)], [part("uno")]],
    nets: ["uno.5V R1.1", "R1.2 R2.1 uno.A0", "uno.GND R2.2"],
    source: `setInterval(() => {
  const raw = analogRead(A0);
  const volts = raw * 5 / 1023;
  console.log(raw, "counts =", volts.toFixed(3), "V");
}, 250);`,
  },
  {
    id: "sample",
    title: "Sample a capacitor ramp",
    summary: "Record a charging curve from the ESP32’s GPIO32 input.",
    goal: "Plot the serial voltage. Find the time it takes to reach 2.1 V, then double the capacitance and repeat.",
    mode: "Code",
    language: 1,
    focus: "C1",
    columns: [[resistor("R1", 1000), cap("C1", 1000)], [part("esp")]],
    nets: ["esp.3V3 R1.1", "R1.2 C1.+ esp.GPIO32", "esp.GND C1.-"],
    source: `from machine import ADC
import time

probe = ADC(32)
while True:
    voltage = 3.3 * probe.read_u16() / 65535
    print(round(voltage, 3))
    time.sleep_ms(100)`,
  },
  {
    id: "hysteresis",
    title: "Schmitt trigger in software",
    summary: "Use a pair of ADC thresholds to stabilize an indicator.",
    goal: "Run and close Charge. The lamp turns on above 2 V. Reopen Charge and wait for the voltage to fall below 1 V.",
    mode: "Build",
    language: 1,
    focus: "key",
    columns: [
      [button("key", "Charge"), resistor("R1", 1000), resistor("R2", 3000), cap("C1", 470)],
      [part("esp")],
      [lamp("led", "Charged", 220)],
    ],
    nets: [
      "esp.3V3 key.A",
      "key.B R1.1",
      "R1.2 C1.+ R2.1 esp.GPIO32",
      "esp.GND C1.- R2.2 led.Cathode",
      "esp.GPIO4 led.Anode",
    ],
    source: `from machine import ADC, Pin
import time

probe = ADC(32)
led = Pin(4, Pin.OUT, value=0)
while True:
    voltage = probe.read_u16() * 3.3 / 65535
    if voltage > 2:
        led.on()
    elif voltage < 1:
        led.off()
    time.sleep_ms(50)`,
  },
  {
    id: "feedback",
    title: "Regulate a PWM output",
    summary: "Close a feedback loop from a filtered output back to A0.",
    goal: "Plot the serial readings as feedback drives A0 toward 3 V. Change the target and observe the response.",
    mode: "Code",
    language: 2,
    focus: "uno",
    columns: [[part("uno")], [resistor("R1", 1000), cap("C1", 100)]],
    nets: ["uno.D5 R1.1", "R1.2 C1.+ uno.A0", "uno.GND C1.-"],
    source: `// PWM is represented by its average voltage.
const target = 3;
let command = 0;
setInterval(() => {
  const measured = analogRead(A0) * 5 / 1023;
  const error = target - measured;
  command = constrain(command + 10 * error, 0, 255);
  analogWrite(5, Math.round(command));
  console.log(measured.toFixed(3));
}, 100);`,
  },
  {
    id: "sweep",
    title: "Servo sweep with end stops",
    summary: "Limit the travel of an Arduino servo using a reversible step.",
    goal: "Run and follow the shaft between 30° and 150° on the servo scale. Compare those commands to the centered joint angles.",
    mode: "Build",
    language: 0,
    focus: "arm",
    columns: [[part("uno")], [actuator()]],
    nets: ["uno.5V arm.5V", "uno.GND arm.GND", "uno.D9 arm.PWM"],
    source: `#include <Servo.h>
Servo arm;
int angle = 30;
int step = 3;

void setup() {
  arm.attach(9);
}

void loop() {
  arm.write(angle);
  angle += step;
  if (angle >= 150 || angle <= 30) step = -step;
  delay(40);
}`,
  },
  {
    id: "mirror",
    title: "Mirrored gripper servos",
    summary: "Synchronize two opposing servo shafts from one aperture command.",
    goal: "Run and watch the pair move symmetrically. The two commands always add up to 180°.",
    mode: "Build",
    language: 2,
    focus: "arm",
    columns: [[part("uno")], [actuator("Left jaw"), actuator("Right jaw", "right")]],
    nets: ["uno.5V arm.5V right.5V", "uno.GND arm.GND right.GND", "uno.D9 arm.PWM", "uno.D10 right.PWM"],
    source: `const left = new Servo();
const right = new Servo();
left.attach(9);
right.attach(10);
setInterval(() => {
  const opening = 35 + 30 * Math.sin(millis() * Math.PI / 1500);
  left.write(90 - opening);
  right.write(90 + opening);
}, 50);`,
  },
  {
    id: "gauge",
    title: "Capacitor fuel gauge",
    summary: "Map a charging capacitor’s voltage to a physical pointer position.",
    goal: "Run from reset. The pointer moves quickly at first, then slows down as the voltage approaches 5 V.",
    mode: "Build",
    language: 0,
    focus: "arm",
    columns: [[resistor("R1", 2200), cap("C1", 1000)], [part("uno")], [actuator("Gauge")]],
    nets: ["uno.5V R1.1 arm.5V", "R1.2 C1.+ uno.A0", "uno.GND C1.- arm.GND", "uno.D9 arm.PWM"],
    source: `#include <Servo.h>
Servo gauge;

void setup() {
  gauge.attach(9);
}

void loop() {
  int charge = analogRead(A0);
  gauge.write(map(charge, 0, 1023, 15, 165));
  delay(50);
}`,
  },
  {
    id: "reversing",
    title: "Reversing an H-bridge",
    summary: "Switch a TB6612FNG motor driver between forward, stop and reverse.",
    goal: "Run and inspect the motor voltage. Look for opposite signs and a half-second stop between directions.",
    mode: "Build",
    language: 2,
    focus: "motor",
    columns: [[part("uno"), cell(6)], [part("driver")], [part("motor")]],
    nets: [
      "cell.+ driver.VM",
      "uno.GND cell.- driver.GND",
      "uno.5V driver.VCC driver.STBY",
      "uno.D5 driver.PWMA",
      "uno.D7 driver.AIN1",
      "uno.D8 driver.AIN2",
      "driver.AO1 motor.M+",
      "driver.AO2 motor.M-",
    ],
    source: `function drive(direction) {
  digitalWrite(7, direction > 0);
  digitalWrite(8, direction < 0);
  analogWrite(5, direction === 0 ? 0 : 180);
}
let sign = 1;
function stroke() {
  drive(sign);
  setTimeout(() => drive(0), 1500);
  sign = -sign;
}
stroke();
setInterval(stroke, 2000);`,
  },
  {
    id: "ramp",
    title: "Soft-start two motors",
    summary: "Compare an abrupt motor start with a PWM ramp on a dual driver.",
    goal: "Run and compare motor voltages. A starts at full duty, while B takes two seconds to match it.",
    mode: "Build",
    language: 0,
    focus: "soft",
    columns: [
      [part("uno"), cell(5)],
      [part("driver")],
      [part("motor", "fast", "Direct start"), part("motor", "soft", "Soft start")],
    ],
    nets: [
      "cell.+ driver.VM",
      "uno.GND cell.- driver.GND driver.AIN2 driver.BIN2",
      "uno.5V driver.VCC driver.STBY driver.AIN1 driver.BIN1",
      "uno.D5 driver.PWMA",
      "uno.D6 driver.PWMB",
      "driver.AO1 fast.M+",
      "driver.AO2 fast.M-",
      "driver.BO1 soft.M+",
      "driver.BO2 soft.M-",
    ],
    source: `void setup() {
  pinMode(5, OUTPUT);
  pinMode(6, OUTPUT);
}

void loop() {
  analogWrite(5, 255);
  for (int speed = 0; speed <= 255; speed += 5) {
    analogWrite(6, speed);
    delay(40);
  }
  delay(1000);
  analogWrite(5, 0);
  analogWrite(6, 0);
  delay(1500);
}`,
  },
];

export const electronics: Example[] = [...circuits, ...programs].map(lesson);
