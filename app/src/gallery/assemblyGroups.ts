import type { V3 } from "../models";

/** Original node names and item pivots in GLB world coordinates, measured in mm.
 * The assembly loader subtracts origin. The project then positions each part
 * independently, so the whole assembly survives editing, remounting and export. */
export const assemblyGroups: Record<string, { names: string[]; origin: V3 }> = {
  "scout:deck": { names: ["chassis"], origin: [0, 48, 0] },
  "scout:caster": { names: ["caster-ball"], origin: [0, 10, -46] },
  "scout:uno": { names: ["uno-r3", "led-l", "led-tx", "led-rx", "led-on"], origin: [0, 58, -12] },
  "scout:sonar": { names: ["hc-sr04"], origin: [0, 68, 55] },
  "scout:left": { names: ["left-tt-motor", "left-tt-output"], origin: [-27, 31.5, 0] },
  "scout:right": { names: ["right-tt-motor", "right-tt-output"], origin: [27, 31.5, 0] },
  "scout:leftWheel": { names: ["left-tt-wheel"], origin: [-61.6, 31.5, 18.9] },
  "scout:rightWheel": { names: ["right-tt-wheel"], origin: [61.6, 31.5, 18.9] },
  "bench:U1": {
    names: ["U1.uno-r3", "U1.led-l", "U1.led-tx", "U1.led-rx", "U1.led-on"],
    origin: [-39.5, 3.5, 8],
  },
  "bench:B1": { names: ["B1.breadboard-400"], origin: [42, 0, -8] },
  "bench:R1": { names: ["R1.resistor-330r"], origin: [28.03, 9.3, -16.89] },
  "bench:L1": { names: ["L1.led-5mm-red"], origin: [34.38, 9.3, -11.81] },
  "bench:W1": { names: ["W1.A", "W1.B", "W1.Insulation"], origin: [-10.942, 11.45, -19.05] },
  "bench:W2": { names: ["W2.A", "W2.B", "W2.Insulation"], origin: [-5.862, 11.45, -19.05] },
  "bench:screws": { names: ["Mounting hardware"], origin: [-39.5, 0, 8] },
};
