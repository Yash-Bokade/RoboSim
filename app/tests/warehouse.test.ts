import test from "node:test";
import assert from "node:assert/strict";
import { emptyFrame } from "../src/live";
import {
  advance,
  wheelInputs,
  assertWarehouse,
  cast,
  contact,
  createWorld,
  HZ,
  metricsCsv,
  RADIUS,
} from "../src/learning/warehouse";
import { Trainer } from "../src/learning/training";
import {
  barriers,
  delivery,
  distance,
  id,
  METRES,
  pathfind,
  pickup,
  settings,
  starts,
} from "../src/learning/floor";
import type { Project } from "../src/lab";

const standard = barriers(settings());
const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-8, a + " ≈ " + b);

test("A* routes around walls and refuses unreachable targets", () => {
  const start = id(0, 0),
    goal = id(4, 0),
    solid = new Set([id(1, 0), id(1, 1)]);
  const route = pathfind(start, goal, solid);
  assert.equal(route.length, 9);
  route.forEach((c, i) => {
    if (i) assert.equal(distance(c, route[i - 1]), 1);
    assert.equal(solid.has(c), false);
  });
  solid.add(id(0, 1));
  assert.deepEqual(pathfind(start, goal, solid), []);
  assert.deepEqual(pathfind(start, start, solid), [start]);
});

test("six A* rovers reserve space, collect and deliver without intersecting", () => {
  const world = createWorld(standard, 6);
  const goals = new Set<string>();
  for (let i = 0; i < 25 * HZ; i++) {
    for (const milestone of advance(world, 1 / HZ)) goals.add(milestone);
    for (const a of world.robots) {
      assert.ok(!contact(standard, a.x, a.y));
      for (const b of world.robots)
        if (a !== b) assert.ok(Math.hypot(a.x - b.x, a.y - b.y) > 2 * RADIUS);
    }
  }
  assert.deepEqual([...goals], ["pickup", "delivery", "fleet"]);
  for (const r of world.robots) assert.ok(r.delivered >= 1);
  assert.equal(metricsCsv(world).trim().split("\r\n").length, 7);
});

test("multi-rate integration keeps position and telemetry stable", () => {
  const a = createWorld(standard),
    b = createWorld(standard);
  advance(a, 3);
  for (let i = 0; i < 180; i++) advance(b, 1 / 60);
  assert.deepEqual(a.robots, b.robots);
  near(a.robots[0].travelled, (3 * METRES * HZ) / 16);
  advance(a, 0);
  advance(a, -1);
  assert.equal(a.tick, 3 * HZ);
});

test("motor shaft speed and direction control one shared axle or two independent wheels", () => {
  const frame = emptyFrame();
  const doc = {
    items: [
      { id: "a", kind: "motor" },
      { id: "wheel", kind: "wheel", scale: 1.5 },
    ],
  } as Project;
  const shafts = new Map([
    ["a", { omega: 10, shaft: { drive: { source: "circuit", loadId: "wheel" } } }],
    ["b", { omega: -5, shaft: { drive: { source: "manual" } } }],
  ]);
  const shared = wheelInputs(doc, frame, { shafts });
  near(shared.left, 0.495);
  near(shared.right, 0.495);
  doc.items.push({ ...doc.items[0], id: "b" });
  const separate = wheelInputs(doc, frame, { shafts });
  near(separate.left, 0.495);
  near(separate.right, -0.165);
  shafts.get("a")!.omega = 100;
  near(wheelInputs(doc, frame, { shafts }).left, 0.8);
  frame.motors.a = 6;
  near(wheelInputs(doc, frame).left, (0.033 * 200 * Math.PI) / 30);
});

test("wheel velocities drive, spin, reverse and collide", () => {
  const wall = new Set([id(2, 8)]);
  const w = createWorld(wall, 1, "motors"),
    r = w.robots[0];
  advance(w, 0.25, 0.8, 0.8);
  near(r.travelled, (0.8 * 12) / HZ);
  advance(w, 2, 0.8, 0.8);
  assert.equal(r.collisions, 1);
  assert.ok(r.blocked && r.y >= 9 + RADIUS);
  assert.equal(r.speed, 0);
  advance(w, 1, -0.8, -0.8);
  assert.equal(r.collisions, 2);
  assert.ok(r.y <= 12 - RADIUS);
  const x = r.x,
    y = r.y,
    yaw = r.yaw;
  advance(w, 0.1, 0.4, -0.4);
  near(x, r.x);
  near(y, r.y);
  assert.ok(yaw < r.yaw);
});

test("range rays terminate on the nearest shelf, wall or rover", () => {
  const w = createWorld(standard, 2);
  const r = w.robots[0];
  near(cast(w, r, -Math.PI / 2).range, 10.5);
  near(cast(w, r, 0).range, 17.5);
  w.blocked.add(id(2, 8));
  const hit = cast(w, r, r.yaw);
  near(hit.range, 1.5);
  assert.equal(hit.kind, "shelf");
  w.robots[1].x = 2.5;
  w.robots[1].y = 9.5;
  const other = cast(w, r, r.yaw);
  near(other.range, 1 - RADIUS);
  assert.equal(other.kind, "rover");
});

test("training, saving, reloading and greedy replay use the same learned table", () => {
  const trainer = new Trainer(standard);
  assert.equal(trainer.evaluate(), null);
  trainer.train(120, 0.35);
  const saved = JSON.parse(JSON.stringify(trainer.snapshot()));
  const resumed = new Trainer(standard, saved);
  resumed.train(120, 0.35);
  trainer.train(120, 0.35);
  assert.deepEqual(resumed.snapshot(), trainer.snapshot());
  assert.ok(resumed.wins > 150);
  const policy = resumed.evaluate();
  assert.ok(policy && policy[0] === starts[0] && policy.includes(pickup) && policy.at(-1) === delivery);
  const replay = createWorld(standard, 1, "policy", policy);
  const goals = advance(replay, 60);
  assert.ok(replay.complete);
  assert.ok(goals.has("trained"));
  assert.equal(replay.robots[0].delivered, 1);
  const ticks = replay.tick;
  advance(replay, 9);
  assert.equal(replay.tick, ticks);
});

test("custom map barriers can block both A* and the learned policy", () => {
  const walls = barriers(settings({ obstacles: [id(1, 10), id(3, 10), id(2, 9), id(2, 11)] }));
  const w = createWorld(walls);
  assert.deepEqual([...advance(w, 15)], []);
  assert.ok(w.robots[0].waiting);
  const learner = new Trainer(walls);
  learner.train(200, 0.4);
  assert.equal(learner.wins, 0);
  assert.equal(learner.evaluate(), null);
});

test("import validation protects spawning locations, map and saved training", () => {
  const config = settings();
  const snapshot = new Trainer(standard).snapshot();
  const validate = (warehouse: unknown) => assertWarehouse({ warehouse } as Project);
  validate(undefined);
  validate(config);
  validate({ ...config, snapshot });
  for (const bad of [
    { obstacles: [pickup] },
    { obstacles: [delivery] },
    { obstacles: [starts[2]] },
    { obstacles: [0, 0] },
    { obstacles: [-1] },
    { obstacles: [240] },
    { rate: NaN },
    { speed: 0 },
    { robots: 7 },
    { environment: "unknown" },
    { snapshot: { ...snapshot, q: ["bad"] } },
    { snapshot: { ...snapshot, seed: 1.5 } },
  ])
    assert.throws(() => validate({ ...config, ...bad }), /Invalid warehouse/);
});
