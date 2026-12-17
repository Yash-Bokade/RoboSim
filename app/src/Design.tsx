import { useState, useRef, type ReactNode } from "react";
import {
  FileCode2,
  Bug,
  StepForward,
  RotateCcw,
  Box,
  Navigation,
  ScanLine,
  Camera,
} from "lucide-react";
import { files, languages, partImage, programInfo, type Project, type Player } from "./lab";
import { Grip, Chart } from "./Console";
const pads = Array.from({ length: 24 }, (_, i) => [
  110 + (i % 6) * 35 + (i >= 12 ? 210 : 0),
  115 + (Math.floor(i / 6) % 2) * 130,
]);
export function Design({ pcb }: { pcb: boolean }) {
  const [width, W] = useState(90),
    [height, H] = useState(55),
    [depth, D] = useState(8),
    [shape, S] = useState("Rectangle"),
    [holes, O] = useState<number[][]>([]),
    [cut, B] = useState("Subtract"),
    [assembly, A] = useState(false),
    [d3, T] = useState(false),
    [layer, L] = useState("Top copper"),
    [tool, F] = useState("Route"),
    [traces, R] = useState<{ a: number; b: number; l: string }[]>([
      { a: 0, b: 18, l: "Top copper" },
    ]),
    [vias, V] = useState<number[]>([]),
    [start, U] = useState(-1),
    [check, K] = useState("");
  const w = width * 4,
    h = height * 4,
    z = d3 ? depth : 0;
  const base = (color: string, y = 0) =>
    shape === "Rectangle" ? (
      <rect
        x={300 - w / 2}
        y={180 - h / 2 + y}
        width={w}
        height={h}
        rx={4}
        fill={color}
        stroke="#7daeff"
      />
    ) : (
      <ellipse cx="300" cy={180 + y} rx={w / 2} ry={h / 2} fill={color} stroke="#7daeff" />
    );
  return (
    <div className="sim-mode">
      <div className="sim-main">
        <div className="work-title">
          {pcb ? "PCB designer" : "Mechanical CAD"}
          <span className="tag">Prototype</span>
          <div className="spacer" />
          <button className="outline" onClick={() => T(!d3)}>
            <Box />
            {d3 ? "2D sketch" : "3D preview"}
          </button>
        </div>
        <div className="warehouse drafting">
          <svg
            viewBox="0 0 600 360"
            style={{ transform: d3 ? "perspective(900px) rotateX(43deg) rotateZ(-25deg)" : "none" }}
            onClick={(e) => {
              if (pcb) return;
              const pt = new DOMPoint(e.clientX, e.clientY).matrixTransform(
                e.currentTarget.getScreenCTM()!.inverse(),
              );
              if (Math.abs(pt.x - 300) < w / 2 && Math.abs(pt.y - 180) < h / 2)
                O([...holes, [pt.x, pt.y, cut === "Subtract" ? 0 : 1]]);
            }}
          >
            {pcb ? (
              <>
                <rect
                  x={50}
                  y={70}
                  width={500}
                  height={229}
                  fill="#13433c"
                  stroke="#60dba0"
                  rx={4}
                />
                {[87, 297].map((x, i) => (
                  <g key={x}>
                    <rect
                      x={x}
                      y={93}
                      width={220}
                      height={173}
                      fill={d3 ? "#162026" : "none"}
                      stroke="#e8f5e6"
                    />
                    <text x={x + 73} y={186} fill="white">
                      {i ? "U2 · IC" : "U1 · UNO"}
                    </text>
                  </g>
                ))}
                {traces.map(({ a, b, l }, i) => (
                  <path
                    key={i}
                    fill="none"
                    stroke={l === "Top copper" ? "#ff9673" : "#6dabff"}
                    strokeWidth="5"
                    d={`M${pads[a].join(" ")} H${pads[b][0]} V${pads[b][1]}`}
                  />
                ))}
                {pads.map(([x, y], i) => (
                  <circle
                    key={i}
                    cx={x}
                    cy={y}
                    r={10}
                    fill={start === i ? "#fff" : "#efc75a"}
                    stroke={vias.includes(i) ? "#0c151f" : "#a07e42"}
                    strokeWidth={vias.includes(i) ? 10 : 2}
                    onClick={() => {
                      K("");
                      if (tool === "Via")
                        V(vias.includes(i) ? vias.filter((n) => n !== i) : [...vias, i]);
                      else if (start < 0) U(i);
                      else {
                        if (start !== i) R([...traces, { a: start, b: i, l: layer }]);
                        U(-1);
                      }
                    }}
                  />
                ))}
              </>
            ) : (
              <>
                {base("#233779", z * 2)}
                {base("#4e73ac")}
                {holes.map(([x, y, add], i) => (
                  <circle
                    key={i}
                    cx={x}
                    cy={y}
                    r={14}
                    fill={add ? "#9ac6ff" : "#171b2c"}
                    stroke="#bed2fa"
                    strokeWidth="2"
                  />
                ))}
                {assembly && (
                  <image x={220} y={110} width={160} height={130} href={partImage("uno")} />
                )}
                <text x="264" y={165 - h / 2} fill="#afceff">
                  {width} mm
                </text>
                <text x={236 - w / 2} y="180" fill="#afceff">
                  {height} mm
                </text>
              </>
            )}
          </svg>
        </div>
        <p className="instruction">
          {pcb
            ? tool === "Via"
              ? "Select a pad to toggle a via."
              : start < 0
                ? "Select two footprint pads to route a trace."
                : "Select a destination pad."
            : "Click the sketch to place a hole or circular boss."}
        </p>
      </div>
      <aside className="training scroll">
        {pcb ? (
          <>
            <h3>Board tools</h3>
            <label>
              Layer
              <select value={layer} onChange={(e) => L(e.target.value)}>
                <option>Top copper</option>
                <option>Bottom copper</option>
              </select>
            </label>
            <label>
              Tool
              <select
                value={tool}
                onChange={(e) => {
                  F(e.target.value);
                  U(-1);
                }}
              >
                <option>Route</option>
                <option>Via</option>
              </select>
            </label>
            <p>
              {traces.length} traces · {vias.length} vias
            </p>
            <button
              className="outline"
              onClick={() => {
                R(traces.slice(0, -1));
                K("");
              }}
            >
              Undo trace
            </button>
            <button
              className="primary"
              onClick={() =>
                K(`${24 - new Set(traces.flatMap((t) => [t.a, t.b])).size} unconnected pads`)
              }
            >
              Run design checks
            </button>
            <p>{check}</p>
          </>
        ) : (
          <>
            <h3>Sketch</h3>
            <select value={shape} onChange={(e) => S(e.target.value)}>
              <option>Rectangle</option>
              <option>Ellipse</option>
            </select>
            {[
              ["Width", width, W],
              ["Height", height, H],
              ["Extrusion", depth, D],
            ].map(([name, num, set]: any) => (
              <label key={name}>
                {name} · {num} mm
                <input
                  type="range"
                  min="3"
                  max={name === "Width" ? 115 : name === "Height" ? 70 : 30}
                  value={num}
                  onChange={(e) => {
                    set(+e.target.value);
                    if (name === "Extrusion") T(true);
                  }}
                />
              </label>
            ))}
            <label>
              Boolean operation
              <select value={cut} onChange={(e) => B(e.target.value)}>
                <option value="Subtract">Subtract · hole</option>
                <option value="Union">Union · boss</option>
              </select>
            </label>
            <button className="outline" onClick={() => O(holes.slice(0, -1))}>
              Undo feature
            </button>
            <button className="primary" onClick={() => A(!assembly)}>
              {assembly ? "Remove" : "Mount"} Arduino
            </button>
          </>
        )}
      </aside>
    </div>
  );
}
