import { useLayoutEffect, useRef, useState, type PointerEvent as Pointer } from "react";
import {
  Check,
  GripHorizontal,
  Grid2X2,
  Minus,
  Plus,
  Scan,
  Trash2,
  RotateCcw,
  Cable,
  TriangleAlert,
} from "lucide-react";
import {
  catalog,
  colors,
  desc,
  component,
  partImage,
  type Item,
  type Link,
  type Point,
  type Project,
} from "./lab";
import "./wire.css";
import type { SignalFrame } from "./live";
import { Breadboard } from "./circuits/Breadboard";
import { voltageLabel } from "./circuits/MeterControls";

type Node = Point & { item: Item; width: number; height: number; ports: Port[] };
type Port = Point & { name: string; side: number; alias?: boolean; top?: number; bottom?: number };
type Grip = { at: Point; pointer: number; moved: boolean } & (
  | { kind: "pan"; origin: Point }
  | { kind: "node"; node: Node }
  | { kind: "pin"; port: Port; previous: string; replace?: number }
  | { kind: "curve"; index: number; offset: Point }
);
const add = (a: Point, b: Point) => ({ x: a.x + b.x, y: a.y + b.y });
const diff = (a: Point, b: Point) => ({ x: a.x - b.x, y: a.y - b.y });
const mid = (a: Point, b: Point) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
const origin = { x: 0, y: 0 };
const places: Record<string, Point> = {
  uno: { x: 302, y: 4 },
  sonar: { x: 0, y: 0 },
  bread: { x: 0, y: 167 },
  lidar: { x: 0, y: 374 },
  led: { x: 674, y: 0 },
  led2: { x: 674, y: 140 },
  led3: { x: 674, y: 280 },
};
const byKind = (kind: string) => {
  const pins = catalog[kind].pins;
  if (kind === "uno")
    return [
      ["5V", "D7", "D8", "GND", "3V3", "VIN", "A0", "A1", "A2", "A3", "A4", "A5"],
      ["D13", "D12", "D11", "GND", "D10", "D9", "D6", "D5", "D4", "D3", "D2", "D1", "D0"],
    ];
  if (kind === "bread") return [pins.slice(6), pins.slice(0, 6)];
  if (["sonar", "lidar"].includes(kind)) return [[], pins];
  if (pins.length <= 4) return [pins, []];
  return [pins.slice(0, Math.ceil(pins.length / 2)), pins.slice(Math.ceil(pins.length / 2))];
};
function nodeFor(item: Item, extra: string[] = []): Node {
  const sides = byKind(item.kind),
    big = item.kind === "uno";
  if (item.kind === "bread") {
    for (const pin of extra) {
      if (pin.startsWith(item.id + ".")) {
        const name = pin.split(".")[1];
        if (!sides.some((side) => side.includes(name)))
          sides[+(sides[0].length > sides[1].length)].push(name);
      }
    }
  }
  const both = sides.every((s) => s.length),
    width = big ? 260 : both ? 215 : 187;
  const count = Math.max(...sides.map((s) => s.length)),
    pitch = big ? 30 : 24,
    height = Math.max(108, 50 + pitch * count);
  const ports = sides.flatMap((list, j) =>
    list.map((pin, i) => ({
      name: item.id + "." + pin,
      side: j ? 1 : -1,
      x: j ? width : 0,
      y: 42 + (height - 48 - count * pitch) / 2 + pitch * (i + 0.5),
      alias: big && j === 1 && pin === "GND",
    })),
  );
  return { item, width, height, ports, ...(item.schematic || places[item.id] || origin) };
}
function layout(items: Item[], extra: string[]) {
  const nodes = items
    .filter((i) => i.id !== "wire" && catalog[i.kind].pins.length)
    .map((i) => nodeFor(i, extra));
  const placed = nodes.filter((n) => places[n.item.id] || n.item.schematic);
  for (const node of nodes) {
    if (places[node.item.id] || node.item.schematic) continue;
    // Fill the free space in columns without shifting existing parts on insert.
    const slots = [
      { x: 674, y: 420 },
      { x: 302, y: 0 },
      { x: 0, y: 0 },
      { x: 674, y: 0 },
    ];
    for (let i = 0; i <= placed.length; i++)
      slots.push({ x: 302 + ((i % 5) - 2) * 332, y: Math.floor(i / 5) * 500 });
    const spot = slots.find((p) =>
      placed.every(
        (b) =>
          p.x + node.width + 26 < b.x ||
          b.x + b.width + 26 < p.x ||
          p.y + node.height + 22 < b.y ||
          b.y + b.height + 22 < p.y,
      ),
    ) || { x: 302, y: placed.length * 510 };
    Object.assign(node, spot);
    placed.push(node);
  }
  return nodes;
}
function endpoints(nodes: Node[]) {
  const ports = new Map<string, Port[]>();
  nodes.forEach((n) =>
    n.ports.forEach((p) =>
      ports.set(p.name, [
        ...(ports.get(p.name) || []),
        { ...p, ...add(n, p), top: n.y, bottom: n.y + n.height },
      ]),
    ),
  );
  return ports;
}
function route(a: Port, b: Port, bend?: Point) {
  const same = a.name.split(".")[0] === b.name.split(".")[0];
  const reach = Math.max(48, Math.min(165, Math.abs(a.x - b.x) * 0.51));
  const middle = mid(a, b);
  const edge =
    middle.y < ((a.top || 0) + (a.bottom || 0)) / 2 ? (a.top || 0) - 24 : (a.bottom || 0) + 24;
  const auto = same
    ? a.side === b.side
      ? { x: a.side * (54 + Math.abs(a.y - b.y) * 0.14), y: 0 }
      : { x: 0, y: edge - middle.y }
    : origin;
  const center = add(middle, bend || auto);
  const tangent =
    a.side === b.side
      ? {
          x: 0,
          y: Math.max(17, Math.min(88, Math.abs(a.y - b.y) * 0.27)) * Math.sign(b.y - a.y || 1),
        }
      : { x: a.side * Math.min(96, Math.abs(a.x - b.x) * 0.2), y: 0 };
  const c1 = `${a.x + a.side * reach} ${a.y}`,
    c2 = `${b.x + b.side * reach} ${b.y}`;
  // Route opposite rails around the board instead of hiding the lead beneath it.
  const d =
    same && a.side !== b.side
      ? `M${a.x} ${a.y} C${a.x + a.side * 60} ${a.y} ${a.x + a.side * 70} ${center.y} ${a.x} ${center.y} L${center.x} ${center.y} ${b.x} ${center.y} C${b.x + b.side * 70} ${center.y} ${b.x + b.side * 60} ${b.y} ${b.x} ${b.y}`
      : !bend && !same && a.side !== b.side
        ? `M${a.x} ${a.y} C${c1} ${c2} ${b.x} ${b.y}`
        : `M${a.x} ${a.y} C${c1} ${center.x - tangent.x} ${center.y - tangent.y} ${center.x} ${center.y} C${center.x + tangent.x} ${center.y + tangent.y} ${c2} ${b.x} ${b.y}`;
  return { d, center, offset: bend || auto };
}
interface Props {
  doc: Project;
  frame: SignalFrame;
  selected: string;
  select: (id: string) => void;
  remove: () => void;
  add: (s: string, p?: Point) => void;
  save: (p: Project) => void;
  start: string;
  setStart: (s: string) => void;
}
export default function Wire({
  doc,
  frame,
  selected,
  select,
  remove,
  add: addPart,
  save,
  start,
  setStart,
}: Props) {
  const [picker, showPicker] = useState(false);
  const [color, paint] = useState(colors[0]),
    [error, report] = useState(""),
    [index, choose] = useState(-1);
  const [view, setView] = useState({ ...origin, z: 1 }),
    [cursor, setCursor] = useState<Point | null>(null),
    [target, aim] = useState("");
  const [moving, move] = useState<Node | null>(null),
    [bend, setBend] = useState<Point | undefined>();
  const host = useRef<HTMLDivElement>(null),
    grip = useRef<Grip | null>(null);
  const boards = doc.items.filter((i) => i.kind === "bread");
  const nodes = layout(doc.items, [start, ...doc.links.flatMap((l) => [l.from, l.to])]).map((n) =>
      moving?.item.id === n.item.id ? moving : n,
    ),
    ports = endpoints(nodes);
  const find = (name: string, toward?: Point) => {
    const options = ports.get(name);
    return options?.find((o) => toward && (toward.x - o.x) * o.side > 0) || options?.[0];
  };
  const selectedWire = doc.links[index];
  const paths = doc.links.map((link, i) => {
    const b = find(link.to, find(link.from)),
      a = find(link.from, b);
    if (!a || !b) return null;
    return { link, a, b, ...route(a, b, index === i && bend ? bend : link.bend) };
  });
  function fit() {
    const el = host.current;
    if (!el) return;
    const x = Math.min(...nodes.map((n) => n.x)),
      y = Math.min(...nodes.map((n) => n.y)),
      right = Math.max(...nodes.map((n) => n.x + n.width)),
      bottom = Math.max(...nodes.map((n) => n.y + n.height));
    if (!nodes.length) {
      setView({ ...origin, z: 1 });
      return;
    }
    const z = Math.max(
      0.12,
      Math.min((el.clientWidth - 92) / (right - x), (el.clientHeight - 56) / (bottom - y), 1.17),
    );
    setView({
      x: (el.clientWidth - (right + x) * z) / 2,
      y: (el.clientHeight - (bottom + y) * z) / 2,
      z,
    });
  }
  const fitNow = useRef(fit);
  fitNow.current = fit;
  useLayoutEffect(() => {
    const observer = new ResizeObserver(() => fitNow.current());
    observer.observe(host.current!);
    return () => observer.disconnect();
  }, []);
  const count = useRef(0);
  useLayoutEffect(() => {
    if (
      !count.current ||
      (nodes.length > count.current && !doc.items.find((i) => i.id === selected)?.schematic)
    )
      fit();
    if (nodes.length !== count.current) choose(-1);
    count.current = nodes.length;
  }, [nodes.length]);
  function zoom(
    factor: number,
    p = { x: host.current!.clientWidth / 2, y: host.current!.clientHeight / 2 },
  ) {
    setView((v) => {
      const z = Math.max(0.12, Math.min(3, v.z * factor));
      return { x: p.x - ((p.x - v.x) * z) / v.z, y: p.y - ((p.y - v.y) * z) / v.z, z };
    });
  }
  const local = (e: { clientX: number; clientY: number }) => {
    const rect = host.current!.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  };
  const world = (e: { clientX: number; clientY: number }) => {
    const p = diff(local(e), view);
    return { x: p.x / view.z, y: p.y / view.z };
  };
  const updateNode = (n: Node, p: Point) =>
    save({
      ...doc,
      items: doc.items.map((i) =>
        i.id === n.item.id ? { ...i, schematic: { x: Math.round(p.x), y: Math.round(p.y) } } : i,
      ),
    });
  function changeWire(i: number, edit: Partial<Link>) {
    save({ ...doc, links: doc.links.map((l, k) => (k === i ? { ...l, ...edit } : l)) });
  }
  function clear() {
    setStart("");
    aim("");
    report("");
    setCursor(null);
    grip.current = null;
    move(null);
    setBend(undefined);
  }
  function unlink() {
    if (selectedWire) save({ ...doc, links: doc.links.filter((_, k) => k !== index) });
    else if (nodes.some((n) => n.item.id === selected)) remove();
    choose(-1);
    clear();
  }
  function connect(from: string, to: string, replace?: number) {
    clear();
    if (!from || from === to) {
      setStart(from ? "" : to);
      return;
    }
    const duplicate = doc.links.findIndex(
      (l, i) => i !== replace && [l.from, l.to].includes(from) && [l.from, l.to].includes(to),
    );
    if (duplicate >= 0) {
      report("These pins are already connected.");
      choose(duplicate);
      return;
    }
    const link = { from, to, color: replace == null ? color : doc.links[replace].color };
    if (replace != null) {
      changeWire(replace, { ...link, bend: undefined });
      choose(replace);
    } else {
      save({ ...doc, links: [...doc.links, link] });
      paint(colors[(colors.indexOf(color) + 1) % colors.length]);
      choose(-1);
    }
  }
  function begin(e: Pointer, g: Grip) {
    e.stopPropagation();
    host.current!.focus({ preventScroll: true });
    host.current!.setPointerCapture(e.pointerId);
    grip.current = g;
    report("");
    if (g.kind === "curve") {
      choose(g.index);
      setStart("");
    }
    if (g.kind === "pin") {
      setStart(g.port.name);
      choose(g.replace ?? -1);
      setCursor(null);
    }
    if (g.kind === "node") {
      select(g.node.item.id);
      choose(-1);
      setStart("");
    }
  }
  const base = (e: Pointer) => ({ at: world(e), pointer: e.pointerId, moved: false });
  function near(e: Pointer) {
    const name = document
      .elementFromPoint?.(e.clientX, e.clientY)
      ?.closest<HTMLElement>("[data-pin]")?.dataset.pin;
    if (name) return name;
    const p = world(e);
    let nearest = "",
      dist = 15 / view.z;
    for (const pins of ports.values())
      for (const pin of pins) {
        const d = Math.hypot(p.x - pin.x, p.y - pin.y);
        if (d < dist) {
          dist = d;
          nearest = pin.name;
        }
      }
    return nearest;
  }
  function drag(e: Pointer) {
    const g = grip.current,
      p = world(e);
    if (!g) {
      if (start) {
        setCursor(p);
        aim(near(e));
      }
      return;
    }
    if (g.pointer !== e.pointerId) return;
    const d = diff(g.kind === "pan" ? local(e) : p, g.at);
    if (!g.moved && Math.hypot(d.x, d.y) * (g.kind === "pan" ? 1 : view.z) < 3) return;
    g.moved = true;
    if (g.kind === "node") move({ ...g.node, ...add(g.node, d) });
    if (g.kind === "pan") setView({ ...view, ...add(g.origin, d) });
    if (g.kind === "curve") setBend(add(g.offset, d));
    if (g.kind === "pin") {
      setCursor(p);
      aim(near(e));
    }
  }
  function finish(e: Pointer) {
    const g = grip.current;
    if (!g || g.pointer !== e.pointerId) return;
    grip.current = null;
    const d = diff(world(e), g.at);
    if (g.kind === "node" && g.moved) updateNode(g.node, add(g.node, d));
    if (g.kind === "curve" && g.moved) changeWire(g.index, { bend: add(g.offset, d) });
    if (g.kind === "pin") {
      const to = near(e);
      if (!g.moved && g.replace == null) connect(g.previous, g.port.name);
      else if (to && to !== g.port.name) connect(g.port.name, to, g.replace);
      else clear();
    }
    if (g.kind === "pan" && !g.moved) {
      clear();
      choose(-1);
      select("");
    }
    move(null);
    setBend(undefined);
    aim("");
  }
  const faultLinks = new Set(frame.faultLinks);
  const active = paths[index],
    bad = Math.max(-1, ...faultLinks);
  const startPin =
    grip.current?.kind === "pin" ? grip.current.port : find(start, cursor || undefined);
  const endPin = find(target, startPin);
  const selection = nodes.find((n) => n.item.id === selected);
  return (
    <div
      className="wire-area"
      onKeyDown={(e) => {
        if (e.key === "Escape" && picker) {
          showPicker(false);
          return;
        }
        if (e.key === "Escape") {
          clear();
          choose(-1);
        }
        if (picker) return;
        if (e.key === "Delete" || e.key === "Backspace") {
          e.preventDefault();
          unlink();
        }
        if (e.key === "f") fit();
      }}
    >
      <div className="work-title circuit-bar">
        <Cable />
        Wiring<span className="muted">{doc.links.length} connections</span>
        <i />
        <div className="wire-colors">
          {colors.map((c, i) => (
            <button
              key={c}
              title={["Red", "Yellow", "Blue", "Green", "Purple", "Orange"][i]}
              aria-label={"Wire color " + (i + 1)}
              aria-pressed={(selectedWire?.color || color) === c}
              style={{ background: c }}
              onClick={() => {
                if (selectedWire) changeWire(index, { color: c });
                paint(c);
              }}
            >
              {(selectedWire?.color || color) === c && <Check size={13} />}
            </button>
          ))}
        </div>
        <div className="spacer" />
        {!!boards.length && (
          <button
            className="icon"
            title="Breadboard · 400 contacts"
            aria-label="Breadboard contacts"
            aria-expanded={picker}
            onClick={() => showPicker(!picker)}
          >
            <Grid2X2 />
          </button>
        )}
        {active && (
          <button
            className="icon"
            title="Reset wire bend"
            onClick={() => changeWire(index, { bend: undefined })}
          >
            <RotateCcw />
          </button>
        )}
        <button
          className="icon"
          title={active ? "Delete wire" : "Remove component"}
          disabled={!active && !selection}
          onClick={unlink}
        >
          <Trash2 />
        </button>
        <i />
        <button className="icon" aria-label="Zoom out" onClick={() => zoom(0.8)}>
          <Minus />
        </button>
        <button className="wire-zoom" onClick={() => zoom(1 / view.z)}>
          {Math.round(view.z * 100)}%
        </button>
        <button className="icon" aria-label="Zoom in" onClick={() => zoom(1.25)}>
          <Plus />
        </button>
        <button className="icon" title="Fit circuit (F)" onClick={fit}>
          <Scan />
        </button>
      </div>
      {picker && !!boards.length && (
        <Breadboard
          boards={boards}
          links={doc.links}
          frame={frame}
          first={selected}
          close={() => showPicker(false)}
          pick={(pin) => {
            connect(start, pin);
            showPicker(false);
          }}
        />
      )}
      <div
        className="wire-surface"
        ref={host}
        tabIndex={0}
        aria-label="Wiring canvas"
        style={{
          backgroundPosition: `${view.x}px ${view.y}px`,
          backgroundSize: `${20 * view.z}px ${20 * view.z}px`,
        }}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          const kind = e.dataTransfer.getData("text/plain"),
            p = world(e);
          const part = component(kind);
          if (!part || !Object.hasOwn(catalog, part.kind)) return;
          const n = nodeFor({
            id: "",
            kind: part.kind,
            pos: [0, 0, 0],
            rot: [0, 0, 0],
            scale: 1,
            name: "",
          });
          addPart(kind, { x: Math.round(p.x - n.width / 2), y: Math.round(p.y - n.height / 2) });
        }}
        onWheel={(e) => zoom(Math.exp(-e.deltaY * 0.0014), local(e))}
        onPointerDown={(e) => begin(e, { ...base(e), at: local(e), kind: "pan", origin: view })}
        onPointerMove={drag}
        onPointerUp={finish}
        onPointerCancel={clear}
      >
        <div
          className="circuit"
          style={{ transform: `translate(${view.x}px,${view.y}px) scale(${view.z})` }}
        >
          <svg className="paths">
            {paths.map(
              (p, i) =>
                p &&
                i !== (grip.current?.kind === "pin" ? grip.current.replace : -1) && (
                  <g key={i} className={index === i ? "picked" : ""}>
                    <path d={p.d} className="lead-shadow" />
                    <path
                      className="lead"
                      d={p.d}
                      stroke={faultLinks.has(i) ? "#ff4658" : p.link.color}
                      strokeDasharray={faultLinks.has(i) ? "6 4" : undefined}
                    />
                    <path
                      className="lead-hit"
                      d={p.d}
                      role="button"
                      tabIndex={0}
                      aria-label={`${desc(doc, p.link.from)} to ${desc(doc, p.link.to)}`}
                      onPointerDown={(e) =>
                        begin(e, { ...base(e), kind: "curve", index: i, offset: p.offset })
                      }
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          choose(i);
                          setStart("");
                        }
                      }}
                      onDoubleClick={() => changeWire(i, { bend: undefined })}
                    >
                      <title>
                        {desc(doc, p.link.from)} → {desc(doc, p.link.to)} ·{" "}
                        {voltageLabel(frame, p.link.from)}
                      </title>
                    </path>
                  </g>
                ),
            )}
          </svg>
          {nodes.map((n) => (
            <div
              key={n.item.id}
              className={
                "circuit-node " +
                (selected === n.item.id && !active ? "selected " : "") +
                (moving?.item.id === n.item.id ? "dragging" : "")
              }
              style={{ left: n.x, top: n.y, width: n.width, height: n.height }}
              onPointerDown={(e) => begin(e, { ...base(e), kind: "node", node: n })}
            >
              <button
                className="node-name"
                title="Drag to move · Arrow keys to nudge"
                onClick={(e) => {
                  if (e.detail === 0) {
                    select(n.item.id);
                    choose(-1);
                  }
                }}
                onKeyDown={(e) => {
                  const dir = ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].indexOf(e.key);
                  if (dir >= 0) {
                    e.preventDefault();
                    select(n.item.id);
                    updateNode(n, add(n, { x: [-10, 10, 0, 0][dir], y: [0, 0, -10, 10][dir] }));
                  }
                }}
              >
                <span>{n.item.name}</span>
                <GripHorizontal size={16} />
              </button>
              <div
                className={
                  "node-image " +
                  (n.ports.every((p) => p.side === 1)
                    ? "left-art"
                    : n.ports.every((p) => p.side === -1)
                      ? "right-art"
                      : "")
                }
              >
                <img
                  src={partImage(n.item.kind)}
                  draggable={false}
                  alt=""
                  style={
                    n.item.kind === "led"
                      ? {
                          filter: "brightness(" + (0.55 + (frame.leds[n.item.id] || 0) * 1.4) + ")",
                        }
                      : undefined
                  }
                />
                {n.item.kind === "led" && (
                  <small>{Math.round((frame.leds[n.item.id] || 0) * 100)}%</small>
                )}
                {n.item.kind === "switch" && <small>{n.item.closed ? "Closed" : "Open"}</small>}
              </div>
              {n.ports.map((p) => {
                const name = p.name.split(".")[1],
                  wired = doc.links.find((l) => [l.to, l.from].includes(p.name));
                return (
                  <button
                    key={p.name + String(p.alias)}
                    className={
                      "port " +
                      (p.side === 1 ? "east " : "") +
                      (start === p.name || target === p.name ? "hot" : "")
                    }
                    data-pin={p.name}
                    aria-label={`${n.item.name} ${name}${p.alias ? " (right)" : ""}`}
                    title={`${n.item.name} · ${name} · ${voltageLabel(frame, p.name)}`}
                    style={{ top: p.y }}
                    onPointerDown={(e) =>
                      begin(e, {
                        ...base(e),
                        kind: "pin",
                        port: { ...p, ...add(n, p) },
                        previous: start,
                      })
                    }
                    onClick={(e) => {
                      if (e.detail === 0) connect(start, p.name);
                    }}
                  >
                    <i style={{ background: wired?.color }} />
                    {name.replace("north", "N").replace("south", "S").replace(":", "")}
                  </button>
                );
              })}
            </div>
          ))}
          <svg className="paths handles">
            {active && !start && (
              <>
                <circle
                  cx={active.center.x}
                  cy={active.center.y}
                  r={6}
                  onPointerDown={(e) =>
                    begin(e, { ...base(e), kind: "curve", index, offset: active.offset })
                  }
                />
                {[active.a, active.b].map((p, i) => (
                  <circle
                    key={i}
                    cx={p.x}
                    cy={p.y}
                    r={8}
                    stroke={active.link.color}
                    onPointerDown={(e) =>
                      begin(e, {
                        ...base(e),
                        kind: "pin",
                        previous: "",
                        port: i ? active.a : active.b,
                        replace: index,
                      })
                    }
                  >
                    <title>Drag to reconnect</title>
                  </circle>
                ))}
              </>
            )}
            {startPin && cursor && (
              <path
                className="lead"
                strokeDasharray="6 4"
                stroke={selectedWire?.color || color}
                d={route(startPin, endPin || { ...cursor, side: -startPin.side, name: "cursor" }).d}
              />
            )}
          </svg>
        </div>
        {!nodes.length && (
          <div className="wire-empty">Drag a controller or component here to start wiring.</div>
        )}
      </div>
      <div className="wire-help" role="status">
        {error || bad >= 0 ? (
          <button
            className="danger"
            onClick={() => {
              report("");
              if (bad >= 0) choose(bad);
            }}
          >
            <TriangleAlert size={14} />
            {error || "Short circuit · Select the affected wire"}
          </button>
        ) : start ? (
          `${desc(doc, start)} · ${voltageLabel(frame, start)} → Choose another pin · Esc to cancel`
        ) : active ? (
          `${desc(doc, active.link.from)} → ${desc(doc, active.link.to)} · ${voltageLabel(frame, active.link.from)}`
        ) : selection?.item.kind === "led" ? (
          `LED · ${((frame.current?.[selection.item.id] || 0) * 1000).toFixed(2)} mA · ${selection.item.seriesResistance ? selection.item.seriesResistance + " Ω in series" : "Use a series resistor"}`
        ) : selection?.item.kind === "bread" ? (
          <button className="link" onClick={() => showPicker(true)}>
            Choose from 400 breadboard contacts
          </button>
        ) : (
          "Drag parts to move · Connect any two pins · Drag wires to bend · Drag empty space to pan"
        )}
      </div>
    </div>
  );
}
