import type { Item } from "../lab";
import type { Drive } from "./shaft";

export function defaultDrive(motor: Item): Drive {
  const servo = motor.kind === "servo";
  return {
    profile: servo ? "servo" : "dc", source: "manual",
    mass: 50, torque: servo ? .176 : .12, rpm: servo ? 50 : 200,
    power: 55, target: 45, damping: .2,
    pivot: servo ? [-7.425,45.875,0] : [10.325,0,23.75],
    axis: servo ? [0,1,0] : [0,0,1],
    offset:[0,0,0], orientation:[0,0,0], com:[0,0,0],
  };
}
