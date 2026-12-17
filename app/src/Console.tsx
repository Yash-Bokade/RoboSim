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
  count,
  reward = false,
  wave = false,
}: {
  count: number;
  reward?: boolean;
  wave?: boolean;
}) {
  return (
    <div className="chart">
      <svg viewBox="0 0 600 84" preserveAspectRatio="none">
        <path d="M0 15H600M0 42H600M0 69H600" stroke="#393d53" />
        <polyline
          stroke={wave ? "#78deb7" : "#b299ff"}
          strokeWidth="2"
          fill="none"
          points={Array.from(
            { length: 301 },
            (_, i) =>
              `${i * 2},${reward ? 72 - (1 - Math.exp(-(i + count) / 138)) * 63 + Math.sin(i * 0.3) * 3 + Math.cos(i) * 1.8 : wave ? 42 + 28 * Math.sign(Math.sin((i + count) * 0.076)) : 44 + Math.sin((i + count) * 0.078) * 22 + Math.cos(i * 0.33) * 5}`,
          ).join(" ")}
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
  logs,
  clear,
  player,
  seconds,
  command,
  code,
  children,
}: {
  doc: Project;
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
    [samples, setSamples] = useState(0);
  const panel = useRef<HTMLDivElement>(null),
    info = programInfo(doc),
    running = player !== "ready";
  useEffect(() => {
    if (code && player === "running") setClosed(false);
  }, [code, player]);
  const msgs: Log[] =
    tab === 4
      ? info.error
        ? [[time(seconds), info.error, "error"]]
        : [["", "No problems detected", "ok"]]
      : tab === 1 || tab === 5
        ? running
          ? Array.from(
              { length: Math.min(40, Math.max(0, Math.floor(seconds) - samples + 1)) },
              (_, i) => [
                time(Math.floor(seconds) - i),
                tab === 1
                  ? info.message
                  : `[Prototype] Rover · ${((seconds - i) * 0.64).toFixed(1)} m traveled · ${Math.floor((seconds - i) / 12)} deliveries`,
                "info",
              ],
            )
          : [["", "Run the simulation to see sample output.", "info"]]
        : logs;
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
                  {i === 4 && info.error && <span className="danger">1</span>}
                </button>
              );
            })}
          </div>
          <div className="console-btns">
            {!closed && (
              <button
                className="icon"
                title="Clear output"
                disabled={tab > 1 && tab !== 5}
                onClick={() => (tab ? setSamples(Math.ceil(seconds) + 1) : clear())}
              >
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
                {tab === 2 ? "A0 · Distance (cm)" : "D13 · Voltage (V)"} ·{" "}
                {running ? "Simulated" : "Sample trace"}
              </div>
              <Chart count={seconds * 20} wave={tab === 3} />
            </>
          ) : (
            <div
              className="logs scroll"
              role="log"
              ref={(el) => {
                if (el && !tab) el.scrollTop = el.scrollHeight;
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
                    <span>{msg}</span>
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
