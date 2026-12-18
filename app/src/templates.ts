import { project, colors, catalog, type Item, type Project } from "./lab";
import { attach, normalizeMechanics } from "./physics/shaft";
import { primitive } from "./mesh";
export const templates = [
  "Warehouse Rover",
  "LED Starter",
  "Blank project",
  "Motor pendulum",
  "Wired drive",
  "Obstacle stop",
];
export function makeProject(index: number, title = templates[index], folder = "Robotics"): Project {
  if (index < 3) return project(title, ["rover", "starter", "empty"][index], folder);
  let doc = project(title, "empty", folder);
  function place(kind: string, pos: Item["pos"], id = kind): Item {
    const part: Item = { kind, id, name: catalog[kind].name, pos, rot: [0, 0, 0], scale: 1 };
    doc.items.push(part);
    return part;
  }
  if (index === 5) {
    place("chassis", [0, 0, 0]);
    place("uno", [23, 66, 0]);
    place("battery", [-40, 61, -17]).supply = 6;
    place("sonar", [0, 76, 66]);
    place("driver", [-42, 67, 34]);
    for (const [side, dir] of [
      ["left", -1],
      ["right", 1],
    ] as const) {
      const motor = place("motor", [dir * 39, 29, 10], side);
      motor.name = side === "left" ? "Left motor" : "Right motor";
      motor.rot = [0, 90 * dir, 0];
      const wheel = place("wheel", [dir * 67, 29, 0], side + "Tire");
      wheel.name = side === "left" ? "Left wheel" : "Right wheel";
      wheel.scale = 0.9;
    }
    doc = attach(attach(doc, "left", "leftTire"), "right", "rightTire");
    for (const item of doc.items) if (item.motor) item.motor.source = "circuit";
    const pairs = [
      "battery.+ driver.VM",
      "battery.- driver.GND",
      "uno.GND driver.GND",
      "uno.5V driver.VCC",
      "uno.D4 driver.STBY",
      "uno.D5 driver.PWMA",
      "uno.D6 driver.PWMB",
      "uno.D7 driver.AIN1",
      "uno.D8 driver.AIN2",
      "uno.D9 driver.BIN1",
      "uno.D10 driver.BIN2",
      "left.M+ driver.AO1",
      "left.M- driver.AO2",
      "right.M+ driver.BO1",
      "right.M- driver.BO2",
      "uno.5V sonar.VCC",
      "uno.GND sonar.GND",
      "uno.D2 sonar.TRIG",
      "uno.D3 sonar.ECHO",
    ];
    doc.links = pairs.map((pair, i) => {
      const [from, to] = pair.split(" ");
      return { from, to, color: colors[i % colors.length] };
    });
    doc.warehouse = {
      environment: "Open floor",
      obstacles: [122],
      robots: 1,
      rate: 0.35,
      speed: 1,
      drive: "motors",
    };
    doc.language = 2;
    doc.programs = [obstacleSketch, obstaclePython, obstacleJS, obstacleSketch];
    return doc;
  }
  place("motor", index === 3 ? [-22, 80, 0] : [68, 38, -24]);
  if (index === 3) {
    const weight = place("custom", [0, 0, 0], "weight");
    weight.name = "Offset mass";
    weight.mesh = primitive("Cube", "#f7ad62");
    weight.scale = 0.41;
    doc = attach(doc, "motor", "weight");
    const drive = doc.items[0].motor!;
    drive.offset = [42, 0, 14];
    drive.power = 0;
    drive.mass = 85;
    drive.damping = 0.45;
    return normalizeMechanics({ ...doc, gravity: 9.81 });
  }
  place("wheel", [0, 0, 0]);
  place("uno", [-56, 6, 26]);
  place("battery", [-55, 6, -43]).supply = 6;
  place("driver", [4, 9, 9]);
  doc = attach(doc, "motor", "wheel");
  doc.items[0].motor!.source = "circuit";
  doc.links = [
    "battery.+ VM",
    "battery.- GND",
    "uno.GND GND",
    "uno.5V VCC",
    "uno.5V STBY",
    "uno.D13 PWMA",
    "uno.5V AIN1",
    "uno.GND AIN2",
    "motor.M+ AO1",
    "motor.M- AO2",
  ].map((s, i) => {
    const [from, pin] = s.split(" ");
    return { from, to: "driver." + pin, color: colors[i % colors.length] };
  });
  doc.programs[0] = doc.programs[0]
    .replace("Rover online", "Drive powered")
    .replace("status light", "motor enable");
  return doc;
}

// The sensor is sampled by the virtual controller in Simulate. Low duty
// near the obstacle limits overshoot when the frame rate drops.
const obstacleJS = `// Open Simulate and press Run. Stop at 20 cm.
for (const pin of [4,7,9]) digitalWrite(pin,HIGH);
for (const pin of [8,10]) digitalWrite(pin,LOW);

setInterval(() => {
  digitalWrite(2,HIGH);
  digitalWrite(2,LOW);
  const metres = pulseIn(3,HIGH) * 0.0001715;
  const duty = metres <= 0.20 ? 0 : metres < 0.40 ? 25 : 145;
  analogWrite(5,duty);
  analogWrite(6,duty);
  console.log(metres > 0 ? metres.toFixed(3) : "No echo. Stopped.");
}, 50);`;
const obstaclePython = `# Open Simulate and press Run. Stop at 20 cm.
from machine import Pin, PWM, time_pulse_us
import time

for n in [4,7,9]:
    Pin(n,Pin.OUT).on()
for n in [8,10]:
    Pin(n,Pin.OUT).off()
left = PWM(Pin(5,Pin.OUT))
right = PWM(Pin(6,Pin.OUT))
trigger = Pin(2,Pin.OUT)
echo = Pin(3,Pin.IN)
while True:
    trigger.on()
    time.sleep_us(10)
    trigger.off()
    metres = time_pulse_us(echo,1) * 0.0001715
    duty = 0 if metres <= 0.20 else 25 if metres < 0.40 else 145
    left.duty_u16(duty * 257)
    right.duty_u16(duty * 257)
    print(round(metres,3) if metres > 0 else "No echo. Stopped.")
    time.sleep_ms(50)`;
const obstacleSketch = `// Open Simulate and press Run. Stop at 20 cm.
void setup() {
  Serial.begin(9600);
  pinMode(2, OUTPUT);
  pinMode(3, INPUT);
  for (int p=4; p<=10; p++) pinMode(p, OUTPUT);
  digitalWrite(4, HIGH);
  digitalWrite(7, HIGH);
  digitalWrite(8, LOW);
  digitalWrite(9, HIGH);
  digitalWrite(10, LOW);
}
void loop() {
  digitalWrite(2, HIGH);
  delayMicroseconds(10);
  digitalWrite(2, LOW);
  float metres = pulseIn(3, HIGH) * 0.0001715;
  int duty = metres <= 0.20 ? 0 : metres < 0.40 ? 25 : 145;
  analogWrite(5, duty);
  analogWrite(6, duty);
  if (metres > 0) Serial.println(metres);
  else Serial.println("No echo. Stopped.");
  delay(50);
}`;
