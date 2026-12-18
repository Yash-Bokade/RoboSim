import { useEffect, useMemo, useState } from "react";
import { Download, RotateCw } from "lucide-react";
import type { Point } from "../lab";
import { boardLayout, exportPcb, type Board, type Layer, type Placement, type Via } from "./pcb";
import { limit } from "./validate";
import { Workspace, Numeric, round, type EditorProps } from "./Workspace";

const copper = { top: "#ff9673", bottom: "#6dabff" };
const line = (a: Point, b: Point) => `M${a.x} ${a.y}L${b.x} ${b.y}`;
type Route = { from: string; bends: Point[] };

export function BoardEditor({ doc, save, notify }: EditorProps) {
  const layout = useMemo(() => boardLayout(doc), [doc]);
  const { board, pads, parts, segments, unrouted, errors } = layout;
  const { width, height, placements, traces, vias } = board;
  const [tool, setTool] = useState("Route");
  const [layer, setLayer] = useState<Layer>("top");
  const [traceWidth, setWidth] = useState(0.3);
  const [grid, setGrid] = useState(0.5);
  const [selected, select] = useState("");
  const [draft, setDraft] = useState<Route>();
  const [showChecks, check] = useState(false);
  const [hover, setHover] = useState("");
  const [cursor, setCursor] = useState<Point>();
  const current = parts.find((p) => p.id === selected) ?? parts[0];
  const start = draft && pads.get(draft.from);
  const touched = pads.get(hover) ?? start;
  function update(changes: Partial<Board>) {
    save({ ...doc, pcb: { ...board, ...changes } });
  }
  function move(change: Partial<Placement>) {
    if (current)
      update({ placements: { ...placements, [current.id]: { ...placements[current.id], ...change } } });
  }
  function cancel() {
    setDraft(undefined);
    setCursor(undefined);
  }
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (e.key === "Escape") cancel();
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  useEffect(() => {
    if (!start) cancel();
  }, [start]);
  function route(to: string, via?: Via) {
    if (!start || !draft) {
      if (via) update({ vias: [...vias, via] });
      setDraft({ from: to, bends: [] });
      return;
    }
    if (start.id === to) {
      cancel();
      return;
    }
    if (
      traces.length >= limit.traces ||
      traces.reduce((n, t) => n + t.bends.length + 1, draft.bends.length + 1) > limit.segments
    ) {
      notify("This board has reached its route limit.");
      return;
    }
    update({
      traces: [...traces, { ...draft, to, layer, width: traceWidth }],
      vias: via ? [...vias, via] : vias,
    });
    if (via) {
      setDraft({ from: via.id, bends: [] });
      setLayer(layer === "top" ? "bottom" : "top");
      setTool("Route");
    } else cancel();
  }
  function snapped(raw: Point) {
    const snap = (n: number) => (grid ? round(Math.round(n / grid) * grid) : n);
    return { x: snap(raw.x), y: snap(raw.y) };
  }
  function place(raw: Point) {
    const p = snapped(raw);
    if (p.x < 0 || p.y < 0 || p.x > width || p.y > height) {
      cancel();
      return;
    }
    if (tool === "Move") {
      move(p);
      return;
    }
    if (tool === "Via") {
      if (vias.length >= limit.vias) {
        notify("This board has reached its via limit.");
        return;
      }
      const id = "via_" + Date.now();
      route(id, { ...p, id });
      setTool("Route");
    } else if (tool === "Route" && start && draft) {
      if (draft.bends.length >= limit.bends) {
        notify("Finish this trace before placing more bends.");
        return;
      }
      setDraft({ ...draft, bends: [...draft.bends, p] });
    }
  }
  function remove(index: number) {
    update({ traces: traces.filter((_, i) => i !== index) });
  }
  function exportBoard() {
    try {
      const blob = new Blob([new Uint8Array(exportPcb(doc))], { type: "application/zip" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "RoboSim-PCB.zip";
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
    } catch (e) {
      check(true);
      notify((e as Error).message);
    }
  }
  const instruction =
    tool === "Move"
      ? "Select a footprint, then click its new center or enter coordinates."
      : tool === "Erase"
        ? "Click a trace or via to remove it. Removing a via deletes all its traces."
        : tool === "Via"
          ? "Place a plated via on the board. Routing through it switches copper layers."
          : start
            ? "Click for a bend, select a pad to finish or press Esc to cancel."
            : "Connect pads along the dashed guides · Shift-drag to pan";
  const drawing = (
    <>
      <rect width={width} height={height} fill="#113f39" stroke="#60dba0" strokeWidth={0.25} />
      <rect
        x=".3"
        y=".3"
        width={width - 0.6}
        height={height - 0.6}
        stroke="#8adeb6"
        fill="none"
        strokeWidth=".08"
        strokeDasharray="1 .5"
        opacity=".7"
      />
      {parts.map((part, i) => {
        const x = part.x - part.width / 2,
          y = part.y - part.height / 2;
        const focus = current === part;
        return (
          <g
            key={part.id}
            className={tool === "Move" ? "design-selectable" : ""}
            onClick={(e) => {
              if (tool === "Move") {
                e.stopPropagation();
                select(part.id);
              }
            }}
          >
            <title>
              {part.name} · {part.type}
            </title>
            <rect
              x={x}
              y={y}
              width={part.width}
              height={part.height}
              rx=".3"
              fill={focus ? "#286a60" : "#184d46"}
              stroke={focus ? "#bcf5d2" : "#78bba6"}
              strokeWidth=".15"
            />
            <text x={x} y={y - 0.9} fill={focus ? "#fff" : "#afdfd0"} fontSize="1.8">
              {i + 1} · {part.name.slice(0, 18)}
            </text>
          </g>
        );
      })}
      {unrouted.map(([a, b], i) => (
        <path
          key={i}
          d={line(a, b)}
          stroke={a.net === touched?.net ? "#fff" : "#b2f3dd"}
          opacity=".7"
          strokeWidth=".18"
          strokeDasharray="1 .7"
          pointerEvents="none"
        />
      ))}
      {segments.map(({ a, b, layer: l, width: w, trace, net }, i) => (
        <g
          key={i}
          className={tool === "Erase" ? "design-selectable" : ""}
          pointerEvents={tool === "Erase" ? "auto" : "none"}
          onClick={(e) => {
            e.stopPropagation();
            remove(trace);
          }}
        >
          <title>
            Trace {trace + 1} · {net} · {w} mm
          </title>
          <path d={line(a, b)} stroke="transparent" strokeWidth={Math.max(w, 1.5)} />
          <path
            d={line(a, b)}
            stroke={copper[l]}
            strokeWidth={w}
            opacity={layer === l ? 1 : 0.68}
            strokeLinecap="round"
          />
        </g>
      ))}
      {start && draft && (
        <polyline
          fill="none"
          stroke={copper[layer]}
          strokeWidth={traceWidth}
          points={[start, ...draft.bends].map((p) => p.x + "," + p.y).join(" ")}
          pointerEvents="none"
        />
      )}
      {start && draft && cursor && (
        <path
          d={line(draft.bends.at(-1) ?? start, pads.get(hover) ?? snapped(cursor))}
          stroke={copper[layer]}
          strokeWidth={traceWidth}
          strokeDasharray="1 .45"
          pointerEvents="none"
        />
      )}
      {[...pads.values()].map((p) => {
        const via = p.pin === "Via",
          active = start === p || p === touched;
        return (
          <g
            key={p.id}
            aria-label={p.id}
            className="design-pad"
            onMouseEnter={() => setHover(p.id)}
            onMouseLeave={() => setHover("")}
            onClick={(e) => {
              e.stopPropagation();
              if (e.shiftKey) return;
              if (tool === "Erase" && via) {
                update({
                  vias: vias.filter((v) => v.id !== p.id),
                  traces: traces.filter((t) => t.from !== p.id && t.to !== p.id),
                });
              } else if (tool === "Move" && !via) {
                select(p.id.split(".")[0]);
              } else if (tool === "Route") route(p.id);
            }}
          >
            <title>
              {p.id} · {p.net ?? "unassigned"}
            </title>
            <circle cx={p.x} cy={p.y} r={1.18} fill="transparent" />
            <circle
              cx={p.x}
              cy={p.y}
              r={p.diameter / 2}
              strokeWidth=".15"
              stroke={active ? "#fff" : "#bb9046"}
              fill={
                active
                  ? "white"
                  : start?.net && p.net === start.net
                    ? "#70ffbf"
                    : via
                      ? "#c0cdec"
                      : "#efc75a"
              }
            />
            <circle cx={p.x} cy={p.y} r={p.drill / 2} fill="#0d1e27" />
          </g>
        );
      })}
      <text
        x={width / 2}
        y={height + Math.max(width, height) * 0.06}
        textAnchor="middle"
        fontSize={Math.max(width, height) * 0.024}
        fill="#96d2bb"
      >
        {width} × {height} mm
      </text>
    </>
  );
  const controls = (
    <>
      <h3>Board tools</h3>
      <div className="design-row">
        <Numeric label="Width" min={5} max={500} value={width} onChange={(width) => update({ width })} />
        <Numeric
          label="Height"
          min={5}
          max={500}
          value={height}
          onChange={(height) => update({ height })}
        />
      </div>
      <label>
        Layer
        <select value={layer} onChange={(e) => setLayer(e.target.value as Layer)}>
          <option value="top">Top copper</option>
          <option value="bottom">Bottom copper</option>
        </select>
      </label>
      <div className="design-row">
        <label>
          Tool
          <select
            value={tool}
            onChange={(e) => {
              if (["Erase", "Move"].includes(e.target.value)) cancel();
              setTool(e.target.value);
            }}
          >
            {["Route", "Via", "Move", "Erase"].map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </label>
        <label>
          Snap
          <select value={grid} onChange={(e) => setGrid(+e.target.value)}>
            {[0, 0.1, 0.5, 1, 1.27, 2.54].map((n) => (
              <option key={n} value={n}>
                {n ? n + " mm" : "Off"}
              </option>
            ))}
          </select>
        </label>
      </div>
      <Numeric label="Trace width" min={0.15} max={3} value={traceWidth} onChange={setWidth} />
      <p>
        {traces.length} traces · {vias.length} vias · {unrouted.length} unrouted
      </p>
      {draft && start ? (
        <div className="design-row">
          <button
            className="outline"
            disabled={!draft.bends.length}
            onClick={() => setDraft({ ...draft, bends: draft.bends.slice(0, -1) })}
          >
            Undo bend
          </button>
          <button className="outline" onClick={cancel}>
            Cancel route
          </button>
        </div>
      ) : (
        <button className="outline" disabled={!traces.length} onClick={() => remove(traces.length - 1)}>
          Undo trace
        </button>
      )}
      <button className="primary" onClick={() => check(!showChecks)}>
        {showChecks ? "Hide checks" : "Run design checks"}
      </button>
      {showChecks && (
        <div className="design-checks scroll" role="status">
          {errors.length ? (
            errors.slice(0, 100).map((e) => (
              <p key={e} className="design-error">
                {e}
              </p>
            ))
          ) : (
            <p className="design-valid">Checks passed · All nets routed</p>
          )}
          {errors.length > 100 && <p>Showing first 100 issues</p>}
          <p>0.20 mm copper spacing · 0.30 mm edge clearance</p>
        </div>
      )}
      <button className="outline" onClick={exportBoard}>
        <Download />
        Gerber + drill ZIP
      </button>
      {current && (
        <>
          <h3>Placement</h3>
          <label>
            Footprint
            <select
              value={current.id}
              onChange={(e) => {
                select(e.target.value);
                setTool("Move");
                cancel();
              }}
            >
              {parts.map((p, i) => (
                <option key={p.id} value={p.id}>
                  {i + 1} · {p.name}
                </option>
              ))}
            </select>
          </label>
          <p>{current.type}</p>
          <div className="design-row">
            <Numeric label="Center X" value={current.x} onChange={(x) => move({ x })} />
            <Numeric label="Center Y" value={current.y} onChange={(y) => move({ y })} />
          </div>
          <button
            className="outline"
            onClick={() => move({ rotation: ((current.rotation + 90) % 360) as Placement["rotation"] })}
          >
            <RotateCw />
            Rotate · {current.rotation}°
          </button>
        </>
      )}
      {traces.length > 0 && (
        <details>
          <summary>Trace list</summary>
          {traces.map((t, i) => (
            <button
              className="outline design-trace"
              key={i}
              title={t.from + " → " + t.to}
              onClick={() => remove(i)}
            >
              Delete {i + 1} · {t.layer} · {t.width} mm
            </button>
          ))}
        </details>
      )}
      <p>
        Define nets in Wire. Modules use 2.54 mm breakout headers. Check the pin map and datasheets
        before fabrication.
      </p>
    </>
  );
  return (
    <Workspace
      pcb
      width={width}
      height={height}
      scene={layout}
      sketch={drawing}
      onHover={start ? setCursor : undefined}
      controls={controls}
      instruction={hover ? `${hover} · ${touched?.net ?? "Unassigned"}` : instruction}
      onDraw={place}
    />
  );
}
