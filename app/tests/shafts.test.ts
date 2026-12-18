import test from "node:test";
import assert from "node:assert/strict";
import { Vector3 } from "three";
import { project, type Item, type Project } from "../src/lab";
import { emptyFrame } from "../src/live";
import { primitive } from "../src/mesh";
import { solve } from "../src/circuits";
import { couplersAtRest } from "../src/physics/coupler";
import { massProperties, radiusSquared } from "../src/physics/mass";
import {
  attach, defaultDrive, detach, driveOf, normalizeMechanics, poseAt, radians, shaft,
} from "../src/physics/shaft";
import {
  advance, command, gravityTorque, motorTorque, prepare, simulate, speedRPM,
} from "../src/physics/motion";

const near = (n: number, expected: number, epsilon = 1e-9) =>
  assert.ok(Math.abs(n-expected) < epsilon, `${n} ≠ ${expected} ± ${epsilon}`);
const item = (kind: string): Item => ({
  id:kind, name:kind, kind, pos:[0,0,0], rot:[0,0,0], scale:1,
});
const cube = (): Item => ({...item("custom"),mesh:primitive("Cube")});
function fixture(load = cube(), kind = "motor"): Project {
  const doc = project("Shaft lab","empty");
  doc.items = [item(kind),load];
  return attach(doc,kind,load.id);
}
function pendulum() {
  const doc = fixture();
  const [motor,load] = doc.items;
  const d = motor.motor!;
  d.mass = 100;
  d.power = 0;
  d.damping = 0;
  d.offset = [40,0,30];
  return {doc,motor,load,d};
}
const rest = {angle:0,omega:0};

test("solid centroid and full covariance agree with analytic box and tetrahedron", () => {
  const box = cube();
  box.mesh!.vertices.forEach(v => { v[0] += 1000; v[1] -= 12; });
  const props = massProperties(box);
  assert.equal(props.model,"solid");
  near(props.center.x,1000);
  near(props.center.y,-12);
  near(radiusSquared(props,new Vector3(0,0,1)),50**2 / 6);
  const body = cube();
  body.mesh = {
    vertices:[[0,0,0],[40,0,0],[0,20,0],[0,0,8]],
    faces:[[0,2,1],[0,1,3],[0,3,2],[1,2,3]], color:"#ffffff",
  };
  const p = massProperties(body);
  assert.equal(p.model,"solid");
  near(p.center.x,10); near(p.center.y,5); near(p.center.z,2);
  near(p.covariance[0],60); near(p.covariance[3],-10);
  const [m,l] = fixture(body).items;
  const s = shaft(m,l);
  // The bounding box center is not the center of gravity.
  near(s.centerArm.x,-10); near(s.centerArm.y,-5);
  near(gravityTorque(s,0),.05 * 9.81 * .01);
});

test("seams weld by position, open meshes use area-weighted shell inertia", () => {
  const body = cube();
  const {vertices,faces} = body.mesh!;
  body.mesh!.vertices = [];
  body.mesh!.faces = faces.map(face => face.map(index => body.mesh!.vertices.push(vertices[index])-1));
  assert.equal(massProperties(body).model,"solid");
  body.mesh = primitive("Plane");
  const shell = massProperties(body);
  assert.equal(shell.model,"surface");
  near(radiusSquared(shell,new Vector3(0,1,0)),50**2/6);
});

test("parallel axis, mm/g conversion, gravity sign and world rotation", () => {
  const {motor,load,d} = pendulum();
  const s = shaft(motor,load);
  near(s.inertia,2e-6 + .1 * (.04**2 + .05**2/6));
  near(gravityTorque(s,0),-.1*9.81*.04);
  near(gravityTorque(s,Math.PI/2),0);
  near(gravityTorque(s,Math.PI),.1*9.81*.04);
  const p = poseAt(s,-Math.PI/2);
  near(p.center.y,s.pivot.y-40);
  near(p.center.x,s.pivot.x);
  d.com[0] = -40;
  near(gravityTorque(shaft(motor,load),0),0);
  d.com[0] = 0;
  motor.rot[0] = 90;
  const vertical = shaft(motor,load);
  near(gravityTorque(vertical,.3),0);
  near(gravityTorque(vertical,3.7),0);
  near(gravityTorque(shaft(motor,load,0),0),0);
});

test("passive pendulum conserves energy, friction settles downward and zero-g coasts", () => {
  const {motor,load,d} = pendulum();
  const s = shaft(motor,load);
  const cmd = command(d);
  let x = rest;
  for (let i=0;i<300;i++) {
    x = advance(s,x,cmd,1/60);
    const deltaPE = .1*9.81*(poseAt(s,x.angle).center.y-s.pivot.y)/1000;
    near(.5*s.inertia*x.omega*x.omega + deltaPE,0,4e-6);
  }
  d.damping = 2;
  x = advance(shaft(motor,load),rest,cmd,3);
  near(x.angle,-Math.PI/2,.001);
  d.damping = 0;
  x = advance(shaft(motor,load,0),{angle:1,omega:3},cmd,1);
  near(x.angle,4); near(x.omega,3);
});

test("DC torque responds to mass, reverse drive, stall, damping and overspeed", () => {
  const {motor,load,d} = pendulum();
  d.power = 100;
  const light = shaft(motor,load,0);
  const forward = command(d);
  near(motorTorque(light,rest,forward),.12);
  const speed = advance(light,rest,forward,.4);
  near(speedRPM(speed.omega),200,.1);
  assert.ok(motorTorque(light,{angle:0,omega:100},forward)<0);
  d.mass *= 10;
  const heavy = shaft(motor,load,0);
  const fast = advance(light,rest,forward,.01);
  const slow = advance(heavy,rest,forward,.01);
  assert.ok(fast.omega > 5*slow.omega);
  const overloaded = advance(shaft(motor,load),rest,forward,.01);
  assert.ok(overloaded.omega < 0);
  d.power = -100;
  assert.ok(advance(heavy,rest,command(d),.01).omega < 0);
});

test("servo follows a command, stepper quantizes to 1.8°, servo stops retain load", () => {
  const [motor,load] = fixture(cube(),"servo").items;
  const d = motor.motor!;
  d.target = 40;
  const servo = shaft(motor,load);
  const arrived = advance(servo,rest,command(d),1);
  near(arrived.angle/radians,40,.01);
  const stopped = advance(servo,{angle:Math.PI/2,omega:50},command(d),.0005);
  near(stopped.angle,Math.PI/2); near(stopped.omega,0);
  d.profile = "stepper";
  const stepped = advance(shaft(motor,load),rest,command(d),1);
  near(stepped.angle/radians,39.6,.01);
  d.target = 720;
  assert.ok(advance(shaft(motor,load),rest,command(d),2).angle > 2*Math.PI);
});

test("drive and circuit feed back EMF, current drops at speed, open coast and closed braking differ", () => {
  const doc = fixture(item("wheel"));
  const [motor] = doc.items;
  const d = motor.motor!;
  d.source = "circuit";
  doc.items.push({...item("battery"),supply:6});
  doc.links = ["+","-"].map(sign => ({from:"battery."+sign,to:"motor.M"+sign,color:"#cccccc"}));
  const rigs = prepare(doc);
  const frame = solve(doc);
  assert.ok(frame.current!.motor > .9);
  const running = simulate(rigs,undefined,.2,true,frame);
  const rpm = speedRPM(running.shafts.get("motor")!.omega);
  assert.ok(rpm > 150 && rpm <= 200);
  const driven = solve(doc,{},frame,.02,running.backEmf);
  assert.ok(driven.current!.motor < .1);
  const open = solve({...doc,links:[]},{},driven,.02,running.backEmf);
  const coast = simulate(rigs,running,.21,true,open);
  const short = solve({...doc,links:[{from:"motor.M+",to:"motor.M-",color:"#ccc"}]},
    {},driven,.02,running.backEmf);
  const brake = simulate(rigs,running,.21,true,short);
  assert.ok(coast.shafts.get("motor")!.omega > brake.shafts.get("motor")!.omega);
  assert.equal(coast.shafts.get("motor")!.torque,0);
});

test("clock pause, reset and control edits are deterministic", () => {
  const {doc,d} = pendulum();
  const frame = emptyFrame();
  const moving = simulate(prepare(doc),undefined,.1,true,frame);
  const read = moving.shafts.get("motor")!;
  assert.ok(read.angle<0 && read.omega<0);
  d.power = 90;
  const paused = simulate(prepare(doc),moving,.1,true,frame);
  near(paused.shafts.get("motor")!.angle,read.angle);
  near(paused.shafts.get("motor")!.omega,read.omega);
  const reset = simulate(prepare(doc),paused,0,false,frame);
  near(reset.shafts.get("motor")!.angle,0);
  near(reset.shafts.get("motor")!.omega,0);
});

test("rest pose, export adapter, duplicate links, cycles, invalid settings and deletes", () => {
  const {doc,motor,d} = pendulum();
  motor.pos = [9,6,4];
  const normalized = normalizeMechanics(doc);
  assert.deepEqual(normalized.items[1].pos,[59.325,6,57.75]);
  assert.equal(couplersAtRest(normalized).children.length,1);
  assert.equal(couplersAtRest(detach(normalized,"motor")).children.length,0);
  const twin = {...motor,id:"twin"};
  assert.equal(normalizeMechanics({...doc,items:[...doc.items,twin]}).items[2].motor!.loadId,undefined);
  assert.equal(normalizeMechanics({...doc,items:[motor]}).items[0].motor!.loadId,undefined);
  assert.equal(attach(doc,"motor","motor"),doc);
  d.loadId = twin.id;
  twin.motor = {...defaultDrive(twin),loadId:motor.id};
  assert.equal(normalizeMechanics({...doc,items:[motor,twin]}).items[1].motor!.loadId,undefined);
  d.axis = [0,0,0]; d.mass = -60; d.torque = NaN;
  const checked = driveOf(motor);
  assert.deepEqual(checked.axis,[0,0,1]);
  assert.ok(checked.mass>0 && Number.isFinite(checked.torque));
});
