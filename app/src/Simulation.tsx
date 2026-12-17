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
const route = [
  [102, 333],
  [102, 90],
  [311, 90],
  [311, 212],
  [523, 212],
  [523, 333],
  [102, 333],
];
function location(n: number) {
  const i = Math.floor(n / 2) % 6,
    t = (n % 2) / 2;
  return route[i].map((v, j) => v + (route[i + 1][j] - v) * t);
}
export function Simulation({
  seconds,
  player,
  lab,
  start,
  pause,
  reset,
}: {
  seconds: number;
  player: Player;
  lab: boolean;
  start: () => void;
  pause: () => void;
  reset: () => void;
}) {
  const [rays, R] = useState(true),
    [cam, C] = useState(true),
    [path, P] = useState(true),
    [robots, setRobots] = useState(3),
    [env, setEnv] = useState("Warehouse"),
    [rate, setRate] = useState(0.001),
    [speed, setSpeed] = useState(1);
  const n = seconds * speed,
    live = player === "running",
    carrying = n % 12 >= 4 && n % 12 < 10;
  return (
    <div className="sim-mode">
      <div className="sim-main">
        <div className="work-title">
          <Box />
          {lab ? "Robot training lab" : "Warehouse 01"}
          <span className="tag">Simulated</span>
          <div className="spacer" />
          {[
            [rays, R, ScanLine, "LiDAR"],
            [path, P, Navigation, "Pathfinding"],
            [cam, C, Camera, "Onboard camera"],
          ].map(([on, set, Ic, name]: any) => (
            <button
              className={"icon " + (on ? "accent" : "")}
              key={name}
              title={name}
              onClick={() => set(!on)}
            >
              <Ic />
            </button>
          ))}
        </div>
        <div className="warehouse">
          <svg viewBox="0 0 640 400">
            <defs>
              <pattern id="floor" width="24" height="24" patternUnits="userSpaceOnUse">
                <rect width="24" height="24" fill="#242b42" stroke="#303951" />
              </pattern>
            </defs>
            <rect
              x="30"
              y="30"
              width="580"
              height="347"
              rx="4"
              fill="url(#floor)"
              stroke="#4e5975"
              strokeWidth={5}
            />
            {env !== "Open floor" &&
              [143, 355].flatMap((x) =>
                [133, 254].map((y) => (
                  <g key={x + y} transform={`translate(${x} ${y})`}>
                    <rect
                      width="129"
                      height="44"
                      rx={4}
                      fill="#141826"
                      stroke="#597395"
                      strokeWidth="4"
                    />
                    {[0, 1, 2, 3].map((i) => (
                      <g key={i}>
                        <rect
                          x={6 + i * 31}
                          y={6}
                          width={25}
                          height={31}
                          fill="#bd815c"
                          stroke="#dcab7b"
                          strokeWidth={2}
                        />
                        <path d={`M${18 + i * 31} 7v29`} stroke="#f0cda4" strokeWidth={5} />
                      </g>
                    ))}
                  </g>
                )),
              )}
            <rect x={283} y={60} width={56} height={54} rx={4} fill="#f9a66d39" stroke="#f9a66d" />
            <rect x={494} y={306} width={56} height={54} rx={4} fill="#6aedc434" stroke="#6aedc4" />
            <text x={284} y={52} fill="#ffc49a" fontSize="12">
              PICK UP
            </text>
            <text x={494} y={291} fill="#76e9bd" fontSize="12">
              DELIVER
            </text>
            {path && (
              <polyline
                points={route.map((a) => a.join(",")).join(" ")}
                fill="none"
                stroke="#75baff"
                strokeWidth="3"
                strokeDasharray="6 6"
              />
            )}
            {Array.from({ length: lab ? robots : 1 }, (_, i) => {
              const [x, y] = location(n + (12 * i) / robots);
              return (
                <g key={i} transform={`translate(${x},${y})`}>
                  {rays &&
                    Array.from({ length: 24 }, (_, j) => (
                      <path
                        key={j}
                        d="M0 0 L0 69"
                        transform={`rotate(${15 * j + n * 3})`}
                        stroke="#5fdefd"
                        opacity=".37"
                      />
                    ))}
                  <image href={partImage("rover")} width="91" height="77" x="-45" y="-40" />
                  {n % 12 >= 4 && n % 12 < 10 && (
                    <rect
                      x="-10"
                      y="-21"
                      width="20"
                      height="20"
                      fill="#edab6a"
                      stroke="#f9cc95"
                      strokeWidth="2"
                    />
                  )}
                </g>
              );
            })}
          </svg>
          {cam && (
            <div className="camera">
              <span>CAM 01 · {live ? "LIVE" : "STANDBY"}</span>
              <svg viewBox="0 0 160 74">
                <path fill="#343e59" d="M0 0H160L93 35H67Z" />
                <path fill="#65708b" d="M0 74H160L93 35H67Z" />
                {Array.from({ length: 8 }, (_, i) => {
                  const f = 1 + ((i + n) % 8) * 0.44;
                  return (
                    <g key={i} transform={`translate(80 35) scale(${f})`}>
                      {[-1, 1].map((s) => (
                        <g key={s} transform={`scale(${s},1)`}>
                          <rect
                            x={12}
                            y={-9}
                            width={4}
                            height={15}
                            fill="#9b7055"
                            stroke="#364566"
                          />
                          <path d="M12 -4h4M12 1h4" stroke="#eeb989" />
                        </g>
                      ))}
                    </g>
                  );
                })}
                <path d="M80 74V40" stroke="#81e9d0" strokeDasharray="4 3" />
              </svg>
            </div>
          )}
        </div>
        <div className="metrics">
          {[
            ["Speed", live ? (0.64 * speed).toFixed(2) + " m/s" : "0 m/s"],
            ["Distance", (n * 0.64).toFixed(1) + " m"],
            ["Delivered", String(Math.floor(n / 12))],
            ["Payload", carrying ? "1 box" : "Empty"],
            ["Battery", Math.max(0, 100 - Math.floor(n / 14)) + "%"],
          ].map(([k, v]) => (
            <div key={k}>
              {k}
              <strong>{v}</strong>
            </div>
          ))}
        </div>
      </div>
      {lab && (
        <aside className="training scroll">
          <h3>Reinforcement learning</h3>
          <label>
            Environment
            <select value={env} onChange={(e) => setEnv(e.target.value)}>
              <option>Warehouse</option>
              <option>Open floor</option>
            </select>
          </label>
          <label>
            Robots · {robots}
            <input
              type="range"
              min="2"
              max="6"
              value={robots}
              onChange={(e) => setRobots(+e.target.value)}
            />
          </label>
          <label>
            Learning rate
            <input
              type="number"
              min="0.0001"
              max="1"
              step="0.0001"
              value={rate}
              onChange={(e) => setRate(+e.target.value)}
            />
          </label>
          <label>
            Training speed
            <select value={speed} onChange={(e) => setSpeed(+e.target.value)}>
              {[1, 2, 4, 8].map((v) => (
                <option key={v} value={v}>
                  {v}×
                </option>
              ))}
            </select>
          </label>
          <h4>Reward · episode {Math.floor(n / 3) + 1}</h4>
          <Chart reward count={n * rate * 1000} />
          <button className="primary" onClick={live ? pause : start}>
            {live ? "Pause" : "Start"} training
          </button>
          <button className="outline" onClick={reset}>
            Reset training
          </button>
          <small>Sample trajectories and rewards</small>
        </aside>
      )}
    </div>
  );
}
