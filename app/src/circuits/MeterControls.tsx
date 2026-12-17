import { useState } from "react";
import { catalog, type Item } from "../lab";
import type { SignalFrame } from "../live";
import { resistance } from "./index";
import "./meter.css";

export function voltageLabel(frame: SignalFrame, pin: string) {
  if (frame.faults?.includes(pin)) return "Short";
  const volts = frame.voltage[pin];
  return frame.floating?.includes(pin) || volts == null ? "Floating" : volts.toFixed(3) + " V";
}

export function MeterControls({
  item,
  frame,
  update,
}: {
  item: Item;
  frame: SignalFrame;
  update: (i: Item) => void;
}) {
  const field = (
    label: string,
    key: "resistance" | "seriesResistance" | "supply" | "capacitance",
    initial: number,
    min: number,
    max: number,
  ) => (
    <label>
      {label}
      <input
        type="number"
        aria-label={label}
        key={item.id + key + initial}
        min={min}
        max={max}
        step="any"
        defaultValue={initial}
        onFocus={(e) => e.target.select()}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
        }}
        onBlur={(e) => {
          const v = e.target.valueAsNumber;
          if (!Number.isFinite(v) || v < min || v > max) e.target.value = String(initial);
          else if (v !== initial) update({ ...item, [key]: v });
        }}
      />
    </label>
  );
  const { id, kind } = item,
    prefix = id + ".";
  const pins = Array.from(
    new Set([
      ...catalog[kind].pins,
      ...Object.keys(frame.voltage)
        .filter((pin) => pin.startsWith(prefix))
        .map((pin) => pin.slice(prefix.length)),
    ]),
  );
  const [positive, setPositive] = useState(""),
    [negative, setNegative] = useState("");
  const plus = pins.includes(positive) ? positive : pins[0];
  const minus = pins.includes(negative) ? negative : pins.includes("GND") ? "GND" : pins[1];
  const red = prefix + plus,
    black = prefix + minus;
  const potential =
    frame.reference?.[red] != null && frame.reference[red] === frame.reference[black]
      ? frame.voltage[red] - frame.voltage[black]
      : undefined;
  const current = frame.current?.[red] ?? frame.current?.[id];
  const brightness = frame.leds[id];
  function probe(color: string, pin: string, change: (s: string) => void) {
    return (
      <select aria-label={color + " probe"} value={pin} onChange={(e) => change(e.target.value)}>
        {pins.map((p) => (
          <option key={p} value={p}>
            {p}
          </option>
        ))}
      </select>
    );
  }
  return (
    <div className="meter-controls">
      {kind === "switch" && (
        <button
          className="outline"
          aria-pressed={!!item.closed}
          onClick={() => update({ ...item, closed: !item.closed })}
        >
          {item.closed ? "Closed · Release switch" : "Open · Press switch"}
        </button>
      )}
      {kind === "resistor" && field("Resistance (Ω)", "resistance", resistance(item), 0.01, 1e9)}
      {kind === "battery" && field("Supply (V)", "supply", item.supply ?? 7.4, 0, 48)}
      {kind === "led" &&
        field("Series (Ω)", "seriesResistance", item.seriesResistance ?? 0, 0, 1e9)}
      {kind === "capacitor" &&
        field("Capacity (µF)", "capacitance", item.capacitance ?? 330, 0.001, 1e6)}
      <div className="meter-probes">
        <span>+</span>
        {probe("Positive", plus, setPositive)}
        <span>−</span>
        {probe("Negative", minus, setNegative)}
      </div>
      <div className="meter-readout">
        <div>
          Voltage <output>{potential == null ? "Isolated" : potential.toFixed(3) + " V"}</output>
        </div>
        {current != null && (
          <div>
            {frame.current?.[red] != null ? plus : "Part"} current
            <output>{(current * 1000).toFixed(2)} mA</output>
          </div>
        )}
        {brightness != null && (
          <div>
            Light
            <output>{Math.round(100 * brightness)}%</output>
          </div>
        )}
      </div>
      {frame.issues
        .filter((s) => s.includes(item.name) || s.includes(prefix))
        .map((msg) => (
          <small key={msg} className="danger">
            {msg}
          </small>
        ))}
    </div>
  );
}
