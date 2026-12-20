import { Euler, Quaternion, Vector3 } from "three";
import type { Item, Project } from "../lab";
import type { V3 } from "../models";
import { defaultDrive } from "./defaultDrive";
export { defaultDrive };
import { massProperties, radiusSquared, type MassProperties } from "./mass";

declare module "../lab" {
  interface Item { motor?: Drive }
  interface Project { gravity?: number }
}

/** Persistent settings. Distances are mm, angles degrees, mass grams. */
export interface Drive {
  profile: "dc" | "servo" | "stepper";
  source: "manual" | "circuit";
  loadId?: string;
  mass: number;
  torque: number; // N·m
  rpm: number;
  power: number; // DC duty, percent
  target: number;
  damping: number; // mN·m·s/rad
  pivot: V3;
  axis: V3;
  offset: V3; // load bounds center, relative to pivot in motor axes
  orientation: V3; // load orientation relative to housing
  com: V3; // adjustment to geometric centroid in load-local coordinates
}

export const isMotor = (item: Item) => item.kind === "motor" || item.kind === "servo";
export const radians = Math.PI / 180;
const vec = (xyz: V3) => new Vector3(...xyz);
const rotation = ([x,y,z]: V3) => new Quaternion().setFromEuler(new Euler(x*radians,y*radians,z*radians));
export function angles(q: Quaternion): V3 {
  const {x,y,z} = new Euler().setFromQuaternion(q);
  return [x/radians,y/radians,z/radians];
}

export const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));
const finite = (n: number, fallback: number, lo: number, hi: number) =>
  Number.isFinite(n) ? clamp(n, lo, hi) : fallback;
export const gravityOf = (doc: Project) => finite(doc.gravity ?? 9.81, 9.81, 0, 100);
function triple(value: V3, fallback: V3): V3 {
  return Array.isArray(value) && value.length === 3
    ? fallback.map((n,i) => finite(value[i], n, -10000, 10000)) as V3 : fallback;
}

export function driveOf(motor: Item): Drive {
  const d = motor.motor, base = defaultDrive(motor);
  if (!d) return base;
  const axis = triple(d.axis, base.axis);
  const profile = d.profile === "dc" || d.profile === "servo" || d.profile === "stepper"
    ? d.profile : base.profile;
  const limit = profile === "servo" ? 90 : 36000;
  return {
    profile, source: d.source === "circuit" ? "circuit" : "manual",
    loadId: typeof d.loadId === "string" ? d.loadId : undefined,
    mass: finite(d.mass, base.mass, .01, 100000),
    torque: finite(d.torque, base.torque, 0, 100),
    rpm: finite(d.rpm, base.rpm, 1, 10000),
    power: finite(d.power, base.power, -100, 100),
    target: finite(d.target, base.target, -limit, limit),
    damping: finite(d.damping, base.damping, 0, 1000),
    pivot: triple(d.pivot, base.pivot),
    axis: vec(axis).lengthSq() > 1e-12 ? axis : base.axis,
    offset: triple(d.offset, base.offset),
    orientation: triple(d.orientation, base.orientation),
    com: triple(d.com, base.com),
  };
}

export interface Pose {
  position: Vector3;
  quaternion: Quaternion;
}
export interface Shaft {
  drive: Drive;
  pivot: Vector3;
  axis: Vector3;
  massModel?: MassProperties["model"];
  mountArm: Vector3;
  originArm: Vector3;
  centerArm: Vector3;
  orientation: Quaternion;
  inertia: number;
  gravityCos: number;
  gravitySin: number;
}

/** Fixed housing, one rotational degree of freedom. World +Y points up. */
export function shaft(motor: Item, load?: Item, gravity = 9.81): Shaft {
  const drive = driveOf(motor);
  const housing = rotation(motor.rot);
  const axis = vec(drive.axis).normalize().applyQuaternion(housing);
  const pivot = vec(drive.pivot).multiplyScalar(motor.scale).applyQuaternion(housing).add(vec(motor.pos));
  const orientation = housing.clone().multiply(rotation(drive.orientation));
  const mountArm = vec(drive.offset).applyQuaternion(housing);
  const centerArm = new Vector3(), originArm = new Vector3();
  const mass = drive.mass * .001;
  // Small gearbox and rotor reflected to the output shaft, kg·m².
  let inertia = 2e-6;
  let massModel: Shaft["massModel"];
  if (load) {
    const props = massProperties(load);
    massModel = props.model;
    originArm.copy(mountArm).addScaledVector(
      props.bounds.getCenter(new Vector3()).applyQuaternion(orientation), -load.scale);
    centerArm.copy(originArm).addScaledVector(
      props.center.clone().add(vec(drive.com)).applyQuaternion(orientation), load.scale);
    const localAxis = axis.clone().applyQuaternion(orientation.clone().invert());
    const intrinsic = radiusSquared(props, localAxis) * load.scale ** 2;
    const parallel = axis.clone().cross(centerArm).lengthSq();
    inertia += mass * (intrinsic + parallel) * 1e-6;
  }
  // n·(r × mg). Expand Rodrigues' formula once. The parallel term has zero moment.
  const torque = (r: Vector3) => mass * gravity * .001 * (axis.x * r.z - axis.z * r.x);
  return {
    drive, pivot, axis, mountArm, originArm, centerArm, orientation, inertia, massModel,
    gravityCos: torque(centerArm), gravitySin: torque(axis.clone().cross(centerArm)),
  };
}

export function poseAt(s: Shaft, angle: number): Pose & {center: Vector3} {
  const q = new Quaternion().setFromAxisAngle(s.axis, angle);
  const position = s.originArm.clone().applyQuaternion(q).add(s.pivot);
  const center = s.centerArm.clone().applyQuaternion(q).add(s.pivot);
  return { position, center, quaternion: q.multiply(s.orientation) };
}

export function driverOf(doc: Project, id: string) {
  return doc.items.find(i => isMotor(i) && i.motor?.loadId === id);
}

export function canAttach(doc: Project, motor: Item, load: Item) {
  return motor !== load && motor.id !== load.id && isMotor(motor) &&
    !driverOf(doc,motor.id) && !load.motor?.loadId && !driverOf(doc,load.id);
}

/** Align the wheel's local axle with the shaft. Seat the closest face at the shaft tip. */
export function attach(doc: Project, motorId: string, loadId: string): Project {
  const motor = doc.items.find(i => i.id === motorId), load = doc.items.find(i => i.id === loadId);
  if (!motor || !load || !canAttach(doc,motor,load)) return doc;
  const drive = driveOf(motor);
  const axis = vec(drive.axis).normalize();
  // Scout uses a common positive direction for rolling forward, but its
  // left shaft's mounting face points outboard in the opposite direction.
  const face = axis.clone().multiplyScalar(motor.modelId === "scout:left" ? -1 : 1);
  const axle = load.modelId === "tt-wheel" ? new Vector3(0,1,0) : new Vector3(1,0,0);
  const q = load.kind === "wheel"
    ? new Quaternion().setFromUnitVectors(axle, load.modelId === "tt-wheel" ? face : axis)
    : rotation(motor.rot).invert().multiply(rotation(load.rot));
  const normal = axis.clone().applyQuaternion(q.clone().invert());
  const half = massProperties(load).bounds.getSize(new Vector3()).multiplyScalar(load.scale * .5);
  const extent = Math.abs(normal.x)*half.x + Math.abs(normal.y)*half.y + Math.abs(normal.z)*half.z;
  drive.offset = face.multiplyScalar(extent).toArray();
  drive.orientation = angles(q);
  drive.com = [0,0,0];
  if (load.kind === "wheel")
    drive.mass = load.modelId === "tt-wheel" || load.modelId?.startsWith("scout:") ? 38 : 44;
  if (load.kind === "chassis") drive.mass = 164;
  drive.loadId = load.id;
  return normalizeMechanics({...doc, items: doc.items.map(i => i === motor ? {...i,motor:drive} : i)});
}

export function detach(doc: Project, motorId: string): Project {
  return {...doc, items: doc.items.map(i => i.id === motorId && i.motor
    ? {...i, motor: {...i.motor,loadId:undefined}} : i)};
}

/** Store the constrained rest pose in normal item transforms so exports and editor agree.
 * A rigid body may participate in one joint. Reject duplicate links, chains and cycles.
 */
export function normalizeMechanics(doc: Project): Project {
  if (!doc.items.some(i => i.motor)) return doc;
  const byId = new Map(doc.items.map(i => [i.id,i]));
  const occupied = new Set<string>();
  for (const motor of doc.items) {
    if (!motor.motor || !isMotor(motor)) continue;
    const drive = driveOf(motor);
    const load = drive.loadId && byId.get(drive.loadId);
    if (!load || load === motor || occupied.has(motor.id) || occupied.has(load.id))
      drive.loadId = undefined;
    else {
      occupied.add(motor.id);
      occupied.add(load.id);
      const pose = poseAt(shaft(motor,load),0);
      byId.set(load.id, {...load, pos: pose.position.toArray(), rot: angles(pose.quaternion)});
    }
    byId.set(motor.id,{...byId.get(motor.id)!,motor:drive});
  }
  return {...doc, items:doc.items.map(i => byId.get(i.id)!)};
}
