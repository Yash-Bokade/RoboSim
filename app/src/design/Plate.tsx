import { useMemo, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { blankSketch, commitSketch, outline, solid, unoMounts, type Feature, type Sketch } from "./cad";
import { Numeric, Workspace, type EditorProps } from "./Workspace";
import { limit } from "./validate";

const operations = [
  ["Subtract", "Subtract · hole"],
  ["Union", "Union · boss"],
  ["Intersect", "Intersect · crop"],
];
const defaultTool: Feature = { op: "Subtract", x: 0, y: 0, diameter: 5, height: 4 };

export function Plate({ doc, save, done, notify }: EditorProps) {
  const design = doc.cad ?? blankSketch;
  const { width, height, depth, shape, features, color } = design;
  const [tool, setTool] = useState(defaultTool);
  const [selected, select] = useState(-1);
  const feature = features[selected];
  const editing = feature ?? tool;
  const models = doc.items.filter((i) => i.kind === "custom" && !!i.sketch);
  const current = models.find((i) => i.id === design.target);
  const { mesh, error } = useMemo(() => {
    try {
      return { mesh: solid(design), error: "" };
    } catch (e) {
      return { mesh: undefined, error: (e as Error).message };
    }
  }, [design]);
  const border = useMemo(() => outline(design), [design]);
  function edit(changes: Partial<Sketch>) {
    save({ ...doc, cad: { ...design, ...changes } });
  }
  function changeFeature(changes: Partial<Feature>) {
    const next = { ...editing, ...changes };
    if (!feature) {
      setTool(next);
      return;
    }
    edit({ features: features.map((f, i) => (i === selected ? next : f)) });
  }
  function insert(x: number, y: number) {
    if (features.length >= limit.features) {
      notify("This sketch has reached its feature limit.");
      return;
    }
    // Repeat the dimensions of the selected feature when placing another.
    const next = { ...editing, x, y };
    edit({ features: [...features, next] });
    setTool({ ...next, x: 0, y: 0 });
    select(features.length);
  }
  function commit() {
    if (!mesh) return;
    if (!current && doc.items.length >= 500) {
      notify("Project part limit reached.");
      return;
    }
    const next = commitSketch(doc, design, mesh, "plate_" + Date.now());
    save(next);
    done(next.cad.target);
    notify(current ? "Updated plate in Build" : "Added plate to Build");
  }
  const size = Math.max(width, height);
  const label = size * 0.031;
  const drawing = (
    <>
      <g strokeWidth={size * 0.002} stroke="#9ebdec" strokeDasharray={size * 0.012 + " " + size * 0.009}>
        {shape === "Rectangle" ? (
          <rect x={-width / 2} y={-height / 2} width={width} height={height} fill="none" />
        ) : (
          <ellipse rx={width / 2} ry={height / 2} fill="none" />
        )}
      </g>
      <polygon
        points={border.map((p) => p.x + "," + p.y).join(" ")}
        fill={color}
        fillOpacity={0.6}
        stroke="#97c1ff"
        strokeWidth={size * 0.004}
      />
      <g stroke="#b4cdfb" strokeWidth={size * 0.0018} opacity=".7" pointerEvents="none">
        <path
          d={`M${-width / 2} 0h${width}M0 ${-height / 2}v${height}`}
          strokeDasharray={size * 0.018 + " " + size * 0.01}
        />
        <path
          d={`M${-width / 2} ${-height / 2 - label} h${width} M${-width / 2 - label} ${-height / 2} v${height}`}
        />
      </g>
      <g fill="#bdd6ff" fontSize={label} textAnchor="middle" pointerEvents="none">
        <text y={-height / 2 - label * 1.6}>{width} mm</text>
        <text transform="rotate(-90)" y={-width / 2 - label * 1.6}>
          {height} mm
        </text>
      </g>
      {features.map(({ x, y, diameter, op }, i) => (
        <g
          key={i}
          onClick={(e) => {
            e.stopPropagation();
            if (!e.shiftKey) select(i);
          }}
        >
          <circle
            cx={x}
            cy={y}
            r={diameter / 2}
            fill={op === "Intersect" ? "none" : op === "Union" ? "#9ac6ff" : "#141827"}
            stroke={i === selected ? "#ffd89a" : "#cde0ff"}
            strokeWidth={size * (i === selected ? 0.005 : 0.0025)}
            strokeDasharray={op === "Intersect" ? ".8 .6" : undefined}
          >
            <title>
              {op} · Ø{diameter} mm
            </title>
          </circle>
          <path
            d={`M${x - label * 0.22} ${y}h${label * 0.44}M${x} ${y - label * 0.22}v${label * 0.44}`}
            stroke="#bcd8ff"
            strokeWidth={size * 0.0015}
            pointerEvents="none"
          />
        </g>
      ))}
    </>
  );
  const controls = (
    <>
      <h3>Sketch</h3>
      {!!models.length && (
        <label>
          Edit plate
          <select
            value={current?.id ?? ""}
            onChange={(e) => {
              const target = models.find((i) => i.id === e.target.value);
              save({ ...doc, cad: target ? { ...target.sketch!, target: target.id } : blankSketch });
              select(-1);
            }}
          >
            <option value="">New plate</option>
            {models.map((i, index) => (
              <option value={i.id} key={i.id}>
                {index + 1} · {i.name}
              </option>
            ))}
          </select>
        </label>
      )}
      <div className="design-row">
        <select
          aria-label="Profile"
          value={shape}
          onChange={(e) => edit({ shape: e.target.value as Sketch["shape"] })}
        >
          <option>Rectangle</option>
          <option>Ellipse</option>
        </select>
        <input
          type="color"
          aria-label="Plate color"
          value={color}
          onChange={(e) => edit({ color: e.target.value })}
        />
      </div>
      <div className="design-row">
        <Numeric label="Width" min={1} max={500} value={width} onChange={(width) => edit({ width })} />
        <Numeric
          label="Height"
          min={1}
          max={500}
          value={height}
          onChange={(height) => edit({ height })}
        />
      </div>
      <Numeric
        label="Extrusion"
        min={0.1}
        max={500}
        value={depth}
        onChange={(depth) => edit({ depth })}
      />
      <button className="primary" onClick={commit} disabled={!mesh}>
        {current ? "Update plate" : "Add to Build"}
      </button>
      {error && (
        <p role="alert" className="design-error">
          {error}
        </p>
      )}
      <h3>Features · {features.length}</h3>
      <label>
        Selection
        <select value={feature ? selected : -1} onChange={(e) => select(+e.target.value)}>
          <option value={-1}>New feature</option>
          {features.map((f, i) => (
            <option value={i} key={i}>
              {i + 1} · {f.op} · Ø{f.diameter}
            </option>
          ))}
        </select>
      </label>
      <label>
        Boolean operation
        <select
          value={editing.op}
          onChange={(e) => changeFeature({ op: e.target.value as Feature["op"] })}
        >
          {operations.map(([value, text]) => (
            <option value={value} key={value}>
              {text}
            </option>
          ))}
        </select>
      </label>
      <div className="design-row">
        <Numeric
          label="Diameter"
          value={editing.diameter}
          min={0.1}
          max={1000}
          onChange={(diameter) => changeFeature({ diameter })}
        />
        {editing.op === "Union" && (
          <Numeric
            label="Rise"
            value={editing.height}
            min={0.1}
            max={500}
            onChange={(height) => changeFeature({ height })}
          />
        )}
      </div>
      <div className="design-row">
        <Numeric label="Center X" value={editing.x} onChange={(x) => changeFeature({ x })} />
        <Numeric label="Center Z" value={editing.y} onChange={(y) => changeFeature({ y })} />
      </div>
      {feature ? (
        <div className="design-row">
          <button
            className="outline"
            onClick={() => {
              setTool({ ...editing, x: 0, y: 0 });
              select(-1);
            }}
          >
            <Plus />
            New
          </button>
          <button
            className="outline"
            onClick={() => {
              edit({ features: features.filter((_, i) => i !== selected) });
              select(-1);
            }}
          >
            <Trash2 />
            Delete
          </button>
        </div>
      ) : (
        <button className="outline" onClick={() => insert(tool.x, tool.y)}>
          Place at coordinates
        </button>
      )}
      <button
        className="outline"
        disabled={
          features.length > limit.features - 4 ||
          unoMounts.some((m) => features.some((f) => f.x === m.x && f.y === m.y))
        }
        onClick={() => {
          edit({ features: [...features, ...unoMounts] });
          select(-1);
        }}
      >
        Add Uno mounting holes
      </button>
      <p>
        Use the plate center as the origin. The Uno pattern uses four 3.2 mm holes from the Arduino Rev3e
        drawing.
      </p>
    </>
  );
  return (
    <Workspace
      width={width}
      height={height}
      scene={mesh}
      sketch={drawing}
      controls={controls}
      instruction={error || "Click to place a feature · Select a circle to edit · Shift-drag to pan"}
      onDraw={({ x, y }) => {
        if (Math.abs(x) <= width / 2 && Math.abs(y) <= height / 2) insert(x, y);
        else select(-1);
      }}
      target={current?.id}
    />
  );
}
