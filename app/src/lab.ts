import { assembly, type V3 } from "./models";
import type { MeshData } from "./mesh";

export type Part = {
  kind: string;
  name: string;
  category: string;
  type: string;
  dims: string;
  specs: Record<string, string>;
  pins: string[];
  tip: string;
};
function part(
  kind: string,
  name: string,
  category: string,
  type: string,
  dims: string,
  volts: string,
  specs: Record<string, string>,
  pins: string,
  tip: string,
): Part {
  return {
    kind,
    name,
    category,
    type,
    dims,
    specs: { ...(volts ? { "Operating voltage": volts } : {}), ...specs },
    pins: pins ? pins.split(" ") : [],
    tip,
  };
}
export const parts = [
  part(
    "uno",
    "Arduino Uno",
    "Controllers",
    "Microcontroller",
    "68.6 × 53.4",
    "5 V",
    {
      "Digital I/O pins": "14",
      "Analog inputs": "6",
      "Flash memory": "32 KB",
      "Clock speed": "16 MHz",
    },
    "D13 GND 5V D12 D11 D10 D9 D8 D7 D6 D5 D4 D3 D2 D1 D0 A0 A1 A2 A3 A4 A5 3V3 VIN",
    "The Arduino Uno is the brain of your robot. It reads inputs from sensors and sends commands to motors and LEDs.",
  ),
  part(
    "esp",
    "ESP32",
    "Controllers",
    "Microcontroller",
    "51 × 28",
    "3.3 V",
    { "Digital I/O pins": "34", "Clock speed": "240 MHz", Connectivity: "Wi-Fi + BLE" },
    "3V3 GND EN GPIO2 GPIO4 GPIO5 GPIO12 GPIO14 GPIO16 GPIO32 GPIO33",
    "The ESP32 can connect your robot to Wi-Fi or Bluetooth. Use 3.3 V logic on its pins.",
  ),
  part(
    "pico",
    "Raspberry Pi Pico",
    "Controllers",
    "Microcontroller",
    "51 × 21",
    "3.3 V",
    { "Digital I/O pins": "26", "Clock speed": "133 MHz" },
    "GP0 GP1 GP2 GP3 GP4 GP5 GP6 GND 3V3",
    "The Pico runs MicroPython and C programs. Its GPIO pins let you read and control components.",
  ),
  part(
    "bread",
    "Breadboard",
    "Prototyping",
    "Solderless board",
    "83 × 37",
    "5 V",
    { "Tie points": "400", Pitch: "2.54 mm" },
    "+ - A1 A2 A3 A4 B1 B2 B3 B4",
    "Holes in a row are connected in groups of five. The long rails along the edges distribute power.",
  ),
  part(
    "sonar",
    "Ultrasonic",
    "Sensors",
    "HC-SR04 sensor",
    "45 × 20",
    "5 V",
    { Range: "2 – 400 cm", Frequency: "40 kHz" },
    "VCC TRIG ECHO GND",
    "This sensor measures the time an ultrasonic pulse takes to bounce back from an object.",
  ),
  part(
    "servo",
    "Servo Motor",
    "Actuators",
    "SG90 micro servo",
    "23 × 12 × 29",
    "5 V",
    { Rotation: "180°", Torque: "1.8 kg·cm" },
    "PWM 5V GND",
    "Send a pulse to the signal pin to set the position of a servo arm.",
  ),
  part(
    "motor",
    "DC Motor",
    "Actuators",
    "Geared motor",
    "70 × 22",
    "3 – 6 V",
    { Speed: "200 rpm", "Gear ratio": "1:48" },
    "M+ M-",
    "Reverse polarity to change direction. Use a motor driver instead of powering it directly from an I/O pin.",
  ),
  part(
    "led",
    "LED",
    "Basic parts",
    "Light-emitting diode",
    "5 × 8.6",
    "2 V",
    { "Forward current": "20 mA", Color: "Red", Wavelength: "625 nm" },
    "Anode Cathode",
    "Connect the anode to D13 and the cathode to GND. Use a series resistor. The rover’s starter LEDs have 220 Ω protection.",
  ),
  part(
    "resistor",
    "Resistor",
    "Basic parts",
    "Carbon film resistor",
    "6 × 2.3",
    "",
    { Resistance: "220 Ω", Tolerance: "±5%", Power: "0.25 W" },
    "1 2",
    "A resistor limits current. Place it in series with an LED to protect the diode.",
  ),
  part(
    "lidar",
    "LiDAR",
    "Sensors",
    "Laser scanner",
    "55 × 36",
    "5 V",
    { Range: "12 m", "Scan angle": "360°" },
    "5V GND TX RX",
    "LiDAR scans the space around your robot to build a distance map for navigation.",
  ),
  part(
    "wire",
    "Jumper Wires",
    "Prototyping",
    "Male jumper set",
    "100",
    "",
    { Pitch: "2.54 mm" },
    "A B",
    "Use flexible jumper wires to make temporary pin connections.",
  ),
  part(
    "ic",
    "Timer IC",
    "Basic parts",
    "NE555 timer",
    "10 × 6",
    "4.5 – 16 V",
    { Package: "DIP-8" },
    "GND TRIG OUT RST CTRL THR DIS VCC",
    "Configure the timer with resistors and a capacitor to generate pulses.",
  ),
  part(
    "camera",
    "Camera",
    "Sensors",
    "RGB camera",
    "25 × 24",
    "3.3 V",
    { Resolution: "5 MP", "Frame rate": "30 fps" },
    "3V3 GND SDA SCL",
    "A camera captures frames that your robot can use for object tracking.",
  ),
  part(
    "switch",
    "Push Switch",
    "Basic parts",
    "Tactile switch",
    "6 × 6",
    "5 V",
    { Current: "50 mA" },
    "A B",
    "A normally open switch connects its two pins when pressed.",
  ),
  part(
    "capacitor",
    "Capacitor",
    "Basic parts",
    "Electrolytic capacitor",
    "8 × 12",
    "16 V",
    { Capacitance: "330 µF" },
    "+ -",
    "Observe polarity. Charging and discharging depend on resistance and capacitance.",
  ),
  part(
    "driver",
    "TB6612FNG",
    "Actuators",
    "Dual H-bridge",
    "20.32 × 20.32",
    "5 V",
    { Channels: "2" },
    "VM VCC GND STBY PWMA AIN1 AIN2 AO1 AO2 PWMB BIN1 BIN2 BO1 BO2",
    "Connect VM to motor power and VCC to logic power. Share ground and drive STBY high. Use AIN1 and AIN2 for direction and PWMA for speed.",
  ),
  part(
    "battery",
    "Battery Pack",
    "Power",
    "Li-ion pack",
    "65 × 36",
    "7.4 V",
    { Capacity: "2200 mAh" },
    "+ -",
    "This rechargeable pack supplies power to the drive motors through a motor driver.",
  ),
  part(
    "wheel",
    "Robot Wheel",
    "Mechanical",
    "Rubber tire",
    "66 × 27",
    "",
    { Hub: "6 mm", Mass: "44 g" },
    "",
    "A high-grip tire transfers motor torque to the floor.",
  ),
  part(
    "chassis",
    "Chassis",
    "Mechanical",
    "Robot frame",
    "166 × 116",
    "",
    { Material: "Aluminum", Mass: "164 g" },
    "",
    "The chassis is the structural base of the robot. Use mounting holes to secure electronics.",
  ),
];
export const catalog = Object.fromEntries(parts.map((p) => [p.kind, p])) as Record<string, Part>;
catalog.hardware = part("hardware","Hardware model","Mechanical","3D reference","Variable","",{},"","Physical model for layout and mounting. Use the model library for contact labels and coordinates.");
catalog.custom = part(
  "custom",
  "Custom mesh",
  "Mechanical",
  "3D model",
  "Variable",
  "",
  {},
  "",
  "Use Model to edit the vertices and faces of this part.",
);
export const categories = ["All categories", ...new Set(parts.map((p) => p.category))];
export const languages = ["Arduino C++", "Python", "JavaScript", "C/C++"];
export const files = ["main.ino", "main.py", "main.js", "main.cpp"];
export const starter = [
  `// Warehouse Rover — status light
const int LED = 13;

void setup() {
  pinMode(LED, OUTPUT);
  Serial.begin(9600);
}

void loop() {
  digitalWrite(LED, HIGH);
  Serial.println("Rover online");
  delay(500);
  digitalWrite(LED, LOW);
  delay(500);
}`,
  `from machine import Pin
from time import sleep

led = Pin(13, Pin.OUT)
while True:
    led.on()
    print("Rover online")
    sleep(0.5)
    led.off()
    sleep(0.5)`,
  `const led = board.pin(13);
console.log("Rover online");
setInterval(() => {
  led.toggle();
}, 500);`,
  `#include <Arduino.h>

int main() {
  pinMode(13, OUTPUT);
  while (true) {
    digitalWrite(13, HIGH);
    delay(500);
    digitalWrite(13, LOW);
    delay(500);
  }
}`,
];
export interface Item {
  id: string;
  kind: string;
  sku?: string;
  name: string;
  pos: V3;
  rot: V3;
  scale: number;
  schematic?: Point;
  mesh?: MeshData;
}
type Variant = Part & { sku: string };
export const variants: Variant[] = parts.map((p) => ({ ...p, sku: p.kind.toUpperCase() + "-001" }));
// Sample E24 series, from 1 ohm to 9.1 megohms.
const e24 = [
  10, 11, 12, 13, 15, 16, 18, 20, 22, 24, 27, 30, 33, 36, 39, 43, 47, 51, 56, 62, 68, 75, 82, 91,
];
for (let decade = 0; decade < 7; decade++)
  for (const base of e24) {
    const ohms = (base * 10 ** decade) / 10;
    const value = ohms >= 1e6 ? ohms / 1e6 + " MΩ" : ohms >= 1e3 ? ohms / 1e3 + " kΩ" : ohms + " Ω";
    for (const [power, dims] of [
      ["0.125", "3.5 × 1.8"],
      ["0.25", "6 × 2.3"],
      ["0.5", "9 × 3.3"],
      ["1", "11 × 4.5"],
      ["2", "15 × 5"],
    ]) {
      for (const tolerance of [1, 2, 5]) {
        variants.push({
          ...catalog.resistor,
          sku: `R-${ohms}-${power}-${tolerance}`,
          name: `${value} · ${power} W · ${tolerance}%`,
          type: tolerance === 5 ? "Carbon film resistor" : "Metal film resistor",
          dims,
          specs: { Resistance: value, Tolerance: `±${tolerance}%`, Power: power + " W" },
        });
      }
    }
  }
for (const gauge of [22, 24, 26, 28])
  for (const length of [50, 100, 150, 200, 250, 300])
    for (const ends of ["M–M", "M–F", "F–F"]) {
      variants.push({
        ...catalog.wire,
        sku: `J-${gauge}-${length}-${ends}`,
        name: `Jumper ${ends} · ${length} mm · ${gauge} AWG`,
        dims: String(length),
        specs: { ...catalog.wire.specs, Contacts: ends, Gauge: gauge + " AWG" },
      });
    }
const bySku = new Map(variants.map((p) => [p.sku, p]));
export const component = (key: string) => bySku.get(key) ?? catalog[key];
export type Point = { x: number; y: number };
export type Link = { from: string; to: string; color: string; bend?: Point };
export interface Project {
  title: string;
  items: Item[];
  links: Link[];
  programs: string[];
  language: number;
  folder: string;
}
export const colors = ["#ff647c", "#fac454", "#49a5ff", "#5ce3ae", "#cc91ff", "#f29458"];
export const initialItems = Object.entries(assembly).map(([id, coords]) => {
  const kind = id.replace(/\d+$/, "");
  return {
    id,
    kind,
    name: catalog[kind].name + (id === kind ? "" : ` ${id.slice(-1)}`),
    ...(kind === "led" ? { seriesResistance: 220 } : {}),
    pos: coords.map((n) => +(n * 25).toFixed(2)) as V3,
    rot: [0, 0, 0] as V3,
    scale: 1,
  };
});
export const initialLinks = [
  "D13 led.Anode",
  "GND led.Cathode",
  "D12 led2.Anode",
  "GND led2.Cathode",
  "D11 led3.Anode",
  "GND led3.Cathode",
  "5V sonar.VCC",
  "D7 sonar.TRIG",
  "D8 sonar.ECHO",
  "GND sonar.GND",
  "5V lidar.5V",
  "GND lidar.GND",
  "5V bread.+",
  "GND bread.-",
].map((s, i) => {
  const [a, b] = s.split(" ");
  return { from: `uno.${a}`, to: b, color: colors[i % 6] };
});
export function project(title = "Warehouse Rover", template = "rover", folder = "Robotics"): Project {
  const items =
    template === "rover"
      ? initialItems
      : template === "empty"
        ? []
        : initialItems
            .filter((i) => ["uno", "bread"].includes(i.id))
            .map((i) => ({ ...i, pos: [i.id === "uno" ? 47 : -47, 0, 0] as V3 }));
  return {
    title,
    items: structuredClone(items),
    links: template === "rover" ? structuredClone(initialLinks) : [],
    programs: [...starter],
    language: 0,
    folder,
  };
}
export type Mode = "Build" | "Model" | "Wire" | "Code" | "Simulate" | "CAD" | "PCB" | "Robotics Lab";
export type Dialog =
  | "Projects"
  | "New project"
  | "Components"
  | "Examples"
  | "Models"
  | "Challenges"
  | "Import"
  | "Export"
  | "Share"
  | "Settings"
  | "Help"
  | "Account"
  | "Assistant"
  | "Learn"
  | null;
export type Player = "ready" | "running" | "paused";
export const invalid = (l: Link) => {
  const pins = [l.from.split(".")[1], l.to.split(".")[1]];
  return (
    (pins.some((p) => ["GND", "-"].includes(p)) &&
      pins.some((p) => ["5V", "3V3", "VCC", "+", "VIN", "Anode"].includes(p))) ||
    (pins.includes("5V") && pins.includes("Cathode"))
  );
};
export const partImage = (kind: string) =>
  `/parts/${({ custom: "chassis", hardware:"ic" } as Record<string, string>)[kind] || kind}.webp`;
export const desc = (doc: Project, pin: string) => {
  const [id, p] = pin.split(".");
  return `${doc.items.find((a) => a.id === id)?.name} · ${p}`;
};
export const time = (n: number) => new Date(n * 1000).toISOString().slice(11, 19);
export function programInfo(doc: Project) {
  return { error: doc.programs[doc.language]?.trim() || doc.firmware ? null : "Program is empty" };
}
