import { useEffect, useState, useMemo } from "react";
import {
  Box,
  Check,
  ChevronDown,
  CircleDot,
  Copy,
  Layers,
  Plus,
  ScanFace,
  Trash2,
  ArrowUpFromDot,
  ArrowRight,
} from "lucide-react";
import Scene from "./Scene";
import { NumberField, Fold } from "./Panels";
import {
  dimensions,
  extrude,
  faceCenter,
  offsetPoints,
  palette,
  primitive,
  resize,
  shapes,
  type EditMode,
  type Shape,
} from "./mesh";
import type { V3 } from "./models";
import type { Item, Project } from "./lab";
import "./model.css";

const modes = [
  ["Object", Box],
  ["Face", ScanFace],
  ["Vertex", CircleDot],
] as const;
interface Props {
  doc: Project;
  selected: string;
  select: (id: string) => void;
  save: (p: Project) => void;
  done: () => void;
  grid: boolean;
  toggleGrid: () => void;
  snap: number;
  setSnap: (s: number) => void;
  focus: boolean;
  toggleFocus: () => void;
}
function create(shape: Shape, pos: V3, n: number): Item {
  return {
    id: "mesh_" + Date.now(),
    name: shape + (n ? " " + (n + 1) : ""),
    kind: "custom",
    mesh: primitive(shape, palette[n % palette.length]),
    scale: 1,
    pos,
    rot: [0, 0, 0],
  };
}
export default function Model({ doc, selected, select, save, done, focus, ...view }: Props) {
  const models = useMemo(() => doc.items.filter((i) => i.mesh), [doc.items]);
  const [draft] = useState(() =>
    create("Cube", doc.items.some((i) => i.kind === "chassis") ? [112, 25, 0] : [0, 25, 0], 0),
  );
  const [mode, setMode] = useState<EditMode>("Object"),
    [pick, setPick] = useState(0),
    [depth, setDepth] = useState(12),
    [menu, show] = useState(false);
  const initial = !models.length,
    items = useMemo(() => (models.length ? models : [draft]), [models, draft]);
  const item = items.find((i) => i.id === selected) ?? items[0],
    mesh = item.mesh!;
  const face = mode === "Face",
    vertex = mode === "Vertex";
  const number = vertex ? mesh.vertices.length : mesh.faces.length,
    index = Math.min(number - 1, pick);
  const dims = dimensions(mesh),
    coords = vertex ? mesh.vertices[index] : face ? faceCenter(mesh, index).toArray() : item.pos;
  function choose(id: string, i = 0) {
    select(id);
    setPick(i);
    show(false);
  }
  function insert(it: Item) {
    save({ ...doc, items: [...doc.items, it] });
    choose(it.id);
    setMode("Object");
  }
  function update(it: Item) {
    if (initial) {
      save({ ...doc, items: [...doc.items, it] });
      select(it.id);
    } else save({ ...doc, items: doc.items.map((m) => (m.id === it.id ? it : m)) });
  }
  function add(shape: Shape) {
    const pos: V3 = initial ? draft.pos : [item.pos[0] + 36, item.pos[1], item.pos[2] + 36];
    insert(create(shape, pos, models.length));
  }
  function duplicate() {
    const [x, y, z] = item.pos;
    const copy = {
      ...item,
      id: "mesh_" + Date.now(),
      name: item.name + " copy",
      pos: [x + 38, y, z + 38] as V3,
    };
    if (initial) {
      save({ ...doc, items: [...doc.items, item, copy] });
      choose(copy.id);
    } else insert(copy);
  }
  function remove() {
    if (initial) return;
    save({ ...doc, items: doc.items.filter((i) => i !== item) });
    choose(models.find((m) => m !== item)?.id || "");
    setMode("Object");
  }
  function extend(inset = false) {
    if (face && mesh.vertices.length < 15000)
      update({ ...item, mesh: extrude(mesh, index, inset ? 0 : depth, inset ? 0.26 : 0) });
  }
  function changeMode(m: EditMode) {
    setMode(m);
    setPick(0);
    show(false);
  }
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement ||
        document.querySelector("dialog")
      )
        return;
      if (e.key === "Escape") show(false);
      if (!e.ctrlKey && !e.metaKey) {
        if (e.key === "e") extend();
        if (e.key === "i") extend(true);
        if (e.key === "Delete") remove();
        if (e.shiftKey && e.key === "D") duplicate();
        const target = modes[Number(e.key) - 1];
        if (target) changeMode(target[0]);
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  function vector(label: string, values: V3, change: (k: number, n: number) => void) {
    return (
      <div className="transform-set">
        <div>
          {label}
          <span>{label === "Rotation" ? "deg" : "mm"}</span>
        </div>
        <div className="coords">
          {["X", "Y", "Z"].map((axis, k) => (
            <label key={axis}>
              <span>{axis}</span>
              <NumberField
                label={`${label} ${axis}`}
                value={+values[k].toFixed(2)}
                onChange={(n) => change(k, n)}
              />
            </label>
          ))}
        </div>
      </div>
    );
  }
  return (
    <div
      className="model-view"
      onPointerDown={(e) => {
        if (!(e.target as Element).closest(".primitive-menu")) show(false);
      }}
    >
      <div className="model-main">
        <div className="work-title model-head">
          <div className="primitive-menu">
            <button className="primary" aria-expanded={menu} onClick={() => show(!menu)}>
              <Plus />
              Add mesh
              <ChevronDown />
            </button>
            {menu && (
              <div className="pop">
                {shapes.map((s) => (
                  <button key={s} onClick={() => add(s)}>
                    <Box />
                    {s}
                  </button>
                ))}
              </div>
            )}
          </div>
          {modes.map(([name, Icon], i) => (
            <button
              key={name}
              className={"mode-tool " + (mode === name ? "current" : "")}
              aria-pressed={mode === name}
              title={`${name} (${i + 1})`}
              onClick={() => changeMode(name)}
            >
              <Icon size={15} />
              {name}
            </button>
          ))}
          <div className="spacer" />
          <button
            className="link"
            onClick={() => {
              if (initial) update(item);
              else select(item.id);
              done();
            }}
          >
            {initial ? "Add to Build" : "Back to Build"} <ArrowRight size={15} />
          </button>
        </div>
        <Scene
          doc={{ ...doc, items, links: [] }}
          selected={item.id}
          select={choose}
          modeling={{ mode, index, pick: choose }}
          add={() => {}}
          update={update}
          playing={false}
          seconds={0}
          focus={focus}
          {...view}
        />
        <div className="model-caption">
          <span>
            {mesh.vertices.length} vertices · {mesh.faces.length} faces
          </span>
          <span>
            {face
              ? "Drag a face · E extrude · I inset"
              : vertex
                ? "Drag a vertex to reshape"
                : "Drag an object to move · G move · R rotate · S scale"}{" "}
            · Drag background to orbit
          </span>
        </div>
      </div>
      {!focus && (
        <aside className="pane model-side scroll">
          <div className="pane-head">
            <h2>Meshes</h2>
            <button title="Duplicate mesh (Shift D)" className="icon" onClick={duplicate}>
              <Copy />
            </button>
            <button className="icon" title="Delete mesh" disabled={initial} onClick={remove}>
              <Trash2 />
            </button>
          </div>
          <div className="mesh-list scroll">
            {items.map((i) => (
              <button
                className={i === item ? "selected" : ""}
                key={i.id}
                onClick={() => choose(i.id)}
              >
                <Layers size={15} color={i.mesh!.color} />
                {i.name}
                {initial && <small>Preview</small>}
              </button>
            ))}
          </div>
          {initial && (
            <p>Start with the cube or add a mesh. Your first edit adds the part to the project.</p>
          )}
          <Fold title={mode}>
            <input
              className="mesh-name"
              aria-label="Mesh name"
              value={item.name}
              maxLength={40}
              onChange={(e) => update({ ...item, name: e.target.value })}
              onBlur={() => {
                if (!item.name.trim()) update({ ...item, name: "Mesh" });
              }}
            />
            {(face || vertex) && (
              <label className="mesh-index">
                {mode}{" "}
                <input
                  type="number"
                  aria-label={mode + " number"}
                  value={index + 1}
                  min={1}
                  max={number}
                  onChange={(e) =>
                    setPick(Math.max(0, Math.min(number - 1, Math.round(+e.target.value) - 1)))
                  }
                />{" "}
                of {number}
              </label>
            )}
            {vector(
              face ? "Face center" : vertex ? "Vertex position" : "Position",
              coords,
              (k, n) => {
                if (mode === "Object") {
                  const pos = [...item.pos] as V3;
                  pos[k] = n;
                  update({ ...item, pos });
                } else {
                  const delta: V3 = [0, 0, 0];
                  delta[k] = n - coords[k];
                  update({
                    ...item,
                    mesh: offsetPoints(mesh, vertex ? [index] : mesh.faces[index], delta),
                  });
                }
              },
            )}
            {mode === "Object" && (
              <>
                {vector("Rotation", item.rot, (k, n) => {
                  const rot = [...item.rot] as V3;
                  rot[k] = n;
                  update({ ...item, rot });
                })}
                {vector("Dimensions", dims.map((v) => v * item.scale) as V3, (k, n) => {
                  if (dims[k] && n > 0) update(resize(item, k, n / (dims[k] * item.scale)));
                })}
              </>
            )}
            {face && (
              <>
                <label className="mesh-index">
                  Depth <NumberField label="Extrusion depth" value={depth} onChange={setDepth} />
                  mm
                </label>
                <div className="mesh-buttons">
                  <button className="outline" title="Inset face (I)" onClick={() => extend(true)}>
                    Inset
                  </button>
                  <button
                    className="primary"
                    title="Extrude face (E)"
                    disabled={!depth}
                    onClick={() => extend()}
                  >
                    <ArrowUpFromDot />
                    Extrude
                  </button>
                </div>
              </>
            )}
          </Fold>
          <Fold title="Material">
            <div className="material">
              {palette.map((c) => (
                <button
                  key={c}
                  aria-label={"Material " + c}
                  style={{ background: c }}
                  onClick={() => update({ ...item, mesh: { ...mesh, faceColors:undefined, color: c } })}
                >
                  {mesh.color === c && <Check size={15} />}
                </button>
              ))}
              <input
                type="color"
                aria-label="Custom color"
                value={mesh.color}
                onChange={(e) => update({ ...item, mesh: { ...mesh, faceColors:undefined, color: e.target.value } })}
              />
            </div>
          </Fold>
        </aside>
      )}
    </div>
  );
}
