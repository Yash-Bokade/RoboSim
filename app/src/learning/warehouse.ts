import {
  COLS,
  ROWS,
  METRES,
  starts,
  delivery,
  pickup,
  pathfind,
  col,
  row,
  id,
  settings,
  type Settings,
} from "./floor";
import { validSnapshot } from "./training";
import { massProperties } from "../physics/mass";
import type { Project } from "../lab";
import type { SignalFrame } from "../live";

declare module "../lab" {
  interface Project {
    warehouse?: Settings;
  }
}

export function assertWarehouse(doc: Project) {
  const data = doc.warehouse;
  if (data === undefined) return;
  const expected = settings(data);
  if (
    !data ||
    !Array.isArray(data.obstacles) ||
    expected.obstacles.length !== data.obstacles.length ||
    data.environment !== expected.environment ||
    data.speed !== expected.speed ||
    data.robots !== expected.robots ||
    data.rate !== expected.rate ||
    (data.drive !== undefined && data.drive !== expected.drive) ||
    (data.snapshot !== undefined && !validSnapshot(data.snapshot))
  ) {
    throw new Error("Invalid warehouse map or training data");
  }
}

export type Pose = { x: number; y: number; yaw: number };
export type Rover = Pose & {
  cell: number;
  route: number[];
  carrying: boolean;
  delivered: number;
  travelled: number;
  collisions: number;
  blocked: boolean;
  speed: number;
  waiting: boolean;
};
export type Control = "planner" | "motors" | "policy";
export type Milestone = "pickup" | "delivery" | "fleet" | "trained";
export type World = {
  blocked: Set<number>;
  robots: Rover[];
  tick: number;
  fraction: number;
  control: Control;
  policy: number[];
  complete: boolean;
};
export const RADIUS = 0.37;
export const HZ = 50;
const PER_CELL = 16;
const clamp = (x: number, max: number) => Math.min(max, Math.max(-max, x));

/** Reserve both ends of each planned move. A waiting robot retries next tick. */
function plan(world: World) {
  const occupied = new Set(world.robots.map((r) => r.cell));
  const order = Math.floor(world.tick / PER_CELL) % world.robots.length;
  for (let j = 0; j < world.robots.length; j++) {
    const r = world.robots[(order + j) % world.robots.length];
    const target = r.carrying ? delivery : pickup;
    const avoid = new Set([...world.blocked, ...occupied]);
    avoid.delete(r.cell);
    // A queue may form near the goal even if another robot occupies it.
    avoid.delete(target);
    const path = pathfind(r.cell, target, avoid);
    r.waiting = path.length < 2 || occupied.has(path[1]);
    r.route = r.waiting ? [r.cell] : path;
    if (!r.waiting) occupied.add(path[1]);
  }
}

export function createWorld(
  blocked: Set<number>,
  count = 1,
  control: Control = "planner",
  policy: number[] = [],
): World {
  const world: World = {
    blocked,
    robots: starts.slice(0, control === "planner" ? count : 1).map((cell) => ({
      x: col(cell) + 0.5,
      y: row(cell) + 0.5,
      yaw: -Math.PI / 2,
      cell,
      route: [],
      carrying: false,
      delivered: 0,
      travelled: 0,
      collisions: 0,
      blocked: false,
      speed: 0,
      waiting: false,
    })),
    tick: 0,
    fraction: 0,
    control,
    policy,
    complete: false,
  };
  if (control === "planner") plan(world);
  if (control === "policy") world.robots[0].route = policy;
  return world;
}

/** Circle vs. axis-aligned occupied cells. Each integration step travels under 0.07 cells. */
export function contact(blocked: Set<number>, x: number, y: number) {
  if (x < RADIUS || x > COLS - RADIUS || y < RADIUS || y > ROWS - RADIUS) return true;
  for (let i = Math.floor(x - RADIUS); i <= Math.floor(x + RADIUS); i++)
    for (let j = Math.floor(y - RADIUS); j <= Math.floor(y + RADIUS); j++) {
      if (!blocked.has(id(i, j))) continue;
      const dx = Math.max(i - x, 0, x - i - 1),
        dy = Math.max(j - y, 0, y - j - 1);
      if (dx * dx + dy * dy < RADIUS * RADIUS) return true;
    }
  return false;
}

export type Drivetrain = {
  shafts: ReadonlyMap<
    string,
    {
      omega: number;
      shaft: { drive: { source: string; loadId?: string } };
    }
  >;
};

/** Couple the first two motor shafts to left and right wheels. A single
 * shaft drives a shared axle. Bare shafts use the standard 66 mm tire. */
export function wheelInputs(doc: Project, frame: SignalFrame, mechanics?: Drivetrain) {
  const axles = doc.items
    .filter((item) => item.kind === "motor")
    .slice(0, 2)
    .map((item) => {
      const state = mechanics?.shafts.get(item.id);
      const volts = frame.motors[item.id] ?? 0;
      const wheel = doc.items.find((i) => i.id === state?.shaft.drive.loadId && i.kind === "wheel");
      // Z spans a diameter for both X-axle and Y-axle catalog wheels.
      const radius = wheel ? massProperties(wheel).bounds.max.z * 0.001 * wheel.scale : 0.033;
      // Standalone views without the shaft solver use a nominal 200 rpm at 6 V.
      const omega = state?.omega ?? (mechanics ? 0 : ((volts / 6) * 200 * Math.PI) / 30);
      const source = state?.shaft.drive.source ?? "circuit";
      return {
        name: item.name,
        source,
        volts,
        speed: clamp(omega * radius, 0.8),
        rpm: (omega * 30) / Math.PI,
      };
    });
  const left = axles[0]?.speed ?? 0;
  return { axles, left, right: axles[1]?.speed ?? left };
}

/** Exact constant-velocity arc over one step using a 12.3 cm track width.
 * The rover model limits tire speed to 0.8 m/s to bound contact resolution. */
function drive(world: World, r: Rover, left: number, right: number) {
  const l = clamp(left, 0.8),
    v = clamp(right, 0.8);
  const turn = (l - v) / 0.123 / HZ,
    heading = r.yaw + turn / 2;
  const sinc = turn === 0 ? 1 : Math.sin(turn / 2) / (turn / 2);
  const move = (((l + v) * 0.5) / METRES / HZ) * sinc;
  const x = r.x + Math.cos(heading) * move,
    y = r.y + Math.sin(heading) * move;
  r.yaw = (r.yaw + turn) % (2 * Math.PI);
  const hit = contact(world.blocked, x, y);
  if (hit && !r.blocked) r.collisions++;
  r.blocked = hit;
  if (!hit) {
    r.x = x;
    r.y = y;
    r.cell = id(Math.floor(x), Math.floor(y));
  }
}

function advanceRoute(world: World, r: Rover) {
  if (r.route.length < 2) return;
  const [from, to] = r.route;
  const dx = col(to) - col(from),
    dy = row(to) - row(from);
  const fraction = ((world.tick % PER_CELL) + 1) / PER_CELL;
  r.x = col(from) + 0.5 + dx * fraction;
  r.y = row(from) + 0.5 + dy * fraction;
  r.yaw = Math.atan2(dy, dx);
  if (fraction === 1) {
    r.cell = to;
    r.route = r.route.slice(1);
  }
}

export function advance(world: World, dt: number, left = 0, right = 0): Set<Milestone> {
  const events = new Set<Milestone>();
  if (world.complete || !Number.isFinite(dt) || dt <= 0) return events;
  world.fraction += dt * HZ;
  while (world.fraction >= 1 - 1e-9 && !world.complete) {
    world.fraction -= 1;
    for (const r of world.robots) {
      const { x, y } = r;
      if (world.control === "motors") drive(world, r, left, right);
      else advanceRoute(world, r);
      const moved = Math.hypot(r.x - x, r.y - y) * METRES;
      r.travelled += moved;
      r.speed = moved * HZ;
      if (!r.carrying && r.cell === pickup) {
        r.carrying = true;
        events.add("pickup");
      } else if (r.carrying && r.cell === delivery) {
        r.carrying = false;
        r.delivered++;
        events.add("delivery");
        if (world.robots.filter((a) => a.delivered > 0).length >= 2) events.add("fleet");
        if (world.control === "policy") {
          events.add("trained");
          world.complete = true;
          r.speed = 0;
        }
      }
    }
    world.tick++;
    if (world.control === "planner" && world.tick % PER_CELL === 0) plan(world);
  }
  return events;
}

type Surface = "wall" | "shelf" | "rover";
/** Traverse grid boundaries until a solid surface is hit, then clip against nearer robots. */
export function cast(world: World, pose: Pose, angle: number) {
  const vx = Math.cos(angle),
    vy = Math.sin(angle);
  const sx = vx < 0 ? -1 : 1,
    sy = vy < 0 ? -1 : 1;
  let i = Math.floor(pose.x),
    j = Math.floor(pose.y);
  const stepX = Math.abs(1 / vx),
    stepY = Math.abs(1 / vy);
  let dx = stepX * (sx === 1 ? i + 1 - pose.x : pose.x - i);
  let dy = stepY * (sy === 1 ? j + 1 - pose.y : pose.y - j);
  let range = Infinity,
    kind: Surface = "wall",
    side = false;
  while (true) {
    side = dx < dy;
    if (side) {
      range = dx;
      i += sx;
      dx += stepX;
    } else {
      range = dy;
      j += sy;
      dy += stepY;
    }
    if (i < 0 || j < 0 || i >= COLS || j >= ROWS) break;
    if (world.blocked.has(id(i, j))) {
      kind = "shelf";
      break;
    }
  }
  for (const other of world.robots) {
    if (other === pose) continue;
    const x = other.x - pose.x,
      y = other.y - pose.y;
    const dot = x * vx + y * vy;
    const squared = RADIUS ** 2 - (x * vy - y * vx) ** 2;
    if (squared >= 0 && dot > 0) {
      const d = dot - Math.sqrt(squared);
      if (d < range) {
        range = d;
        kind = "rover";
      }
    }
  }
  const x = pose.x + range * vx,
    y = pose.y + range * vy;
  return { x, y, range, kind, side };
}

/** A snapshot of actual simulation measurements, one row per rover. */
export function metricsCsv(world: World): string {
  const header = "robot,time_s,x_m,y_m,yaw_deg,speed_m_s,travel_m,range_m,collisions,carrying,delivered";
  const rows = world.robots.map((r, i) => {
    const values = [
      world.tick / HZ,
      r.x * METRES,
      r.y * METRES,
      ((r.yaw * 180) / Math.PI + 360) % 360,
      r.speed,
      r.travelled,
      cast(world, r, r.yaw).range * METRES,
    ];
    return [
      i + 1,
      ...values.map((n) => n.toFixed(4)),
      r.collisions,
      Number(r.carrying),
      r.delivered,
    ].join(",");
  });
  return [header, ...rows, ""].join("\r\n");
}
