import type { Project } from "../lab";
import type { SignalFrame } from "../live";
import {
  clamp, driverOf, gravityOf, isMotor, poseAt, radians, shaft, type Drive, type Shaft,
} from "./shaft";

export interface State {
  angle: number; // unwrapped, radians
  omega: number; // radians per second
}

export interface Command {
  energized: boolean;
  duty: number;
  target: number;
}

const tau = 2 * Math.PI;
export const speedRPM = (omega: number) => omega * 60 / tau;
export const gravityTorque = (s: Shaft, angle: number) =>
  s.gravityCos * Math.cos(angle) + s.gravitySin * Math.sin(angle);

/**
 * A duty of zero on the manual DC drive opens the switch, so an unpowered shaft
 * coasts. A shorted winding in a circuit produces braking current instead.
 * The servo adapter accepts 0..5 V as a normalized position input. With no
 * positive control signal it releases. Stepper commands snap to whole steps.
 */
export function command(d: Drive, volts = 0, current = 0): Command {
  const wired = d.source === "circuit";
  const dc = d.profile === "dc";
  const energized = wired
    ? (dc ? volts !== 0 || current !== 0 : volts > 0)
    : (!dc || d.power !== 0);
  const duty = wired ? clamp(volts / 6, -1, 1) : d.power / 100;
  let degrees = wired ? (clamp(volts / 5, 0, 1) * 2 - 1) * 90 : d.target;
  if (d.profile === "stepper") degrees = Math.round(degrees / 1.8) * 1.8;
  return { energized, duty, target: degrees * radians };
}

function controller(s: Shaft, cmd: Command) {
  const { torque, rpm, profile } = s.drive;
  const stall = cmd.energized ? torque : 0;
  const maxSpeed = rpm * tau / 60;
  // Position servos use a torque-limited PD loop. The derivative term is also
  // a speed limit. Steppers use the same model with 200 commanded steps/rev.
  const kp = profile === "dc" ? 0 : stall * (profile === "servo" ? 7 : 32);
  const kd = Math.max(stall / maxSpeed, 2 * Math.sqrt(kp * s.inertia));
  const target = (angle: number) => profile === "dc" ? stall * cmd.duty :
    clamp(kp * (cmd.target - angle), -stall, stall);
  return { stall, kd, target };
}

export function motorTorque(s: Shaft, state: State, cmd: Command) {
  const { stall, kd, target } = controller(s, cmd);
  return clamp(target(state.angle) - kd * state.omega, -stall, stall);
}

/** Integrate I·ω' = τmotor + τgravity − bω, θ' = ω.
 * Split the conservative part as drift/kick/drift (time reversible with no
 * damping or drive). Implicit velocity feedback keeps the tiny unloaded
 * rotor stable when the electrical time scale is shorter than one substep.
 */
export function advance(s: Shaft, state: State, cmd: Command, dt: number): State {
  if (!(dt > 0) || !Number.isFinite(dt)) return state;
  const { stall, kd, target } = controller(s, cmd);
  const { inertia, drive } = s;
  const frequency = Math.sqrt(Math.hypot(s.gravityCos, s.gravitySin) / inertia);
  const steps = Math.ceil(dt * Math.max(960, 16 * frequency));
  const h = dt / steps;
  const impulse = inertia / h;
  const passive = impulse + .001 * drive.damping;
  let { angle, omega } = state;
  for (let i = 0; i < steps; ++i) {
    const mid = angle + .5 * h * omega;
    const forcing = impulse * omega + gravityTorque(s, mid);
    const demand = target(mid);
    const next = (forcing + demand) / (passive + kd);
    // Re-solve on the constant-torque segment when the current limit binds.
    const torque = demand - kd * next;
    omega = Math.abs(torque) <= stall ? next : (forcing + Math.sign(torque) * stall) / passive;
    angle = mid + .5 * h * omega;
    if (drive.profile === "servo" && Math.abs(angle) > Math.PI / 2) {
      angle = Math.sign(angle) * Math.PI / 2;
      if (angle * omega > 0) omega = 0;
    }
  }
  return { angle, omega };
}

export function prepare(doc: Project) {
  const items = new Map(doc.items.map(i => [i.id,i]));
  const rigs = new Map<string, Shaft>();
  for (const motor of doc.items) {
    if (!isMotor(motor) || driverOf(doc, motor.id)) continue;
    const load = motor.motor?.loadId ? items.get(motor.motor.loadId) : undefined;
    rigs.set(motor.id, shaft(motor, load, gravityOf(doc)));
  }
  return rigs;
}

export interface Reading extends State {
  shaft: Shaft;
  pose: ReturnType<typeof poseAt>;
  gravity: number; // N·m
  torque: number; // N·m
  voltage: number;
  energized: boolean;
}

export interface Mechanics {
  seconds: number;
  shafts: Map<string, Reading>;
  backEmf: Record<string,number>;
}

/** Pure transition. The editor can change settings without rewinding the shaft.
 * Replacing the load, resetting the clock, or opening a project starts at rest.
 */
export function simulate(rigs: Map<string, Shaft>, previous: Mechanics | undefined,
  seconds: number, active: boolean, frame: SignalFrame): Mechanics {
  const shafts = new Map<string, Reading>();
  const backEmf: Record<string, number> = Object.create(null);
  const dt = active ? clamp(seconds - (previous?.seconds ?? 0), 0, 1) : 0;
  for (const [id, s] of rigs) {
    const d = s.drive;
    const before = previous?.shafts.get(id);
    const resume = active && before && seconds >= previous!.seconds &&
      before.shaft.drive.loadId === d.loadId && before.shaft.drive.profile === d.profile;
    const initial = resume ? before : { angle: 0, omega: 0 };
    const voltage = frame.motors[id] ?? 0;
    const current = (frame as SignalFrame & { current?: Record<string, number> }).current?.[id];
    const cmd = command(d, voltage, current);
    const state = advance(s, initial, cmd, dt);
    shafts.set(id, {
      angle: state.angle, omega: state.omega, shaft:s,
      pose: poseAt(s, state.angle),
      gravity: gravityTorque(s, state.angle),
      torque: active ? motorTorque(s, state, cmd) : 0,
      voltage, energized: active && cmd.energized,
    });
    if (d.source === "circuit" && d.profile === "dc")
      backEmf[id] = clamp(6 * speedRPM(state.omega) / d.rpm, -48, 48);
  }
  return { shafts, backEmf, seconds };
}
