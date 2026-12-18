/** Simulation time uses seconds, electrical potentials use volts. Keys are itemId.pinName. */
export interface SignalFrame {
  pins: Record<string, number>;
  leds: Record<string, number>;
  motors: Record<string, number>;
  issues: string[];
  voltage: Record<string, number>;
}
export type LogFn = (text: string, level?: "ok" | "info" | "warn" | "error") => void
export const emptyFrame = (): SignalFrame => ({pins:{},leds:{},motors:{},issues:[],voltage:{}})
