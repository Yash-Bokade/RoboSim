import {featuredHardware, getHardware, hardwareKind,hardwareMatches,modelImage,hardwareGroup} from "./gallery/hardware";
import { MotorPanel } from "./physics/MotorPanel";
import type { Mechanics } from "./physics/motion";
import { driverOf, isMotor } from "./physics/shaft";
import { MeterControls } from "./circuits/MeterControls";
import type { SignalFrame } from "./live";
import { useState, useEffect, type ReactNode } from "react";
import { dimensions } from "./mesh";
import {
  Search,
  ChevronDown,
  Star,
  Plus,
  PanelLeftClose,
  PanelRightClose,
  Ellipsis,
  ArrowUpRight,
  Trash2,
  Copy,
  RotateCcw,
  Box,
  LayoutGrid,
  List,
  Cable,
  Unplug,
  X,
  Grid2X2,
  Activity,
  Axis3D,
  Cpu,
  Move3D,
  Lightbulb,
  SlidersHorizontal,
  History,
  ArrowLeft,
  CornerDownRight,
  PanelLeft,
  type LucideIcon,
} from "lucide-react";
import {
  parts,
  catalog,
  component,
  categories,
  partImage,
  desc,
  type Item,
  type Project,
  type Part,
} from "./lab";
import type { V3 } from "./models";

export function SearchBox({
  value,
  change,
  placeholder = "Search components...",
  shortcut = false,
}: {
  value: string;
  change: (s: string) => void;
  placeholder?: string;
  shortcut?: boolean;
}) {
  return (
    <label className="search">
      <Search size={16} />
      <input
        aria-label={placeholder}
        id={shortcut ? "partSearch" : undefined}
        value={value}
        placeholder={placeholder}
        onChange={(e) => change(e.target.value)}
      />
      {value ? (
        <button title="Clear search" onClick={() => change("")}>
          <X size={14} />
        </button>
      ) : shortcut ? (
        <kbd>/</kbd>
      ) : null}
    </label>
  );
}
export function Library({
  electrical,
  add,
  selected,
  favs,
  favorite,
  recent,
  hide,
  explore,
}: {
  electrical: boolean;
  add: (s: string) => void;
  selected?: Item;
  favs: string[];
  favorite: (s: string) => void;
  recent: string[];
  hide: () => void;
  explore: () => void;
}) {
  const [query, setQuery] = useState(""),
    [tab, setTab] = useState("All parts"),
    [category, setCategory] = useState(categories[0]),
    [list, setList] = useState(false);
  const available = categories.filter((c) => !electrical || c !== "Mechanical");
  const filter = available.includes(category) ? category : categories[0];
  const detailed=electrical?[]:featuredHardware.filter(p=>
      (tab!=="Favorites"||favs.includes(p.id)) &&
      (tab!=="Recent"||recent.includes(p.id)) &&
      (filter===categories[0]||catalog[hardwareKind(p.id)].category===filter)&&hardwareMatches(p,query));
  const filtered = (tab === "Recent" ? recent.map((k) => catalog[k]).filter(Boolean) : parts).filter(
    (p) =>
      (!electrical || p.pins.length > 0) &&
      (tab !== "Favorites" || favs.includes(p.kind)) &&
      (!query ||
        `${p.name} ${p.type} ${p.category} ${p.kind}`
          .toLowerCase()
          .includes(query.toLowerCase())) &&
      (filter === categories[0] || p.category === filter),
  );
  return (
    <aside className="library pane">
      <div className="pane-head">
        <h2>Components</h2>
        <button
          className="icon"
          title="Collapse library"
          aria-label="Collapse library"
          onClick={hide}
        >
          <PanelLeftClose />
        </button>
      </div>
      <div className="search-pad">
        <SearchBox value={query} change={setQuery} shortcut />
      </div>
      <div className="tabs" aria-label="Library filter">
        {["All parts", "Favorites", "Recent"].map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            aria-pressed={tab === t}
            className={tab === t ? "active" : ""}
          >
            {t === "Favorites" ? <Star size={13} /> : t === "Recent" ? <History size={14} /> : null}
            {t}
          </button>
        ))}
      </div>
      <div className="filter">
        <label>
          <select
            aria-label="Component category"
            value={filter}
            onChange={(e) => setCategory(e.target.value)}
          >
            {available.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
          <ChevronDown size={14} />
        </label>
        <div className="layout-switch">
          <button
            className="icon"
            title="Grid view"
            aria-label="Grid view"
            aria-pressed={!list}
            onClick={() => setList(false)}
          >
            <LayoutGrid />
          </button>
          <button
            className="icon"
            title="List view"
            aria-label="List view"
            aria-pressed={list}
            onClick={() => setList(true)}
          >
            <List />
          </button>
        </div>
      </div>
      <div className={"part-grid scroll " + (list ? "list" : "")} key={tab + category + query}>
        {!!detailed.length&&<div className="library-section">Detailed models <span>{detailed.length}</span></div>}
        {detailed.map(p=><div key={p.id} className={"part hardware-part "+(selected?.modelId===p.id?"selected":"")}>
          <button className="part-add" draggable onDragStart={e=>e.dataTransfer.setData("text/plain",p.id)} onClick={()=>add(p.id)} title={"Add "+p.name} aria-label={"Add 3D "+p.name}>
            <img draggable={false} src={modelImage(p.id)} alt=""/><span>{p.name}{list&&<small>{hardwareGroup(p)}</small>}</span><Plus size={15}/>
          </button>
          <button className={"fav "+(favs.includes(p.id)?"starred":"")} aria-label={"Favorite 3D "+p.name} aria-pressed={favs.includes(p.id)} onClick={()=>favorite(p.id)}>
            <Star size={13} fill={favs.includes(p.id)?"currentColor":"none"}/>
          </button>
        </div>)}
        {!!detailed.length&&!!filtered.length&&<div className="library-section">Basic parts <span>{filtered.length}</span></div>}
        {filtered.map((p) => (
          <div key={p.kind} className={"part " + (!selected?.modelId && selected?.kind === p.kind ? "selected" : "")}>
            <button
              className="part-add"
              draggable
              onDragStart={(e) => e.dataTransfer.setData("text/plain", p.kind)}
              onClick={() => add(p.kind)}
              title={`Add ${p.name}`}
            >
              <img draggable={false} src={partImage(p.kind)} alt="" />
              <span>
                {p.name}
                {list && <small>{p.type}</small>}
              </span>
              <Plus size={15} />
            </button>
            <button
              className={"fav " + (favs.includes(p.kind) ? "starred" : "")}
              aria-label={"Favorite " + p.name}
              aria-pressed={favs.includes(p.kind)}
              onClick={() => favorite(p.kind)}
            >
              <Star size={13} fill={favs.includes(p.kind) ? "currentColor" : "none"} />
            </button>
          </div>
        ))}
        {!detailed.length && !filtered.length && (
          <div className="empty">
            <Box />
            {query
              ? "No matching parts"
              : tab === "Favorites"
                ? "Star a part to save it here."
                : "No components here yet."}
            <button
              className="accent"
              onClick={() => {
                setQuery("");
                setTab("All parts");
                setCategory(categories[0]);
              }}
            >
              Show all parts
            </button>
          </div>
        )}
      </div>
      <div className="explore">
        <button className="outline" onClick={explore}>
          <Grid2X2 size={15} />
          Component explorer
          <ArrowUpRight size={15} />
        </button>
      </div>
    </aside>
  );
}
export function SceneList({
  doc,
  selected,
  choose,
  hide,
  library,
}: {
  doc: Project;
  selected: string;
  choose: (id: string) => void;
  hide: () => void;
  library: () => void;
}) {
  const [query, search] = useState("");
  const visible = doc.items.filter((i) =>
    `${i.name} ${catalog[i.kind].category}`.toLowerCase().includes(query.toLowerCase()),
  );
  const groups = [...new Set(visible.map((i) => catalog[i.kind].category))];
  return (
    <aside className="library pane scene-list">
      <div className="pane-head">
        <h2>Scene tree</h2>
        <button className="icon" title="Collapse scene tree" onClick={hide}>
          <PanelLeftClose />
        </button>
      </div>
      <div className="search-pad">
        <SearchBox value={query} change={search} placeholder="Find in scene..." />
      </div>
      <div className="scroll">
        {groups.map((group) => (
          <Fold title={group} key={group}>
            {visible
              .filter((i) => catalog[i.kind].category === group)
              .map((i) => (
                <button
                  className="scene-row"
                  key={i.id}
                  aria-pressed={selected === i.id}
                  onClick={() => choose(i.id)}
                >
                  <CornerDownRight size={13} />
                  {i.mesh ? <Box color={i.mesh.color} /> : <img src={i.modelId?modelImage(i.modelId):partImage(i.kind)} alt="" />}
                  <span>{i.name}</span>
                </button>
              ))}
          </Fold>
        ))}
        {!visible.length && (
          <div className="empty">
            <Box />
            {query ? "No matching objects" : "Your scene is empty."}
            <button className="link" onClick={query ? () => search("") : library}>
              {query ? "Clear search" : "Add components"}
            </button>
          </div>
        )}
      </div>
      <div className="explore">
        <button className="outline" onClick={library}>
          <ArrowLeft size={15} />
          Component library
          <PanelLeft size={15} />
        </button>
      </div>
    </aside>
  );
}
export function Fold({
  title,
  children,
  initial = true,
  icon: Icon,
  note,
}: {
  title: string;
  children: ReactNode;
  initial?: boolean;
  icon?: LucideIcon;
  note?: ReactNode;
}) {
  const [open, set] = useState(initial);
  return (
    <section className="fold">
      <button className="fold-title" aria-expanded={open} onClick={() => set(!open)}>
        {Icon && <Icon size={16} />}
        {title}
        {note}
        <ChevronDown
          className="fold-caret"
          size={15}
          style={{ transform: open ? "" : "rotate(-90deg)" }}
        />
      </button>
      {open && <div className="fold-body">{children}</div>}
    </section>
  );
}
export function Specs({ part }: { part: Part }) {
  return (
    <dl className="specs">
      {Object.entries({ ...part.specs, Dimensions: part.dims + " mm" }).map(([k, v]) => (
        <div key={k}>
          <dt>{k}</dt>
          <dd>{v}</dd>
        </div>
      ))}
    </dl>
  );
}
export function NumberField({
  value,
  onChange,
  label,
  step = 1,
}: {
  value: number;
  onChange: (n: number) => void;
  label: string;
  step?: number;
}) {
  const [text, set] = useState(String(value));
  useEffect(() => set(String(value)), [value]);
  return (
    <input
      type="number"
      step={step}
      aria-label={label}
      value={text}
      onChange={(e) => set(e.target.value)}
      onFocus={(e) => e.target.select()}
      onBlur={() => {
        if (text && isFinite(+text) && +text !== value) onChange(+text);
        else set(String(value));
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
      }}
    />
  );
}
export function Inspector({
  mechanics,
  frame,
  save,
  editMesh,
  doc,
  item,
  update,
  remove,
  duplicate,
  hide,
  learn,
  connect,
  unlink,
  select,
}: {
  doc: Project;
  editMesh: () => void;
  mechanics: Mechanics;
  frame: SignalFrame;
  save: (doc: Project) => void;
  item?: Item;
  update: (i: Item) => void;
  remove: () => void;
  duplicate: () => void;
  hide: () => void;
  learn: () => void;
  connect: (p: string) => void;
  unlink: (i: number) => void;
  select: (id: string) => void;
}) {
  const [tab, setTab] = useState("Properties"),
    [menu, setMenu] = useState(false);
  const detail=getHardware(item?.modelId);
  const base=item && component(item.sku || item.kind);
  const p=detail && base ? {...base, name:detail.name, dims:detail.bounds[1].map((n,i)=>+(n-detail.bounds[0][i]).toFixed(2)).join(" × "),specs:{"Contacts":String(detail.pins.length),"Triangles":detail.triangles.toLocaleString()},tip:detail.notes} :base,
    links = doc.links
      .map((l, i) => ({ ...l, i }))
      .filter((l) => [l.to, l.from].some((s) => s.split(".")[0] === item?.id));
  const pinsInUse = new Set(
    links.flatMap((l) => [l.from, l.to]).filter((pin) => pin.split(".")[0] === item?.id),
  );
  const [pinHint, setPinHint] = useState("");
  const mounted = item && driverOf(doc,item.id);
  return (
    <aside className="inspector pane">
      <div className="pane-head">
        <h2>
          <SlidersHorizontal size={16} /> Inspector
        </h2>
        <button
          title="Collapse inspector"
          aria-label="Collapse inspector"
          onClick={hide}
          className="icon"
        >
          <PanelRightClose />
        </button>
      </div>
      {p && item ? (
        <>
          <div className="part-heading">
            <div className="thumb">
              {item.mesh ? <Box color={item.mesh.color} /> : <img src={item.modelId?modelImage(item.modelId):partImage(p.kind)} alt="" />}
            </div>
            <div>
              <h3>{item.name}</h3>
              <span>{item.modelId?.startsWith("draft:")?"IC draft · Unverified":p.type}</span>
            </div>
            <button
              className="icon"
              aria-label="Component actions"
              aria-expanded={menu}
              onClick={() => setMenu(!menu)}
            >
              <Ellipsis />
            </button>
            {menu && (
              <div className="pop right" onClick={() => setMenu(false)}>
                <button onClick={duplicate}>
                  <Copy />
                  Duplicate
                </button>
                <button onClick={() => update({ ...item, scale: 1, rot: [0, 0, 0] })}>
                  <RotateCcw />
                  Reset rotation & scale
                </button>
                <button className="danger" onClick={remove}>
                  <Trash2 />
                  Delete part
                </button>
              </div>
            )}
          </div>
          {item.mesh ? (
            <div className="mesh-link">
              <button className="outline" onClick={editMesh}>
                <Box />
                Edit in Model
              </button>
            </div>
          ) : (
            <div className="tabs">
              {["Properties", "Pinout", "Wiring"].map((t) => (
                <button
                  className={t === tab ? "active" : ""}
                  aria-pressed={tab === t}
                  key={t}
                  onClick={() => {
                    setTab(t);
                    setMenu(false);
                    setPinHint("");
                  }}
                >
                  {t}
                  {t === "Wiring" && !!links.length && (
                    <span className="tab-count">{links.length}</span>
                  )}
                </button>
              ))}
            </div>
          )}
          <div
            className="scroll inspector-inner"
            key={item.id + tab}
            onClick={() => setMenu(false)}
          >
            {tab === "Properties" ? (
              <>
                <Fold title={mounted ? "Shaft joint" : isMotor(item) ? "Motor & load" : "Attach to motor"}
                  icon={Axis3D} initial={!!mounted || isMotor(item) || !!item.mesh || item.kind === "wheel"}>
                  <MotorPanel doc={doc} item={item} mechanics={mechanics} save={save} select={select}/>
                </Fold>
                {!mounted && <Fold title="Transform" icon={Move3D} initial={!isMotor(item)}>
                  {(["pos", "rot"] as const).map((k) => (
                    <div className="transform-set" key={k}>
                      <div>
                        {k === "pos" ? "Position" : "Rotation"}
                        <span>{k === "pos" ? "mm" : "deg"}</span>
                      </div>
                      <div className="coords">
                        {["X", "Y", "Z"].map((l, i) => (
                          <label key={l}>
                            <span>{l}</span>
                            <NumberField
                              label={k + " " + l}
                              value={+item[k][i].toFixed(1)}
                              onChange={(v) => {
                                const vec = [...item[k]] as V3;
                                vec[i] = v;
                                update({ ...item, [k]: vec });
                              }}
                            />
                          </label>
                        ))}
                      </div>
                    </div>
                  ))}
                </Fold>}
                {item.mesh ? (
                  <Fold title="Geometry">
                    <dl className="specs">
                      <div>
                        <dt>Dimensions</dt>
                        <dd>
                          {dimensions(item.mesh)
                            .map((n) => +(n * item.scale).toFixed(1))
                            .join(" × ")}{" "}
                          mm
                        </dd>
                      </div>
                      <div>
                        <dt>Vertices</dt>
                        <dd>{item.mesh.vertices.length}</dd>
                      </div>
                      <div>
                        <dt>Faces</dt>
                        <dd>{item.mesh.faces.length}</dd>
                      </div>
                      <div>
                        <dt>Color</dt>
                        <dd style={{ color: item.mesh.color }}>{item.mesh.color}</dd>
                      </div>
                    </dl>
                  </Fold>
                ) : (
                  <>
                    <Fold title="Specifications" icon={Cpu}>
                      <Specs part={p} />
                      {!!p.pins.length && (
                        <div className="pin-summary">
                          <div>
                            <span>{pinHint || "Pins in use"}</span>
                            <strong>
                              {pinsInUse.size} / {p.pins.length}
                            </strong>
                          </div>
                          <div className="pin-meter" aria-label="Component pins">
                            {p.pins.map((pin) => {
                              const name = item.id + "." + pin;
                              const used = pinsInUse.has(name);
                              const hint = `${pin} · ${used ? "Connected" : "Available"}`;
                              return (
                                <button
                                  key={name}
                                  aria-label={`Wire ${hint}`}
                                  className={used ? "occupied" : ""}
                                  onPointerEnter={() => setPinHint(hint)}
                                  onPointerLeave={() => setPinHint("")}
                                  onFocus={() => setPinHint(hint)}
                                  onBlur={() => setPinHint("")}
                                  onClick={() => connect(name)}
                                />
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </Fold>
                    {!!p.pins.length && <Fold title="Circuit" icon={Activity}>
                      <MeterControls item={item} frame={frame} update={update}/>
                    </Fold>}
                    <Fold title="About this part" icon={Lightbulb}>
                      <div className="about">
                        <p>{p.tip}</p>
                        <button className="link" onClick={learn}>
                          Learn more <ArrowUpRight size={13} />
                        </button>
                      </div>
                    </Fold>
                  </>
                )}
              </>
            ) : tab === "Pinout" ? (
              <div className="pinout">
                <p>
                  {p.pins.length
                    ? "Select a pin to start a connection."
                    : "No electrical pins on this part."}
                </p>
                {p.pins.map((pin) => (
                  <button key={pin} onClick={() => connect(item.id + "." + pin)}>
                    <b>{pin}</b>
                    {["GND", "-"].includes(pin)
                      ? "Ground"
                      : /V|\+/.test(pin)
                        ? "Power"
                        : /^D/.test(pin)
                          ? "Digital I/O"
                          : /^A\d/.test(pin)
                            ? "Analog input"
                            : "Signal"}
                    <Cable size={14} />
                  </button>
                ))}
              </div>
            ) : (
              <div className="pinout">
                <p>{links.length} connections</p>
                {links.map((l) => (
                  <button
                    className={frame.faultLinks?.includes(l.i) ? "danger" : ""}
                    key={l.i}
                    onClick={() => unlink(l.i)}
                    title="Disconnect"
                  >
                    <span style={{ background: l.color }} />
                    {[l.from, l.to]
                      .map((s) => (s.startsWith(item.id + ".") ? s.split(".")[1] : desc(doc, s)))
                      .join(" → ")}{" "}
                    <Unplug size={15} />
                  </button>
                ))}
                <button className="accent" onClick={() => connect("")}>
                  <Plus size={15} />
                  Add connection
                </button>
              </div>
            )}
          </div>
        </>
      ) : (
        <div className="scroll pinout">
          <p>Choose an object to inspect its properties.</p>
          {doc.items.map((it) => (
            <button key={it.id} onClick={() => select(it.id)}>
              {it.mesh ? (
                <Box color={it.mesh.color} />
              ) : (
                <img width={28} src={it.modelId?modelImage(it.modelId):partImage(it.kind)} alt="" />
              )}
              {it.name}
            </button>
          ))}
        </div>
      )}
    </aside>
  );
}
