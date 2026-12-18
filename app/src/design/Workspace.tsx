import { useEffect, useRef, useState, type ReactNode, type PointerEvent } from "react";
import { Box, Minus, Plus, Scan, Shapes, CircuitBoard } from "lucide-react";
import type { Point, Project } from "../lab";
import type { MeshData } from "../mesh";
import type { Layout } from "./pcb";
import { Preview } from "./Preview";

export type EditorProps = {
  doc: Project;
  save: (next: Project) => void;
  done: (id?: string) => void;
  notify: (message: string) => void;
};
export const round = (x: number) => Math.round(x * 1000) / 1000;
export function Numeric({
  label,
  value,
  min = -1000,
  max = 1000,
  onChange,
  unit = "mm",
}: {
  label: string;
  value: number;
  min?: number;
  max?: number;
  onChange: (next: number) => void;
  unit?: string;
}) {
  const [raw, setRaw] = useState(String(value));
  useEffect(() => setRaw(String(value)), [value]);
  return (
    <label className="design-number">
      {label}
      <span>
        <input
          type="number"
          value={raw}
          min={min}
          max={max}
          step="any"
          onChange={(e) => setRaw(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") e.currentTarget.blur();
          }}
          onBlur={() => {
            const n = Number(raw);
            const result =
              raw.trim() && Number.isFinite(n) ? Math.min(max, Math.max(min, round(n))) : value;
            setRaw(String(result));
            if (result !== value) onChange(result);
          }}
        />
        {unit}
      </span>
    </label>
  );
}
export function Workspace({
  pcb = false,
  width,
  height,
  scene,
  sketch,
  controls,
  instruction,
  onDraw,
  onHover,
  target,
}: {
  pcb?: boolean;
  width: number;
  height: number;
  scene?: Layout | MeshData;
  sketch: ReactNode;
  controls: ReactNode;
  instruction: ReactNode;
  onDraw: (p: Point) => void;
  target?: string;
  onHover?: (p?: Point) => void;
}) {
  const [preview, setPreview] = useState(false),
    [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const drag = useRef<{ x: number; y: number; base: Point; scale: number } | null>(null);
  const pad = Math.max(width, height) * 0.14;
  const w = (width + 2 * pad) / zoom,
    h = (height + 2 * pad) / zoom;
  const x = (pcb ? width / 2 : 0) + pan.x - w / 2,
    y = (pcb ? height / 2 : 0) + pan.y - h / 2;
  const view3d = preview && !!scene;
  function start(e: PointerEvent<SVGSVGElement>) {
    if (e.button !== 1 && !e.shiftKey) return;
    const svg = e.currentTarget;
    svg.setPointerCapture(e.pointerId);
    drag.current = { x: e.clientX, y: e.clientY, base: pan, scale: svg.getScreenCTM()!.a };
    e.preventDefault();
  }
  useEffect(() => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }, [target]);
  return (
    <div className="sim-mode design-mode">
      <div className="sim-main">
        <div className="work-title">
          {pcb ? <CircuitBoard /> : <Shapes />}
          {pcb ? "PCB designer" : "Mechanical CAD"}
          <span className="tag">{pcb ? "2 layers" : "mm"}</span>
          <div className="spacer" />
          <button className="outline" disabled={!scene} onClick={() => setPreview(!preview)}>
            <Box />
            {view3d ? "2D sketch" : "3D preview"}
          </button>
        </div>
        <div className="warehouse drafting">
          {view3d && scene ? (
            <Preview data={scene} />
          ) : (
            <>
              <svg
                viewBox={[x, y, w, h].join(" ")}
                aria-label={pcb ? "Board layout" : "Plate sketch"}
                onPointerDown={start}
                onPointerMove={(e) => {
                  if (!drag.current) {
                    if (onHover) {
                      const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(
                        e.currentTarget.getScreenCTM()!.inverse(),
                      );
                      onHover({ x: p.x, y: p.y });
                    }
                    return;
                  }
                  const { x, y, base, scale } = drag.current;
                  setPan({ x: base.x + (x - e.clientX) / scale, y: base.y + (y - e.clientY) / scale });
                }}
                onPointerLeave={() => onHover?.()}
                onLostPointerCapture={() => {
                  drag.current = null;
                }}
                onClick={(e) => {
                  if (e.shiftKey) return;
                  const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(
                    e.currentTarget.getScreenCTM()!.inverse(),
                  );
                  onDraw({ x: round(p.x), y: round(p.y) });
                }}
              >
                {sketch}
              </svg>
              <div className="design-zoom">
                <button title="Zoom out" disabled={zoom <= 0.5} onClick={() => setZoom(zoom / 2)}>
                  <Minus />
                </button>
                <button
                  title="Fit drawing"
                  onClick={() => {
                    setPan({ x: 0, y: 0 });
                    setZoom(1);
                  }}
                >
                  <Scan />
                </button>
                <button title="Zoom in" disabled={zoom >= 16} onClick={() => setZoom(zoom * 2)}>
                  <Plus />
                </button>
              </div>
            </>
          )}
        </div>
        <p className="instruction">{view3d ? "Drag to orbit · Scroll to zoom" : instruction}</p>
      </div>
      <aside className="training scroll">{controls}</aside>
    </div>
  );
}
