import { colors, project, type Item, type Project } from "../lab";
import { primitive } from "../mesh";
import type { V3 } from "../models";
import { defaultDrive, normalizeMechanics, type Drive } from "../physics/shaft";
import { commitSketch, solid, unoMounts, type Feature, type Sketch } from "../design/cad";
import type { Board, Placement } from "../design/pcb";
import type { Example } from "./types";

type Subject = "Mechanics" | "CAD" | "PCB";

function example(
  category: Subject,
  key: string,
  title: string,
  summary: string,
  goal: string,
  make: (doc: Project) => Project,
): Example {
  const id = "me-" + key;
  return {
    id,
    title,
    category,
    summary,
    goal,
    mode: category === "Mechanics" ? "Build" : category,
    focus: category === "Mechanics" ? "drive" : category === "CAD" ? "plate" : undefined,
    image: "/examples/machines/" + id + ".webp",
    create: () => ({
      ...make(project(title, "empty", category)),
      exampleId: id,
      programs: ["", "", "", ""],
    }),
  };
}

const mint = "#49caa8",
  blue = "#5b98eb",
  violet = "#9c8aea",
  coral = "#f37d77",
  gold = "#f3b34b",
  ice = "#b4cce9";
const hole = (x: number, y: number, diameter: number): Feature => ({
  op: "Subtract",
  x,
  y,
  diameter,
  height: 1,
});
const boss = (x: number, y: number, diameter: number, height: number): Feature => ({
  op: "Union",
  x,
  y,
  diameter,
  height,
});
const crop = (diameter: number): Feature => ({ ...hole(0, 0, diameter), op: "Intersect" });
function ring(count: number, radius: number, diameter: number, start = 0) {
  return Array.from({ length: count }, (_, i) => {
    const angle = 2 * Math.PI * (i / count + start / 360);
    return hole(
      +(radius * Math.cos(angle)).toFixed(3),
      +(radius * Math.sin(angle)).toFixed(3),
      diameter,
    );
  });
}
const corners = (dx: number, dy: number, d: number) =>
  [-1, 1].flatMap((i) => [hole(dx * i, -dy, d), hole(dx * i, dy, d)]);
function sketch(
  width: number,
  height: number,
  depth: number,
  color: string,
  features: Feature[],
  shape: Sketch["shape"] = "Rectangle",
): Sketch {
  return { width, height, depth, color, features, shape };
}
const disk = (d: number, depth: number, color: string, features: Feature[]) =>
  sketch(d, d, depth, color, features, "Ellipse");

function part(key: string, title: string, summary: string, goal: string, source: Sketch) {
  return example("CAD", key, title, summary, goal, (doc) => {
    const design = structuredClone(source);
    const next = commitSketch(doc, design, solid(design), "plate");
    next.items[0].name = title;
    return next;
  });
}

const parts = [
  part(
    "uno-deck",
    "Uno R3 carrier",
    "Fit four asymmetric mounting holes and a central cable opening onto a robot deck.",
    "Compare the four 3.2 mm bores with the Uno mounting pattern. Widen the cable opening without moving the screws.",
    sketch(88, 64, 4, blue, [...unoMounts, hole(4, 0, 24), boss(-36, 19, 8, 7), boss(-36, -19, 8, 7)]),
  ),
  part(
    "sonar-mask",
    "Ultrasonic faceplate",
    "A two-port mask seats a pair of ultrasonic transducers on 26 mm centers.",
    "Change the 17 mm openings to 19 mm. Check the remaining web between them and the four corner screws.",
    sketch(58, 27, 3, mint, [hole(-13, 0, 17), hole(13, 0, 17), ...corners(25, 9, 2.6)]),
  ),
  part(
    "stepper-flange",
    "Stepper mounting flange",
    "Lay out a 31 mm square bolt pattern around a 22.5 mm pilot opening.",
    "Resize the central bore to 26 mm. Keep all four mounting holes at their original centers.",
    sketch(45, 45, 5, violet, [hole(0, 0, 22.5), ...corners(15.5, 15.5, 3.4)]),
  ),
  part(
    "vent",
    "Radial fan grille",
    "Three rings of vents surround a solid hub on a square cover.",
    "Count the holes on each ring. Increase the outer vent diameter until the CAD wall check warns you, then restore it.",
    sketch(82, 82, 3, ice, [
      ...corners(35, 35, 4.4),
      ...ring(6, 11, 7),
      ...ring(12, 21, 8, 15),
      ...ring(20, 32, 8),
    ]),
  ),
  part(
    "drill-index",
    "Drill bit gauge",
    "Store eight drill sizes in ascending order with a separate hole for a key ring.",
    "Find the 4 mm bore and change it to 4.5 mm. Inspect the gap to its neighbors before exporting the solid.",
    sketch(110, 22, 5, gold, [
      crop(108),
      hole(-46, 0, 8),
      ...[2, 3, 4, 5, 6, 7, 8, 9].map((d, i) => hole(-34 + i * 11, 0, d)),
    ]),
  ),
  part(
    "tripod",
    "Three-point leveling base",
    "Three bosses define a support plane around a central fastening hole.",
    "Increase one boss from 8 mm to 12 mm and orbit the solid to see how it would tilt the platform.",
    disk(82, 6, coral, [
      hole(0, 0, 12),
      ...ring(3, 27, 14, -90).map((f) => boss(f.x, f.y, f.diameter, 8)),
    ]),
  ),
  part(
    "horn",
    "Adjustable servo horn",
    "Clip a rectangular strip into a double-ended horn with four linkage radii per side.",
    "Compare the arc traveled by a pin 8 mm from the axis with a pin 32 mm away during a quarter turn.",
    sketch(84, 15, 4, mint, [
      crop(76),
      hole(0, 0, 5),
      ...[8, 16, 24, 32].flatMap((x) => [hole(x, 0, 2.5), hole(-x, 0, 2.5)]),
    ]),
  ),
  part(
    "cable-guide",
    "Oval cable guide",
    "Separate power, camera and signal cables in a compact elliptical bulkhead.",
    "Enlarge the power pass-through from 18 mm to 22 mm and preserve the mounting holes at both ends.",
    sketch(
      98,
      42,
      6,
      violet,
      [
        hole(-19, 0, 18),
        hole(3, 0, 12),
        hole(21, -6, 8),
        hole(21, 6, 8),
        hole(-40, 0, 4),
        hole(40, 0, 4),
      ],
      "Ellipse",
    ),
  ),
  part(
    "encoder",
    "Optical encoder wheel",
    "Twenty-four evenly spaced apertures form a pulse track. An inner hole marks one revolution.",
    "Calculate the angle per pulse on the outer track. Move the index hole closer to the axle without touching it.",
    disk(72, 2, blue, [hole(0, 0, 6), hole(14, 0, 6), ...ring(24, 29, 5)]),
  ),
  part(
    "bearing",
    "Two-bolt bearing plate",
    "Trim a rectangular plate to two circular ends while keeping a 22 mm bearing seat.",
    "Find the intersection that shapes the ends. Reduce its diameter to 62 mm while retaining both 5 mm mounting holes.",
    sketch(78, 36, 9, ice, [crop(70), hole(0, 0, 22), hole(-26, 0, 5), hole(26, 0, 5)]),
  ),
  part(
    "peg-jig",
    "Wire bending jig",
    "Staggered cylindrical pegs guide a wire along a zigzag path.",
    "Adjust the height of the middle peg and compare it with the two rows of guide posts in the solid view.",
    sketch(98, 42, 5, gold, [
      ...corners(42, 15, 4),
      ...[-32, -16, 0, 16, 32].map((x, i) => boss(x, i % 2 ? 7 : -7, 10, 15)),
    ]),
  ),
  part(
    "lens",
    "Camera lens surround",
    "Build a circular aperture with four fastening holes and two raised alignment pins.",
    "Compare the alignment pins with the through holes. Increase both pin heights to 6 mm and inspect the side view.",
    sketch(48, 40, 3, coral, [
      crop(55),
      hole(0, 0, 24),
      ...corners(17, 13, 3),
      boss(0, -16, 5, 3),
      boss(0, 16, 5, 3),
    ]),
  ),
];

function body(id: string, kind: string, name: string, pos: V3): Item {
  return { id, kind, name, pos, rot: [0, 0, 0], scale: 1 };
}
function block(id: string, name: string, pos: V3, size: V3, color: string): Item {
  const mesh = primitive("Cube", color);
  for (const p of mesh.vertices) for (let i = 0; i < 3; i++) p[i] *= size[i] / 50;
  return { ...body(id, "custom", name, pos), mesh };
}

interface Rig {
  load: Sketch;
  name: string;
  drive: Partial<Drive>;
  eccentricity?: number;
  upright?: boolean;
}
// The CAD drawing lies in XZ. Face the plate toward +Z on a horizontal
// shaft, and keep it in XZ for a tabletop pan servo. Include boss height
// because the shaft constraint aligns the bounds center, not the sketch plane.
function install(doc: Project, rig: Rig, x: number, suffix: string) {
  const { drive, name, upright, load } = rig;
  const servo = drive.profile === "servo";
  const motor = body(
    "drive" + suffix,
    servo ? "servo" : "motor",
    (drive.profile === "stepper" ? "Step drive" : servo ? "Servo" : "DC motor") + " · " + name,
    upright ? [x + 7.425, 6, 0] : servo ? [x + 7.425, 87, -45.875] : [x - 10.325, 87, -23.75],
  );
  if (servo && !upright) motor.rot = [90, 0, 0];
  const payload: Item = {
    ...body("load" + suffix, "custom", name, [0, 0, 0]),
    mesh: solid(load),
    sketch: structuredClone(load),
  };
  const tip =
    (load.depth + Math.max(0, ...load.features.filter((f) => f.op === "Union").map((f) => f.height))) /
      2 +
    (servo ? 2 : 0);
  const dx = rig.eccentricity ?? 0;
  motor.motor = {
    ...defaultDrive(motor),
    loadId: payload.id,
    orientation: servo ? [0, 0, 0] : [90, 0, 0],
    offset: servo ? [dx, tip, 0] : [dx, 0, tip],
    ...structuredClone(drive),
  };
  const cx = motor.pos[0],
    cz = upright ? 0 : motor.pos[2];
  doc.items.push(
    motor,
    payload,
    block("base" + suffix, "Bench foot", [cx, 3, cz], [74, 6, 55], "#495b81"),
  );
  if (!upright) {
    const top = servo ? 87 - 10.125 : 87 - 11.275;
    doc.items.push(
      block("post" + suffix, "Support post", [cx, (6 + top) / 2, cz], [24, top - 6, 16], ice),
    );
  }
}
function bench(key: string, title: string, summary: string, goal: string, rigs: Rig[], gravity = 9.81) {
  return example("Mechanics", key, title, summary, goal, (doc) => {
    doc.gravity = gravity;
    rigs.forEach((rig, i) =>
      install(doc, rig, (i - (rigs.length - 1) / 2) * 145, i ? String(i + 1) : ""),
    );
    return normalizeMechanics(doc);
  });
}

const benches = [
  bench(
    "flywheel",
    "Flywheel spin-up",
    "Six lightening holes balance a heavy flywheel on a geared DC motor.",
    "Start the motor and watch the RPM rise. Compare the time to reach speed with half the load mass.",
    [
      {
        name: "Vented flywheel",
        load: disk(112, 14, mint, [boss(0, 0, 24, 6), ...ring(6, 36, 22)]),
        drive: { mass: 420, power: 75, torque: 0.035 },
      },
    ],
  ),
  bench(
    "inertia",
    "Disk versus rim",
    "Two motors carry equal masses at different distances from the axis.",
    "Run both shafts at once. Check which rotor accelerates faster, then compare the two moments of inertia.",
    [blue, gold].map((color, i) => ({
      name: i ? "Rim" : "Disk",
      load: disk(100, 10, color, [hole(0, 0, i ? 74 : 7), ...ring(4, 43, 6)]),
      drive: { mass: 250, torque: 0.025, power: 90 },
    })),
  ),
  bench(
    "pendulum",
    "Gravity pendulum",
    "With the DC drive off, gravity swings a bar about a pivot near its left end.",
    "Start the simulation. Locate the lowest point and compare angular speed there with the turning points.",
    [
      {
        name: "Pendulum arm",
        load: sketch(78, 20, 7, gold, [crop(78), hole(-30, 0, 6), boss(26, 0, 16, 10)]),
        eccentricity: 30,
        drive: { power: 0, damping: 0.05, mass: 130 },
      },
    ],
  ),
  bench(
    "damping",
    "Damping race",
    "Matched pendulums start level with different levels of shaft friction.",
    "Run both pendulums. Count how many times each swings past vertical before settling.",
    [mint, coral].map((color, i) => ({
      name: i ? "High damping" : "Low damping",
      load: sketch(70, 30, 8, color, [hole(-25, 0, 6), hole(10, 0, 13)], "Ellipse"),
      eccentricity: 25,
      drive: { mass: 110, damping: i ? 2.5 : 0.09, power: 0 },
    })),
  ),
  bench(
    "offset",
    "Eccentric cam",
    "The axle passes through an off-center bore, lifting the disk once per revolution.",
    "Compare motor speed as the disk rises and falls. Set the world gravity to zero and rerun the test.",
    [
      {
        name: "Offset cam",
        load: disk(83, 11, violet, [hole(-18, 0, 6), hole(17, 0, 12)]),
        eccentricity: 18,
        drive: { mass: 140, power: 70, torque: 0.066, rpm: 120 },
      },
    ],
  ),
  bench(
    "balance",
    "Hidden counterweight",
    "A balanced-looking beam hides a shift in its center of mass.",
    "Watch the unpowered bar tip. Set the local X center-of-mass adjustment to 0 mm and restart.",
    [
      {
        name: "Ballasted beam",
        load: sketch(120, 26, 10, coral, [
          crop(120),
          hole(0, 0, 6),
          ...[-44, -22, 22, 44].map((x) => hole(x, 0, 12)),
        ]),
        drive: { power: 0, mass: 190, com: [18, 0, 0], damping: 1.2 },
      },
    ],
  ),
  bench(
    "gate",
    "Servo crossing gate",
    "A side-mounted servo lifts a long barrier against its own weight.",
    "Run the gate to 75°. Increase the mass and watch for a larger difference between command and actual angle.",
    [
      {
        name: "Barrier",
        load: sketch(86, 14, 5, gold, [hole(-34, 0, 5), ...[-18, 0, 18, 34].map((x) => hole(x, 0, 8))]),
        eccentricity: 34,
        drive: { profile: "servo", target: 75, mass: 100 },
      },
    ],
  ),
  bench(
    "pan",
    "Pan head",
    "A vertical servo rotates a camera cradle with four locating posts.",
    "Move the target from −60° to 60°. Check why the gravitational torque about this shaft stays zero.",
    [
      {
        name: "Camera cradle",
        upright: true,
        load: sketch(88, 56, 5, blue, [
          hole(0, 0, 12),
          ...corners(34, 19, 9).map((f) => boss(f.x, f.y, 9, 14)),
        ]),
        drive: { profile: "servo", target: -60, mass: 250, rpm: 22, com: [22, 0, 0] },
      },
    ],
  ),
  bench(
    "index",
    "Eight-station indexer",
    "A stepper turns a parts carousel by one pocket at a time.",
    "Start with a 45° move. Command 135° and count the additional pockets passing the starting position.",
    [
      {
        name: "Parts carousel",
        load: disk(114, 14, violet, [boss(0, 0, 22, 8), ...ring(8, 40, 23)]),
        drive: { profile: "stepper", target: 45, rpm: 15, mass: 310 },
      },
    ],
  ),
  bench(
    "step",
    "Whole-step pointer",
    "A 200-step drive rounds a requested angle to the nearest 1.8° increment.",
    "Predict the final angle for a 22° command. Run the pointer and check the settled reading.",
    [
      {
        name: "Pointer",
        load: sketch(86, 20, 6, coral, [hole(-25, 0, 6), boss(29, 0, 10, 5)], "Ellipse"),
        eccentricity: 25,
        drive: { profile: "stepper", target: 22, rpm: 12, mass: 43 },
      },
    ],
    0,
  ),
  bench(
    "reverse",
    "Counter-rotating vanes",
    "Identical two-blade loads run on opposite DC polarities.",
    "Compare the signs of the two RPM readings. Reverse one throttle to synchronize direction.",
    [gold, mint].map((color, i) => ({
      name: i ? "Reverse vane" : "Forward vane",
      load: sketch(124, 30, 7, color, [boss(0, 0, 18, 7), hole(-40, 0, 12), hole(40, 0, 12)], "Ellipse"),
      drive: { power: i ? -40 : 40, mass: 90, rpm: 140 },
    })),
  ),
  bench(
    "stall",
    "Overloaded lift",
    "A weak DC drive tries to raise a weight mounted far from its axis.",
    "Watch the arm fall despite positive throttle. Increase stall torque to 0.3 N·m and run again.",
    [
      {
        name: "Weighted crank",
        load: sketch(74, 32, 7, blue, [hole(-25, 0, 6), boss(20, 0, 26, 22)]),
        eccentricity: 25,
        drive: { power: 70, mass: 350, torque: 0.04, rpm: 55 },
      },
    ],
  ),
  bench(
    "lunar",
    "Lunar drop",
    "A long perforated lever swings in lunar gravity at 1.62 m/s².",
    "Time the first downward swing, then repeat at 9.81 m/s². Which setting gives a longer period?",
    [
      {
        name: "Moon lever",
        load: sketch(86, 34, 7, ice, [
          crop(86),
          hole(-31, 0, 6),
          hole(-10, 0, 18),
          hole(11, 0, 12),
          hole(29, 0, 8),
        ]),
        eccentricity: 31,
        drive: { power: 0, damping: 0.03, mass: 160 },
      },
    ],
    1.62,
  ),
  bench(
    "reducer",
    "Reduction tradeoff",
    "Two DC output stages drive matching rotors with different speed and torque limits.",
    "Compare the initial acceleration of the high-torque output with the final speed of the faster output.",
    [violet, blue].map((color, i) => ({
      name: i ? "High speed" : "High torque",
      load: disk(100, 12, color, [hole(0, 0, 7), ...ring(3, 30, 29)]),
      drive: { torque: i ? 0.025 : 0.1, rpm: i ? 320 : 80, mass: 400, power: 85 },
    })),
  ),
];

// Each connection supplies the schematic wire and its corresponding routed
// copper. Coordinates are in millimetres, in the editor's top-left frame.
type Foot = [
  id: string,
  kind: string,
  name: string,
  x: number,
  y: number,
  rotation?: Placement["rotation"],
  value?: number,
];
type Route = [
  from: string,
  to: string,
  viaPoints?: [number, number][],
  layer?: "top" | "bottom",
  width?: number,
];
function pcb(
  key: string,
  title: string,
  summary: string,
  goal: string,
  w: number,
  h: number,
  volts: number,
  parts: Foot[],
  routes: Route[],
) {
  return example("PCB", key, title, summary, goal, (doc) => {
    const board: Board = { width: w, height: h, placements: {}, traces: [], vias: [] };
    const inventory: Foot[] = [["J1", "battery", volts + " V input", 5, h / 2, 90, volts], ...parts];
    for (const [id, kind, name, x, y, rotation = 0, value] of inventory) {
      board.placements[id] = { x, y, rotation };
      const item = body(id, kind, name, [(x - w / 2) * 4, 10, (y - h / 2) * 4]);
      item.scale = kind === "battery" || kind === "motor" ? 0.48 : 1;
      if (kind === "resistor") item.resistance = value;
      if (kind === "capacitor") item.capacitance = value;
      if (kind === "battery") item.supply = value;
      if (kind === "switch") item.closed = !!value;
      if (kind === "motor") item.motor = { ...defaultDrive(item), source: "circuit" };
      doc.items.push(item);
    }
    for (const [from, to, points = [], layer = "top", width = 0.55] of routes) {
      const color =
        from === "J1.+" || to === "J1.+"
          ? colors[0]
          : from === "J1.-" || to === "J1.-"
            ? colors[2]
            : colors[3];
      doc.links.push({ from, to, color });
      board.traces.push({ from, to, layer, width, bends: points.map(([x, y]) => ({ x, y })) });
    }
    return { ...doc, pcb: board };
  });
}
const resistor = (
  n: number,
  x: number,
  y: number,
  ohms: number,
  rotation: Placement["rotation"] = 0,
): Foot => ["R" + n, "resistor", "R" + n + " · " + ohms + " Ω", x, y, rotation, ohms];

const boards = [
  pcb(
    "pilot",
    "Power indicator",
    "Route 5 V through a 330 Ω resistor to a single LED on a narrow strip.",
    "Follow the top trace from J1 to the anode, then switch layers to find the return path. Check the LED current in Wire.",
    38,
    18,
    5,
    [resistor(1, 18, 6, 330), ["D1", "led", "Power LED", 32, 9, 90]],
    [
      [
        "J1.+",
        "R1.1",
        [
          [8, 7.73],
          [9.73, 6],
        ],
      ],
      [
        "R1.2",
        "D1.Anode",
        [
          [28, 6],
          [29.73, 7.73],
        ],
      ],
      [
        "D1.Cathode",
        "J1.-",
        [
          [28, 14.27],
          [9, 14.27],
        ],
        "bottom",
      ],
    ],
  ),
  pcb(
    "ladder",
    "Voltage ladder",
    "Three equal resistors divide a 6 V input into two reference voltages.",
    "Follow the folded path around R2. Probe each junction in Wire and identify the 4 V and 2 V taps.",
    36,
    28,
    6,
    [resistor(1, 20, 6, 1000), resistor(2, 20, 14, 1000, 180), resistor(3, 20, 22, 1000)],
    [
      [
        "J1.+",
        "R1.1",
        [
          [5, 9],
          [8, 6],
        ],
      ],
      [
        "R1.2",
        "R2.1",
        [
          [29, 6],
          [31, 8],
          [31, 12],
          [29, 14],
        ],
      ],
      [
        "R2.2",
        "R3.1",
        [
          [12, 14],
          [10, 16],
          [10, 20],
          [12, 22],
        ],
      ],
      [
        "R3.2",
        "J1.-",
        [
          [25.08, 25],
          [8, 25],
          [5, 22],
        ],
        "bottom",
      ],
    ],
  ),
  pcb(
    "charge",
    "RC delay strip",
    "A 10 kΩ resistor and 100 µF capacitor give a nominal time constant of one second.",
    "Check capacitor polarity on the board. Start a fresh run and estimate when C1 reaches 63% of the input voltage.",
    45,
    20,
    5,
    [resistor(1, 20, 6, 10000), ["C1", "capacitor", "C1 · 100 µF", 38, 10, 90, 100]],
    [
      [
        "J1.+",
        "R1.1",
        [
          [8, 8.73],
          [10.73, 6],
        ],
      ],
      [
        "R1.2",
        "C1.+",
        [
          [34, 6],
          [36.73, 8.73],
        ],
      ],
      [
        "C1.-",
        "J1.-",
        [
          [38, 14],
          [36, 16],
          [7, 16],
          [5, 14],
        ],
        "top",
        0.8,
      ],
    ],
  ),
  pcb(
    "series",
    "Series tail lights",
    "Two LEDs share one current limiter on a single top-layer loop.",
    "Follow the cathode of D1 to the anode of D2. Check whether both LEDs carry the same current.",
    52,
    19,
    7.4,
    [
      resistor(1, 19, 6, 270),
      ["D1", "led", "Left tail light", 34, 6],
      ["D2", "led", "Right tail light", 46, 9.5, 90],
    ],
    [
      [
        "J1.+",
        "R1.1",
        [
          [8, 8.23],
          [10.23, 6],
        ],
      ],
      ["R1.2", "D1.Anode"],
      [
        "D1.Cathode",
        "D2.Anode",
        [
          [41, 6],
          [43.23, 8.23],
        ],
      ],
      [
        "D2.Cathode",
        "J1.-",
        [
          [42, 14.77],
          [9, 14.77],
        ],
      ],
    ],
  ),
  pcb(
    "parallel",
    "Dual brightness panel",
    "Two branches share a 5 V rail. Each LED has its own current limiter.",
    "Compare currents through the 220 Ω and 680 Ω branches, then match the resistor values and retest.",
    44,
    27,
    5,
    [
      resistor(1, 22, 7, 220),
      resistor(2, 22, 20, 680),
      ["D1", "led", "Main lamp", 37, 7],
      ["D2", "led", "Dim lamp", 37, 20],
    ],
    [
      [
        "J1.+",
        "R1.1",
        [
          [9, 12.23],
          [14.23, 7],
        ],
      ],
      [
        "R1.1",
        "R2.1",
        [
          [13, 7],
          [13, 20],
        ],
      ],
      ["R1.2", "D1.Anode"],
      ["R2.2", "D2.Anode"],
      ["D1.Cathode", "D2.Cathode", [], "bottom"],
      [
        "D2.Cathode",
        "J1.-",
        [
          [34, 24.27],
          [10, 24.27],
          [5, 19.27],
        ],
        "bottom",
        0.8,
      ],
    ],
  ),
  pcb(
    "call",
    "Two-station call button",
    "Either of two parallel switches completes the path to a shared lamp.",
    "Open both switches in Wire, then close each in turn. Check which pads belong to the same input net.",
    53,
    28,
    5,
    [
      ["S1", "switch", "Front button", 15, 7, 0, 1],
      ["S2", "switch", "Rear button", 15, 21],
      resistor(1, 31, 14, 330),
      ["D1", "led", "Call light", 46, 14, 90],
    ],
    [
      ["J1.+", "S1.A", [[8, 12.73]]],
      [
        "S1.A",
        "S2.A",
        [
          [10, 10.73],
          [10, 17.27],
        ],
      ],
      [
        "S1.B",
        "S2.B",
        [
          [20, 10.73],
          [20, 17.27],
        ],
      ],
      ["S1.B", "R1.1", [[23.27, 14]]],
      [
        "R1.2",
        "D1.Anode",
        [
          [40, 14],
          [41.27, 12.73],
        ],
      ],
      [
        "D1.Cathode",
        "J1.-",
        [
          [46, 21],
          [42, 25],
          [9, 25],
          [5, 21],
        ],
        "bottom",
      ],
    ],
  ),
  pcb(
    "bleed",
    "Discharge monitor",
    "A switched input charges a capacitor while a parallel resistor slowly drains it.",
    "Charge C1 and open S1. Watch the voltage decay through the 10 kΩ bleeder resistor.",
    58,
    28,
    5,
    [
      ["S1", "switch", "Charge enable", 14, 9, 0, 1],
      resistor(1, 30, 9, 1000),
      ["C1", "capacitor", "C1 · 220 µF", 51, 14, 90, 220],
      resistor(2, 34, 22, 10000, 180),
    ],
    [
      ["J1.+", "S1.A", [[9, 12.73]]],
      ["S1.B", "R1.1"],
      [
        "R1.2",
        "C1.+",
        [
          [45, 9],
          [48.73, 12.73],
        ],
      ],
      [
        "C1.+",
        "R2.1",
        [
          [47, 12.73],
          [39.08, 20.65],
        ],
        "bottom",
      ],
      ["R2.2", "J1.-", [[11.73, 22]]],
      [
        "C1.-",
        "R2.2",
        [
          [51, 22],
          [47, 26],
          [32.92, 26],
        ],
        "bottom",
      ],
    ],
  ),
  pcb(
    "motor-board",
    "Motor power tap",
    "Wide copper feeds a DC motor. A separate branch lights a supply indicator.",
    "Trace the 1.4 mm motor supply path and the narrower LED branch. Compare their currents in Wire.",
    49,
    29,
    6,
    [
      resistor(1, 22, 6, 390),
      ["D1", "led", "Supply lamp", 41, 6],
      ["M1", "motor", "DC motor output", 41, 21, 90],
    ],
    [
      [
        "J1.+",
        "M1.M+",
        [
          [12, 13.23],
          [18.5, 19.73],
        ],
        "top",
        1.4,
      ],
      [
        "J1.-",
        "M1.M-",
        [
          [5, 21],
          [9, 25],
          [38.27, 25],
        ],
        "bottom",
        1.4,
      ],
      [
        "J1.+",
        "R1.1",
        [
          [5, 10],
          [9, 6],
        ],
      ],
      ["R1.2", "D1.Anode"],
      [
        "D1.Cathode",
        "M1.M-",
        [
          [46, 9.73],
          [46, 19.27],
          [43, 22.27],
        ],
        "bottom",
      ],
    ],
  ),
  pcb(
    "bridge",
    "Balanced bridge",
    "Four equal resistors form two parallel dividers with matching midpoint voltages.",
    "Compare R1.2 with R3.2 in Wire. Double R4 and calculate the new voltage difference.",
    54,
    27,
    5,
    [
      resistor(1, 19, 7, 1000),
      resistor(2, 39, 7, 1000),
      resistor(3, 19, 20, 1000),
      resistor(4, 39, 20, 1000),
    ],
    [
      ["J1.+", "R1.1", [[8.69, 12.23]]],
      [
        "R1.1",
        "R3.1",
        [
          [10, 10.92],
          [10, 16.08],
        ],
      ],
      ["R1.2", "R2.1"],
      ["R3.2", "R4.1"],
      [
        "R2.2",
        "R4.2",
        [
          [48, 10.92],
          [48, 16.08],
        ],
      ],
      [
        "R4.2",
        "J1.-",
        [
          [39.58, 24.5],
          [10, 24.5],
          [5, 19.5],
        ],
        "bottom",
      ],
    ],
  ),
  pcb(
    "oscillator",
    "555 pulse beacon",
    "A DIP-8 timer, two timing resistors and a capacitor pulse an LED without firmware.",
    "Find the connection between TRIG and THR under U1. Run the timer, then double C1 and compare the flash rates.",
    61,
    33,
    5,
    [
      ["U1", "ic", "NE555 timer", 26, 16],
      resistor(1, 41, 7, 10000),
      resistor(2, 54, 15, 47000, 90),
      ["C1", "capacitor", "C1 · 10 µF", 40, 23, 90, 10],
      resistor(3, 14, 20, 330, 90),
      ["D1", "led", "Pulse lamp", 7, 25, 180],
    ],
    [
      [
        "J1.+",
        "U1.VCC",
        [
          [5, 8],
          [10, 3],
          [25, 3],
          [29.81, 7.81],
        ],
      ],
      [
        "U1.VCC",
        "U1.RST",
        [
          [26, 12.19],
          [26, 19.81],
        ],
        "bottom",
      ],
      [
        "U1.VCC",
        "R1.1",
        [
          [29.81, 9.19],
          [32, 7],
        ],
      ],
      [
        "R1.2",
        "U1.DIS",
        [
          [42, 11.08],
          [38.35, 14.73],
        ],
      ],
      ["R1.2", "R2.1", [[51.08, 7]]],
      ["R2.2", "C1.+", [[52.35, 21.73]]],
      ["C1.+", "U1.THR", [[35.54, 17.27]]],
      ["U1.THR", "U1.TRIG", [[27, 14.73]]],
      ["U1.OUT", "R3.1", [[16.35, 17.27]]],
      ["R3.2", "D1.Anode"],
      [
        "D1.Cathode",
        "J1.-",
        [
          [2.5, 21.77],
          [2.5, 20.27],
        ],
        "bottom",
      ],
      [
        "J1.-",
        "U1.GND",
        [
          [9, 17.77],
          [14.58, 12.19],
        ],
        "bottom",
      ],
      [
        "D1.Cathode",
        "C1.-",
        [
          [10.73, 30],
          [34.27, 30],
        ],
        "bottom",
      ],
    ],
  ),
];
export const machines: Example[] = [...benches, ...parts, ...boards];
