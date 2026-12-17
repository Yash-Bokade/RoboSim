import { useRef, useLayoutEffect, useState, type KeyboardEvent, type MouseEvent } from "react";
import {
  col,
  row,
  id,
  COLS,
  ROWS,
  delivery,
  pickup,
  racks,
  protectedCells,
  type Settings,
} from "./floor";
import { cast, type World } from "./warehouse";

const left = 40,
  top = 32,
  pitch = 28;
const cx = (c: number) => left + (col(c) + 0.5) * pitch;
const cy = (c: number) => top + (row(c) + 0.5) * pitch;

function Zone({ cell, name, color }: { cell: number; name: string; color: string }) {
  return (
    <g transform={`translate(${cx(cell)} ${cy(cell)})`}>
      <rect
        x={-14}
        y={-14}
        width={28}
        height={28}
        rx={4}
        fill={color}
        fillOpacity=".25"
        stroke={color}
        strokeWidth="2"
      />
      <text
        y={cell === pickup ? -21 : 29}
        textAnchor="middle"
        fill={color}
        fontSize="11"
        fontWeight="600"
      >
        {name}
      </text>
      <path
        d="M-8 -4 0 -8 8 -4V5L0 9 -8 5Z M-8 -4 0 0 8 -4 M0 0 V9"
        stroke={color}
        fill="none"
        strokeWidth="1.5"
      />
    </g>
  );
}

const team = ["#79c0ff", "#d0a1ff", "#78ebc6", "#f2ab7d", "#ff9baa", "#fce29e"];

export function MapView({
  world,
  config,
  edit,
  rays,
  paths,
  toggle,
}: {
  world: World;
  config: Settings;
  edit: boolean;
  rays: boolean;
  paths: boolean;
  toggle: (cell: number) => void;
}) {
  const [cursor, move] = useState(id(2, 8));
  const [focused, focus] = useState(false);
  function navigate(e: KeyboardEvent<SVGSVGElement>) {
    if (!edit) return;
    const x = col(cursor),
      y = row(cursor);
    switch (e.key) {
      case "ArrowUp":
        move(id(x, Math.max(0, y - 1)));
        break;
      case "ArrowRight":
        move(id(Math.min(COLS - 1, x + 1), y));
        break;
      case "ArrowDown":
        move(id(x, Math.min(ROWS - 1, y + 1)));
        break;
      case "ArrowLeft":
        move(id(Math.max(0, x - 1), y));
        break;
      case "Enter":
      case " ":
        toggle(cursor);
        break;
      default:
        return;
    }
    e.preventDefault();
  }
  function choose(event: MouseEvent<SVGSVGElement>) {
    if (!edit) return;
    const transform = event.currentTarget.getScreenCTM();
    if (!transform) return;
    const p = new DOMPoint(event.clientX, event.clientY).matrixTransform(transform.inverse());
    const x = Math.floor((p.x - left) / pitch),
      y = Math.floor((p.y - top) / pitch);
    if (x >= 0 && x < COLS && y >= 0 && y < ROWS) {
      move(id(x, y));
      toggle(id(x, y));
    }
  }
  return (
    <svg
      viewBox="0 0 640 400"
      role={edit ? "application" : "img"}
      tabIndex={edit ? 0 : undefined}
      onKeyDown={navigate}
      onFocus={() => focus(true)}
      onBlur={() => focus(false)}
      aria-label={
        edit
          ? `Use arrows to move and Space to toggle a barrier. Column ${col(cursor) + 1}, row ${row(cursor) + 1}.`
          : "Warehouse floor with live robot positions"
      }
      onClick={choose}
      style={{ cursor: edit ? "crosshair" : "default" }}
    >
      <defs>
        <pattern id="floor" x={left} y={top} width={pitch} height={pitch} patternUnits="userSpaceOnUse">
          <rect width={pitch} height={pitch} fill="#242b42" stroke={edit ? "#576890" : "#303951"} />
        </pattern>
      </defs>
      <rect
        x={left}
        y={top}
        width={COLS * pitch}
        height={ROWS * pitch}
        rx="4"
        fill="url(#floor)"
        stroke="#4e5975"
        strokeWidth={5}
      />
      {config.environment === "Warehouse" &&
        racks.map(({ x, y, w, h }) => (
          <g key={id(x, y)} transform={`translate(${left + x * pitch} ${top + y * pitch})`}>
            <rect
              width={w * pitch}
              height={h * pitch}
              rx="4"
              fill="#141826"
              stroke="#597395"
              strokeWidth="3"
            />
            {Array.from({ length: w }, (_, i) => (
              <g key={i} transform={`translate(${i * pitch} 0)`}>
                <rect
                  x={4}
                  y={6}
                  width={pitch - 8}
                  height={h * pitch - 12}
                  rx="1.5"
                  fill="#b57956"
                  stroke="#e5b58b"
                  strokeWidth="1.5"
                />
                <path d={`M${pitch / 2} 6V${h * pitch - 6}`} stroke="#f0cda4" strokeWidth={4} />
                <path d={`M4 28H${pitch - 4}`} stroke="#6d4b43" strokeWidth={2} />
              </g>
            ))}
          </g>
        ))}
      {edit &&
        [...protectedCells].map((c) => <circle key={c} cx={cx(c)} cy={cy(c)} r={3} fill="#79c0ff" />)}
      {config.obstacles.map((c) => (
        <g key={c} transform={`translate(${cx(c)} ${cy(c)})`}>
          <rect
            x={-13}
            y={-13}
            width={26}
            height={26}
            rx={3}
            fill="#663e51"
            stroke="#ff979b"
            strokeWidth="2"
          />
          <path d="M-7 -7L7 7M-7 7L7 -7" stroke="#ff979b" strokeWidth={3} />
        </g>
      ))}
      <Zone name="PICK UP" cell={pickup} color="#ffc49a" />
      <Zone name="DELIVER" cell={delivery} color="#76e9bd" />
      {world.robots.map((r, i) => {
        const x = left + r.x * pitch,
          y = top + r.y * pitch;
        return (
          <g key={i}>
            {paths && (
              <polyline
                points={[[x, y], ...r.route.slice(1).map((n) => [cx(n), cy(n)])]
                  .map((a) => a.join(","))
                  .join(" ")}
                fill="none"
                stroke={team[i]}
                strokeWidth={i ? 1.7 : 2.7}
                strokeDasharray="6 6"
                opacity={i ? 0.65 : 1}
              />
            )}
            {rays &&
              !i &&
              Array.from({ length: 36 }, (_, j) => {
                const { x: rx, y: ry } = cast(world, r, r.yaw + (j * Math.PI) / 18);
                const px = left + rx * pitch,
                  py = top + ry * pitch;
                return (
                  <g key={j}>
                    <path
                      d={`M${x} ${y}L${px} ${py}`}
                      stroke="#5fdefd"
                      strokeOpacity={j ? 0.24 : 0.92}
                      strokeWidth={j ? 1 : 1.8}
                    />
                    <circle cx={px} cy={py} r={1.6} fill="#5fdefd" />
                  </g>
                );
              })}
          </g>
        );
      })}
      {world.robots.map((r, i) => (
        <g key={i} transform={`translate(${left + r.x * pitch} ${top + r.y * pitch})`}>
          <title>
            Rover {i + 1} · {r.delivered} delivered
          </title>
          <g transform={`rotate(${(r.yaw * 180) / Math.PI})`}>
            <ellipse cy={2} rx={11} ry={10} fill="#101525" />
            <rect
              x="-9"
              y="-8"
              width="18"
              height="16"
              rx="4"
              fill="#151c2c"
              stroke={r.blocked ? "#ff738d" : team[i]}
              strokeWidth="2"
            />
            <path d="M-6 -9H5 M-6 9H5" stroke={team[i]} strokeWidth={3} />
            <path d="M9 -4 L14 0 L9 4Z" fill={team[i]} />
          </g>
          {r.carrying && (
            <rect width="12" height="12" x="-6" y="-6" rx="2" fill="#df995b" stroke="#ffddad" />
          )}
          <text
            fontSize="9"
            fontWeight="700"
            textAnchor="middle"
            y="3"
            fill={r.carrying ? "#231f1e" : team[i]}
          >
            {i + 1}
          </text>
        </g>
      ))}
      {edit && focused && (
        <rect
          x={cx(cursor) - 13}
          y={cy(cursor) - 13}
          width="26"
          height="26"
          rx="3"
          stroke="white"
          strokeWidth="2"
          strokeDasharray="4 2"
          fill="none"
        />
      )}
      <path d="M40 383V388H152V383" fill="none" stroke="#98aaca" strokeWidth="1.4" />
      <text x="96" y="383" fontSize="10" textAnchor="middle" fill="#a0b4d6">
        1 m
      </text>
    </svg>
  );
}

/** Ray-cast 74° pinhole camera. The height is 0.35 tiles. Project marks
 * on the ground plane behind the walls, then draw nearer surfaces over it. */
export function CameraView({ world, live }: { world: World; live: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const r = world.robots[0];
  useLayoutEffect(() => {
    const ctx = ref.current?.getContext("2d");
    if (!ctx) return;
    const c = Math.cos(r.yaw),
      s = Math.sin(r.yaw);
    ctx.fillStyle = "#303953";
    ctx.fillRect(0, 0, 160, 37);
    ctx.fillStyle = "#465674";
    ctx.fillRect(0, 37, 160, 37);
    for (let y = 38; y < 74; y++) {
      const depth = 37 / (y - 37);
      if (depth > 24) continue;
      for (let x = 0; x < 160; x += 2) {
        const side = depth * ((x + 1) / 80 - 1) * 0.75;
        const px = r.x + c * depth - s * side,
          py = r.y + s * depth + c * side;
        const cell = id(Math.floor(px), Math.floor(py));
        if (cell === pickup || cell === delivery)
          ctx.fillStyle = cell === pickup ? "#dc946a" : "#59b998";
        else if (px % 1 < 0.04 || py % 1 < 0.04) ctx.fillStyle = "#607191";
        else continue;
        ctx.fillRect(x, y, 2, 1);
      }
    }
    for (let x = 0; x < 160; x += 2) {
      const angle = Math.atan(((x + 1) / 80 - 1) * 0.75);
      const hit = cast(world, r, r.yaw + angle);
      const depth = Math.max(0.001, hit.range * Math.cos(angle));
      const top = 37 - Math.round((hit.kind === "rover" ? 9 : 46) / depth);
      const base = 37 + Math.round(37 / depth);
      const color = hit.kind === "rover" ? "#b393f4" : hit.kind === "shelf" ? "#d9a372" : "#84a7de";
      const along = hit.side ? hit.y : hit.x;
      const shade = (hit.side ? 0.84 : 1) * Math.max(0.28, 1 - depth / 22);
      ctx.fillStyle = "#181c32";
      ctx.fillRect(x, top, 2, base - top);
      ctx.globalAlpha = shade * (along % 1 < 0.06 ? 0.48 : 1);
      ctx.fillStyle = color;
      ctx.fillRect(x, top, 2, base - top);
      ctx.globalAlpha = 0.5;
      ctx.fillStyle = "#1c2741";
      ctx.fillRect(x, base - 1, 2, 2);
      if (hit.kind === "shelf") ctx.fillRect(x, Math.round((base + top) / 2), 2, 2);
      ctx.globalAlpha = 1;
    }
    ctx.fillStyle = "#ffffffcc";
    ctx.fillRect(75, 37, 11, 1);
    ctx.fillRect(80, 32, 1, 11);
  }, [r.x, r.y, r.yaw, world, world.tick]);
  return (
    <div className="camera">
      <span>CAM 01 · {live ? "LIVE" : "STANDBY"}</span>
      <canvas ref={ref} role="img" aria-label="Forward depth camera" width={160} height={74} />
    </div>
  );
}
