/** Serial plotter accepts numeric lines and e.g. "distance: 37.4 cm". */
export function serialValue(text: string): number | undefined {
  const match = text.match(/(?:^|[\s:=,])([-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)(?=$|[\s,])/);
  const value = Number(match?.[1]);
  if (Number.isFinite(value)) return value;
}

export type Trace = { pin: string; values: number[]; times: number[] };
export const emptyTrace = (pin: string): Trace => ({ pin, values: [], times: [] });
export function append(
  trace: Trace,
  pin: string,
  value: number | undefined,
  seconds: number,
): Trace {
  if (trace.pin !== pin || trace.times.at(-1)! > seconds) trace = emptyTrace(pin);
  if (value == null || !Number.isFinite(value)) return trace;
  const last = trace.times.at(-1);
  if (seconds === last && value === trace.values.at(-1)) return trace;
  const keep = seconds === last ? -1 : undefined;
  const values = trace.values.slice(-299, keep),
    times = trace.times.slice(-299, keep);
  values.push(value);
  times.push(seconds);
  return { pin, values, times };
}
