import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  ChevronDown,
  ChevronUp,
  CircleCheck,
  CircleX,
  Info,
  Maximize2,
  Minimize2,
  Terminal,
  Radio,
  ChartSpline,
  AudioWaveform,
  ScrollText,
  Trash2,
  TriangleAlert,
} from "lucide-react";
import { time, programInfo, type Project, type Player } from "./lab";
import type { SignalFrame } from "./live";
import { append, emptyTrace, serialValue } from "./circuits/traces";
import { voltageLabel } from "./circuits/MeterControls";
export type Log = [string, string, "ok" | "error" | "info" | "warn"];
export function Grip({
  change,
  vertical = false,
  label,
}: {
  change: (n: number) => void;
  vertical?: boolean;
  label: string;
}) {
  const position = useRef(0);
  return (
    <div
      role="separator"
      aria-label={label}
      aria-orientation={vertical ? "vertical" : "horizontal"}
      tabIndex={0}
      className={"grip " + (vertical ? "vertical" : "")}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        position.current = vertical ? e.clientX : e.clientY;
      }}
      onPointerMove={(e) => {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          const pos = vertical ? e.clientX : e.clientY;
          change(pos - position.current);
          position.current = pos;
        }
      }}
      onKeyDown={(e) => {
        if (["ArrowLeft", "ArrowUp", "ArrowRight", "ArrowDown"].includes(e.key)) {
          e.preventDefault();
          change(["ArrowLeft", "ArrowUp"].includes(e.key) ? -10 : 10);
        }
      }}
    />
  );
}
export function Chart({
  values,
  times,
  wave = false,
}: {
  values: number[];
  times?: number[];
  wave?: boolean;
}) {
  if (!values.length) return <div className="chart" />;
  const low = Math.min(0, ...values),
    high = Math.max(0, ...values);
  const duration = times ? times.at(-1)! - times[0] : values.length - 1;
  return (
    <div className="chart">
      <svg
        viewBox="0 0 600 84"
        preserveAspectRatio="none"
        aria-label={"Signal range " + low + " to " + high}
      >
        <path d="M0 8H600M0 42H600M0 76H600" stroke="#393d53" />
        <polyline
          stroke={wave ? "#78deb7" : "#b299ff"}
          strokeWidth="2"
          vectorEffect="non-scaling-stroke"
          fill="none"
          points={values
            .map((v, i) => {
              const age = times ? times[i] - times[0] : i;
              return (
                (600 * age) / (duration || 1) + "," + (76 - (68 * (v - low)) / (high - low || 1))
              );
            })
            .join(" ")}
        />
      </svg>
    </div>
  );
}
const tabs = [
  "Console",
  "Serial Monitor",
  "Serial Plotter",
  "Oscilloscope",
  "Problems",
  "Simulation Logs",
];
const tabIcons = [Terminal, Radio, ChartSpline, AudioWaveform, TriangleAlert, ScrollText];
export default function ConsolePanel({
  doc,
  frame,
  serial,
  clearSerial,
  logs,
  clear,
  player,
  seconds,
  command,
  code,
  children,
}: {
  doc: Project;
  frame: SignalFrame;
  serial: Log[];
  clearSerial: () => void;
  logs: Log[];
  clear: () => void;
  player: Player;
  seconds: number;
  command: (s: string) => void;
  code: boolean;
  children: ReactNode;
}) {
  const [height, setHeight] = useState(0),
    [big, setBig] = useState(false),
    [closed, setClosed] = useState(() => innerHeight < 840 || innerWidth < 1150),
    [tab, setTab] = useState(0),
    [input, setInput] = useState(""),
    [channel, setChannel] = useState(""),
    [trace, setTrace] = useState(() => emptyTrace("")),
    [events, setEvents] = useState<Log[]>([]);
  const panel = useRef<HTMLDivElement>(null);
  const pins = Object.keys(frame.voltage);
  const probe = pins.includes(channel)
    ? channel
    : (pins.find((p) => p.endsWith(".D13")) ?? pins[0] ?? "");
  const value = probe && !frame.floating?.includes(probe) ? frame.voltage[probe] : undefined;
  useEffect(() => {
    if (code && player === "running") setClosed(false);
  }, [code, player]);
  useEffect(() => {
    setTrace((t) => append(t, probe, value, seconds));
  }, [probe, value, seconds]);
  const error = programInfo(doc).error;
  const alerts = [...frame.issues];
  if (error) alerts.unshift(error);
  for (const [, message, level] of logs)
    if (level === "error" && !alerts.includes(message)) alerts.push(message);
  const currentIssues = frame.issues.join("\n");
  const last = useRef("");
  useEffect(() => {
    const entry = player + " " + currentIssues;
    if (last.current === entry) return;
    last.current = entry;
    const detail = currentIssues ? " · " + currentIssues.replaceAll("\n", " · ") : "";
    const row: Log = [
      time(seconds),
      "Simulation " + player + detail,
      currentIssues ? "warn" : "info",
    ];
    setEvents((list) => [...list.slice(-149), row]);
  }, [player, currentIssues]);
  const msgs: Log[] =
    tab === 4
      ? alerts.length
        ? alerts.map((msg) => [
            time(seconds),
            msg,
            msg.startsWith("Short") || msg === error ? "error" : "warn",
          ])
        : [["", "No problems detected", "ok"]]
      : tab === 1
        ? serial.length
          ? serial
          : [["", "Waiting for serial output. Run a program that prints a message.", "info"]]
        : tab === 5
          ? events
          : logs;
  const serialValues =
    tab === 2
      ? serial
          .map(([, line]) => serialValue(line))
          .filter((v): v is number => v !== undefined)
          .slice(-300)
      : [];
  function clearTab() {
    if (tab === 0) clear();
    else if (tab === 1 || tab === 2) clearSerial();
    else if (tab === 3) setTrace(emptyTrace(probe));
    else if (tab === 5) setEvents([]);
  }
  return (
    <>
      <div className="scene-container">{children}</div>
      <div
        className={`console${closed ? " closed" : ""}`}
        ref={panel}
        style={{ height: closed ? 39 : big ? "58%" : height || undefined }}
      >
        <Grip
          label="Resize console"
          change={(n) => {
            setHeight((h) =>
              Math.max(96, Math.min(innerHeight * 0.6, (h || panel.current!.offsetHeight) - n)),
            );
            setClosed(false);
            setBig(false);
          }}
        />
        <div className="console-head">
          <div className="console-tabs">
            {tabs.map((t, i) => {
              const Icon = tabIcons[i];
              return (
                <button
                  key={i}
                  className={tab === i && !closed ? "active" : ""}
                  aria-expanded={tab === i && !closed}
                  onClick={() => {
                    setTab(i);
                    setClosed(tab === i && !closed);
                  }}
                >
                  <Icon size={15} />
                  {t}
                  {i === 4 && !!alerts.length && <span className="danger">{alerts.length}</span>}
                </button>
              );
            })}
          </div>
          <div className="console-btns">
            {!closed && (
              <button className="icon" title="Clear output" disabled={tab === 4} onClick={clearTab}>
                <Trash2 />
              </button>
            )}
            <button
              title="Expand panel"
              className="icon"
              onClick={() => {
                setBig(!big);
                setClosed(false);
              }}
            >
              {big ? <Minimize2 /> : <Maximize2 />}
            </button>
            <button title="Toggle console" className="icon" onClick={() => setClosed(!closed)}>
              {closed ? <ChevronUp /> : <ChevronDown />}
            </button>
          </div>
        </div>
        {!closed &&
          (tab === 2 || tab === 3 ? (
            <>
              <div className="chart-label">
                {tab === 2 ? (
                  serialValues.length ? (
                    "Serial · " + serialValues.length + " samples · Latest " + serialValues.at(-1)
                  ) : (
                    "Print a number on each line to plot serial data."
                  )
                ) : probe ? (
                  <>
                    <select
                      aria-label="Oscilloscope pin"
                      value={probe}
                      onChange={(e) => setChannel(e.target.value)}
                    >
                      {pins.map((pin) => (
                        <option key={pin}>{pin}</option>
                      ))}
                    </select>
                    {" · "}
                    {voltageLabel(frame, probe)} ·{" "}
                    {((trace.times.at(-1) ?? 0) - (trace.times[0] ?? 0)).toFixed(2)} s
                  </>
                ) : (
                  "Add a component to start probing."
                )}
              </div>
              {tab === 2 ? (
                <Chart values={serialValues} />
              ) : (
                <Chart values={trace.values} times={trace.times} wave />
              )}
            </>
          ) : (
            <div
              className="logs scroll"
              role="log"
              ref={(el) => {
                if (el && tab !== 4) el.scrollTop = el.scrollHeight;
              }}
            >
              {msgs.map(([stamp, msg, kind], i) => {
                const Ic = { ok: CircleCheck, error: CircleX, info: Info, warn: TriangleAlert }[
                  kind
                ];
                return (
                  <div className={"log " + kind} key={i}>
                    <time>{stamp}</time>
                    <Ic size={14} />
                    <span title={msg}>{msg}</span>
                  </div>
                );
              })}
              {!tab && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (input.trim()) command(input);
                    setInput("");
                  }}
                >
                  <span>❯</span>
                  <input
                    aria-label="Console command"
                    placeholder="Type a command..."
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                  />
                </form>
              )}
            </div>
          ))}
      </div>
    </>
  );
}
