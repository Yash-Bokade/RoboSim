import { project, type Item, type Link } from "../lab";
import { attach, defaultDrive } from "../physics/shaft";
import { id, ROWS } from "../learning/floor";
import { assemblyGroups } from "./assemblyGroups";
import type { Example } from "./types";

const components: Record<string, [kind: string, name: string]> = {
  "scout:deck": ["chassis", "Scout 01 chassis"],
  "scout:caster": ["hardware", "Ball caster"],
  "scout:uno": ["uno", "Arduino Uno R3"],
  "scout:sonar": ["sonar", "HC-SR04 rangefinder"],
  "scout:left": ["motor", "Left TT motor"],
  "scout:right": ["motor", "Right TT motor"],
  "scout:leftWheel": ["wheel", "Left tire · 63 mm"],
  "scout:rightWheel": ["wheel", "Right tire · 63 mm"],
  "bench:U1": ["uno", "U1 · Arduino Uno R3"],
  "bench:B1": ["bread", "B1 · 400-point breadboard"],
  "bench:R1": ["resistor", "R1 · 330 Ω"],
  "bench:L1": ["led", "L1 · Red LED"],
  "bench:W1": ["wire", "W1 · Signal jumper"],
  "bench:W2": ["wire", "W2 · Ground jumper"],
  "bench:screws": ["hardware", "Mounting hardware"],
};

export const assemblyKinds: Record<string, string> = Object.fromEntries(
  Object.entries(components).map(([modelId, [kind]]) => [modelId, kind]),
);

function pieces(prefix: string): Item[] {
  return Object.keys(components)
    .filter((key) => key.startsWith(prefix + ":"))
    .map((modelId) => {
      const [kind, name] = components[modelId];
      return {
        kind,
        name,
        modelId,
        id: modelId.split(":")[1],
        rot: [0, 0, 0],
        scale: 1,
        pos: [...assemblyGroups[modelId].origin],
      };
    });
}

function wire(from: string, to: string, color = "#ecae32"): Link {
  return { from, to, color };
}

const ground = "#396fc6";
const power = "#df4557";
const firstLight: Example = {
  id: "bench",
  title: "First Light",
  category: "Circuits",
  mode: "Build",
  image: "/hardware/bench.webp",
  focus: "L1",
  summary: "Follow a pulse from D13 through two jumpers, three breadboard strips and a red LED.",
  goal: "Press Run. Check the LED current, then halve both delays to double its blink rate.",
  create() {
    const doc = project("First Light", "empty", "Circuits");
    doc.items = pieces("bench");
    doc.items.find((i) => i.id === "R1")!.resistance = 330;
    doc.links = [
      wire("U1.D13", "W1.A"),
      wire("W1.B", "B1.J8"),
      wire("B1.H8", "R1.1"),
      wire("R1.2", "B1.H12"),
      wire("B1.F12", "L1.Anode"),
      wire("L1.Cathode", "B1.F13", ground),
      wire("B1.J13", "W2.B", ground),
      wire("W2.A", "U1.GND", ground),
    ];
    doc.programs = doc.programs.map((code) =>
      code.replace("Warehouse Rover", "First Light").replace("Rover online", "D13 active"),
    );
    return doc;
  },
};

function scout(title: string, powered = false, obstacles: number[] = []) {
  let doc = project(title, "empty", "Robotics");
  doc.items = pieces("scout");
  for (const side of ["left", "right"]) {
    const motor = doc.items.find((i) => i.id === side)!;
    const sign = side === "left" ? -1 : 1;
    motor.motor = {
      ...defaultDrive(motor),
      power: 45,
      axis: [1, 0, 0],
      pivot: [sign * 20.1, 0, 18.9],
      source: powered ? "circuit" : "manual",
    };
    doc = attach(doc, side, side + "Wheel");
  }
  doc.warehouse = {
    environment: "Open floor",
    obstacles: [...obstacles],
    drive: "motors",
    robots: 1,
    rate: 0.35,
    speed: 1,
  };
  doc.programs = doc.programs.map((code) =>
    code.replace("Warehouse Rover", "Scout 01").replace("Rover online", "Scout 01 online"),
  );
  if (!powered) return doc;

  // Keep the battery off the deck as a bench supply. A 20 mm driver board
  // fits between the nose towers, just behind the transducers.
  doc.items.push(
    {
      id: "driver",
      kind: "driver",
      modelId: "tb6612fng",
      name: "TB6612FNG",
      pos: [0, 53, 36],
      rot: [0, 0, 0],
      scale: 1,
    },
    {
      id: "battery",
      kind: "battery",
      name: "6 V supply",
      supply: 6,
      pos: [-108, 9, -10],
      rot: [0, 0, 0],
      scale: 1,
    },
  );
  doc.links = [
    wire("battery.+", "driver.VM", power),
    wire("battery.-", "driver.GND", ground),
    wire("uno.5V", "driver.VCC", power),
    wire("uno.GND", "driver.GND", ground),
    wire("uno.D4", "driver.STBY", "#ab7eed"),
    wire("uno.D5", "driver.PWMA"),
    wire("uno.D6", "driver.PWMB"),
    wire("uno.D7", "driver.AIN1", "#58bb78"),
    wire("uno.D8", "driver.AIN2", "#58bb78"),
    wire("uno.D9", "driver.BIN1", "#378fc2"),
    wire("uno.D10", "driver.BIN2", "#378fc2"),
    wire("left.M+", "driver.AO1", power),
    wire("left.M-", "driver.AO2", ground),
    wire("right.M+", "driver.BO1", power),
    wire("right.M-", "driver.BO2", ground),
    wire("uno.5V", "sonar.VCC", power),
    wire("uno.GND", "sonar.GND", ground),
    wire("uno.D2", "sonar.TRIG", "#67ca92"),
    wire("uno.D3", "sonar.ECHO", "#ae72df"),
  ];
  doc.language = 2;
  return doc;
}

const original: Example = {
  id: "scout",
  title: "Scout 01",
  category: "Robotics",
  mode: "Build",
  focus: "uno",
  image: "/hardware/scout.webp",
  summary: "Explore the Uno rover, its ball caster and two independently driven TT gearmotors.",
  goal: "Press Run to spin both wheels. Reduce the right motor’s manual power and watch the turn in Simulate.",
  create: () => scout("Scout 01"),
};

interface Lesson {
  slug: string;
  title: string;
  summary: string;
  goal: string;
  logic: string;
  setup?: string;
  obstacles?: number[];
  category?: Example["category"];
}

// A complete, editable JavaScript program per lesson. Signed PWM maps to
// direction pins and magnitude, while the sonar still needs all four wires.
function sketch({ title, setup, logic, obstacles }: Lesson) {
  const sonar = obstacles
    ? `
  digitalWrite(2,HIGH);
  digitalWrite(2,LOW);
  const cm = pulseIn(3,HIGH) * 0.01715;
  if (!cm) { drive(0,0); return; } // Stop on a missing echo.`
    : "";
  return `// ${title} · Run in Simulate
digitalWrite(4,HIGH); // Wake the TB6612FNG
function drive(left,right) {
  digitalWrite(7,left > 0);
  digitalWrite(8,left < 0);
  digitalWrite(9,right > 0);
  digitalWrite(10,right < 0);
  analogWrite(5,Math.abs(left));
  analogWrite(6,Math.abs(right));
}

${setup ? setup + "\n" : ""}setInterval(() => {
  const t = millis() / 1000;${sonar}
  ${logic.replaceAll("\n", "\n  ")}
}, 40);`;
}

// Keep the right wall within the HC-SR04's four-metre range during turns.
// Otherwise the safety stop would latch on a clear diagonal with no echo.
const eastWall = Array.from({ length: ROWS }, (_, row) => id(13, row));

const lessons: Lesson[] = [
  {
    slug: "runway",
    title: "Measured mile",
    summary: "Time a straight run using the rated motor speed and a 63 mm tire.",
    goal: "Target one metre. Compare travelled distance with the prediction and correct the rpm estimate.",
    setup: "const speed = Math.PI * 0.063 * 200 / 60 * 150 / 255;",
    logic: `const duty = t < 1 / speed ? 150 : 0;
drive(duty,duty);`,
  },
  {
    slug: "ramp",
    title: "Soft start",
    summary: "Use a linear PWM ramp to spread acceleration across two seconds.",
    goal: "Compare the first second of travel with a full step to 200. Keep the three-second cutoff.",
    logic: `const duty = t < 3 ? Math.min(200,100 * t) : 0;
drive(duty,duty);
console.log("PWM",duty.toFixed(0));`,
  },
  {
    slug: "out-and-back",
    title: "Reverse gear",
    summary: "Reverse both H-bridge channels after a brief stop.",
    goal: "Return to the launch point. Try a slower return and lengthen the reverse interval to compensate.",
    logic: `const duty = t < 1.6 ? 120 : t < 2 ? 0 : t < 3.6 ? -120 : 0;
drive(duty,duty);`,
  },
  {
    slug: "spin",
    title: "Turn on the spot",
    summary: "Opposite shaft speeds rotate Scout about the middle of the axle.",
    goal: "Look for zero forward travel. Reverse one sign and explain why Scout leaves the starting cell.",
    logic: "drive(85,-85);",
  },
  {
    slug: "pivot",
    title: "One-wheel compass",
    summary: "Hold the inside tire still while the outside wheel traces a circle.",
    goal: "Compare the turn radius with an in-place spin. Swap which tire stays still.",
    logic: "drive(95,0);",
  },
  {
    slug: "arc",
    title: "Survey circle",
    summary: "Calculate inner and outer wheel speeds from the requested curve radius.",
    goal: "Halve the 24 cm radius and check how the required wheel speed ratio changes.",
    setup: "const radius = 0.24;\nconst halfTrack = 0.123 / 2;",
    logic: `const inside = 150 * (radius - halfTrack) / (radius + halfTrack);
drive(150,inside);`,
  },
  {
    slug: "slalom",
    title: "Sine slalom",
    summary: "Vary the steering smoothly around a constant forward speed.",
    goal: "Double the sine frequency. Measure the distance between successive left turns.",
    logic: `const trim = 34 * Math.sin(2 * Math.PI * t / 2.4);
if (t < 7.2) drive(110 + trim,110 - trim);
else drive(0,0);`,
  },
  {
    slug: "eight",
    title: "Figure eight",
    summary: "Alternate two circular arcs of equal duration and opposite curvature.",
    goal: "Tune the period until the two loops meet at the same crossing each time.",
    setup: "const lap = 4.48;",
    logic: `const rightTurn = Math.floor(t / lap) % 2 === 0;
if (rightTurn) drive(152,82);
else drive(82,152);`,
  },
  {
    slug: "square",
    title: "Four corners",
    summary: "Use a repeating sequence of straight runs and timed quarter turns.",
    goal: "Adjust the pivot interval so Scout returns to its initial heading after four turns.",
    setup: "const forward = 1.4;\nconst corner = 0.4;",
    logic: `const leg = forward + corner;
if (t >= 4 * leg) drive(0,0);
else if (t % leg < forward) drive(120,120);
else drive(98,-98);`,
  },
  {
    slug: "crescendo",
    title: "PWM staircase",
    category: "Programming",
    summary: "Play a sequence of speed commands stored in a JavaScript array.",
    goal: "Insert a zero between steps. Compare the pauses with the changing shaft speeds.",
    setup: "const steps = [40,80,120,160,200,160,120,80,40];",
    logic: `const index = Math.floor(t / 0.6);
const duty = steps[index] || 0;
drive(duty,duty);`,
  },
  {
    slug: "pulse",
    title: "Pulse and coast",
    category: "Mechanics",
    summary: "Alternate a short powered burst with an open bridge to study wheel inertia.",
    goal: "Replace the coast command with drive(0,0) and compare the deceleration from electrical braking.",
    logic: `if (t >= 6) drive(0,0);
else if (t % 1.2 < 0.32) drive(160,160);
else {
  // Both direction inputs low and full PWM release the outputs.
  drive(0,0);
  analogWrite(5,255);
  analogWrite(6,255);
}`,
  },
  {
    slug: "dock",
    title: "Dock at 15 cm",
    obstacles: [122],
    summary: "Use a proportional controller to slow down as a wall approaches.",
    goal: "Observe the gap settle near 15 cm. Change the setpoint and check the new parking distance.",
    logic: `const error = cm - 15;
const duty = constrain(4 * error,-90,170);
drive(duty,duty);
console.log("Gap (cm)",cm.toFixed(1));`,
  },
  {
    slug: "shuttle",
    title: "Echo shuttle",
    obstacles: [102],
    setup: "let outbound = true;",
    summary: "Use two range thresholds to shuttle repeatedly between near and far markers.",
    goal: "Keep the front wall between 20 and 90 cm away. Narrow the band and count direction changes.",
    logic: `if (cm < 20) outbound = false;
if (cm > 90) outbound = true;
const duty = outbound ? 120 : -120;
drive(duty,duty);`,
  },
  {
    slug: "avoid",
    title: "Escape the block",
    obstacles: [122, 121, 82, 83, 84, ...eastWall],
    summary: "Latch a timed right turn when a nearby obstacle interrupts a straight drive.",
    goal: "Round the end of the wall. Shorten the turn and observe whether the next echo still sees it.",
    setup: "let turningUntil = 0;",
    logic: `if (t >= turningUntil && cm < 26) turningUntil = t + 0.4;
if (t < turningUntil) drive(98,-98);
else drive(105,105);`,
  },
  {
    slug: "echo-odometer",
    title: "Acoustic odometer",
    obstacles: [62],
    category: "Programming",
    summary: "Use the change in echo delay to estimate forward displacement.",
    goal: "Stop after 60 cm of measured motion. Compare the serial estimate with the travelled distance.",
    setup: "let start;",
    logic: `if (start === undefined) start = cm;
const distance = start - cm;
const duty = distance < 60 ? 100 : 0;
drive(duty,duty);
console.log("Travel (cm)",distance.toFixed(1));`,
  },
  {
    slug: "radar",
    title: "Rotating range survey",
    obstacles: [142, 166, 203, ...eastWall],
    category: "Navigation",
    summary: "Turn in place while retaining the closest valid echo in memory.",
    goal: "Use the serial readings to find the closest obstruction. Remove one block and repeat.",
    setup: "let nearest = Infinity;",
    logic: `nearest = Math.min(nearest,cm);
drive(38,-38);
console.log("cm",cm.toFixed(1),"nearest",nearest.toFixed(1));`,
  },
  {
    slug: "emergency",
    title: "Latched safety stop",
    obstacles: [102, 103],
    category: "Programming",
    summary: "Store an emergency stop condition and turn on the Uno status output.",
    goal: "Trip the 30 cm limit. Verify D13 stays high until reset, even when the obstacle moves.",
    setup: "let tripped = false;",
    logic: `if (cm <= 30) tripped = true;
digitalWrite(13,tripped);
const duty = tripped ? 0 : 175;
drive(duty,duty);`,
  },
  {
    slug: "velocity",
    title: "Echo speedometer",
    obstacles: [42, 43],
    summary: "Estimate closing speed by differencing range samples every 200 ms.",
    goal: "Find the cruising speed in the serial log. Compare it with the speed in Simulate.",
    setup: "let previous;\nlet sampleTime = 0;",
    logic: `const duty = cm > 25 ? 130 : 0;
drive(duty,duty);
if (t - sampleTime >= 0.2) {
  if (previous !== undefined)
    console.log("m/s",((previous - cm) / 100 / (t - sampleTime)).toFixed(2));
  previous = cm;
  sampleTime = t;
}`,
  },
];

export const assemblies: Example[] = [
  original,
  firstLight,
  ...lessons.map(
    (lesson): Example => ({
      id: "scout-" + lesson.slug,
      title: lesson.title,
      category: lesson.category ?? "Robotics",
      mode: "Simulate",
      focus: "uno",
      image: "/hardware/scout.webp",
      summary: lesson.summary,
      goal: lesson.goal,
      create() {
        const doc = scout(lesson.title, true, lesson.obstacles);
        doc.programs[2] = sketch(lesson);
        return doc;
      },
    }),
  ),
];
