import { GalleryBar } from "./gallery/Gallery";
import { exampleProject, exampleById, scout, bench, initialSelection } from "./gallery/examples";
import { getHardware, hardwareItem } from "./gallery/hardware";
import { useState, useEffect, useRef } from "react";
import {
  Activity,
  ArrowRight,
  Box,
  Cuboid,
  Boxes,
  Bot,
  Cable,
  ChevronDown,
  CircleHelp,
  CircuitBoard,
  CloudCheck,
  UserRound,
  Sparkles,
  CloudOff,
  CodeXml,
  Download,
  FolderOpen,
  GraduationCap,
  LayoutGrid,
  Layers3,
  PanelLeftOpen,
  Magnet,
  PanelRightOpen,
  Pause,
  PencilRuler,
  Play,
  Plus,
  Redo2,
  RotateCcw,
  Settings,
  Share2,
  Undo2,
  Upload,
  X,
  Trophy,
} from "lucide-react";
import {
  catalog,
  component,
  initialItems,
  starter,
  time,
  type Mode,
  type Item,
  type Project,
  type Point,
  type Dialog,
} from "./lab";
import type { V3 } from "./models";
import Scene from "./Scene";
import { Inspector, Library, SceneList } from "./Panels";
import ConsolePanel, { type Log } from "./Console";
import { Code } from "./Workbench";
import { Simulation } from "./Simulation";
import { Design } from "./Design";
import Wire from "./Wire";
import Model from "./Model";
import Dialogs, { goals } from "./Dialogs";
import { makeProject } from "./templates";
import { useAutosave, type Workspace } from "./workspace";
import { readShare } from "./cloud";
import { normalizeMechanics } from "./physics/shaft";
import { useLab } from "./useLab";
import Assistant from "./ai/Assistant";

const modes = [
  ["Build", Box],
  ["Model", Cuboid],
  ["Wire", Cable],
  ["Code", CodeXml],
  ["Simulate", Activity],
] as const;
const boot = (p: Project): Log[] => {
  const now = new Date().toTimeString().slice(0, 8);
  return [
    [now, "Opened " + p.title, "info"],
    [now, `${p.items.length} components and ${p.links.length} connections loaded`, "ok"],
  ];
};
const startProjects = [exampleProject(scout), exampleProject(bench), makeProject(0), makeProject(3), makeProject(4), makeProject(5), makeProject(1)];
function Brand() {
  return (
    <svg width="32" height="32" viewBox="0 0 32 32" fill="none" aria-hidden>
      <path d="M16 4v6M3 16v5m26-5v5" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" />
      <circle cx="16" cy="4.3" r="2.6" fill="currentColor" />
      <rect x="4.5" y="8" width="23" height="19" rx="4" fill="currentColor" />
      <rect x="7.6" y="12.6" width="16.8" height="10.6" rx="4" fill="#1b1b2e" />
      <path d="M12 16.6v2.6m8-2.6v2.6" stroke="currentColor" strokeWidth="2.7" strokeLinecap="round" />
    </svg>
  );
}
export default function App({ initial }: { initial?: Workspace }) {
  const [projects, setProjects] = useState(initial?.projects ?? startProjects),
    [index, setIndex] = useState(initial?.index ?? 0),
    [awards, setAwards] = useState<string[]>(initial?.awards ?? []),
    doc = projects[index],
    base = doc;
  const storage = useAutosave(projects, index, awards);
  const saving = storage === "Saving…";
  const saved = storage === "Saved on this device";
  const milestone = (name: string) => setAwards((all) => (all.includes(name) ? all : [...all, name]));
  const [history, H] = useState<Project[]>([]),
    [future, R] = useState<Project[]>([]);
  const [mode, setMode] = useState<Mode>(exampleById.get(doc.exampleId??"")?.mode??"Build"),
    [selected, select] = useState(
      initialSelection(base),
    ),
    item = doc.items.find((i) => i.id === selected);
  const [left, L] = useState(innerWidth > 850),
    [right, I] = useState(innerWidth > 1100),
    [outliner, setOutliner] = useState(false),
    [focus, Z] = useState(false),
    [dialog, show] = useState<Dialog>(null),
    [menu, M] = useState(false),
    [start, setStart] = useState("");
  const [favs, favorite] = useState(["uno", "servo"]),
    [recent, setRecent] = useState(["uno", "led", "bread", "sonar", "motor"]),
    [snap, setSnap] = useState(5),
    [grid, G] = useState(true);
  const [logs, setLogs] = useState<Log[]>(() => boot(base)),
    [notice, N] = useState("");
  const log = (s: string, kind: Log[2] = "info") =>
    setLogs((l) => [...l.slice(-150), [new Date().toTimeString().slice(0, 8), s, kind]]);
  const [guided, guide] = useState(false),
    [ran, setRan] = useState(false),
    [shared, setShared] = useState(false);
  const {
    player,
    seconds,
    frame,
    mechanics,
    run,
    step,
    pause,
    reset,
    serial,
    clearSerial,
    onRange,
    fault,
  } = useLab(doc, log, N, () => setRan(true), mode === "Code");
  const build = mode === "Build",
    wire = mode === "Wire",
    code = mode === "Code",
    sim = mode === "Simulate" || mode === "Robotics Lab",
    running = player === "running",
    info = { error: fault || frame.issues.some((i) => i.startsWith("Short")) };
  const extras = doc.items.filter((i) => i.kind === "led" && !initialItems.some((a) => a.id === i.id));
  const progress = [
      doc.items.some((i) => i.kind === "uno"),
      extras.length > 0,
      extras.some((i) =>
        ["Anode", "Cathode"].every((pin, j) =>
          doc.links.some(
            (l) =>
              [l.from, l.to].includes(`${i.id}.${pin}`) &&
              [l.from, l.to].some((t) => t.endsWith(j ? ".GND" : ".D13")),
          ),
        ),
      ),
      doc.programs.some((p, i) => p !== starter[i]),
      ran,
      shared,
    ],
    next = progress.findIndex((v) => !v);
  const toggleGrid = () => G(!grid);
  const go = (m: Mode) => {
    setMode(m);
    M(false);
    setStart("");
    Z(false);
    if (m === "Build" || m === "Wire") {
      L(innerWidth > 850);
      I(innerWidth > 1100);
      setOutliner(false);
    }
  };
  function chooseInScene(id: string) {
    select(id);
    if (id && innerWidth > 850) I(true);
    if (innerWidth <= 850) L(false);
  }
  function panel(sceneList: boolean) {
    if (!build && (!wire || sceneList)) go("Build");
    const samePanel = (build || wire) && left && sceneList === outliner;
    setOutliner(sceneList);
    L(!samePanel);
    if (innerWidth <= 850) I(false);
  }
  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 1101px)");
    const tablet = window.matchMedia("(min-width: 851px)");
    const adjust = () => {
      L(tablet.matches);
      I(desktop.matches);
    };
    desktop.addEventListener("change", adjust);
    tablet.addEventListener("change", adjust);
    return () => {
      desktop.removeEventListener("change", adjust);
      tablet.removeEventListener("change", adjust);
    };
  }, []);
  function replace(p: Project) {
    const next = normalizeMechanics(p);
    setProjects((all) => all.map((v, i) => (i === index ? next : v)));
    setShared(false);
  }
  function save(p: Project) {
    if (p.items.length > 500 || p.links.length > 4000) {
      N("Limit of 500 parts and 4,000 wires reached.");
      return;
    }
    H((h) => [...h.slice(-69), doc]);
    R([]);
    replace(p);
  }
  function undo() {
    if (history.length) {
      replace(history.at(-1)!);
      H(history.slice(0, -1));
      R([doc, ...future]);
    }
  }
  function redo() {
    if (future.length) {
      replace(future[0]);
      H([...history, doc]);
      R(future.slice(1));
    }
  }
  function open(p: Project, i?: number) {
    p = normalizeMechanics(p);
    if (i === undefined) {
      setProjects([...projects, p]);
      setIndex(projects.length);
    } else setIndex(i);
    select(initialSelection(p));
    H([]);
    R([]);
    go(exampleById.get(p.exampleId??"")?.mode??"Build");
    reset();
    show(null);
    setLogs(boot(p));
    guide(false);
    setRan(false);
    setShared(false);
  }
  function addModel(item:Item, drop?:V3) {
    if (doc.items.length>=500) return N("Limit of 500 parts reached.");
    const index=doc.items.filter(i=>i.id.startsWith("part_")).length;
    const x=(index%2===0?1:-1)*(122+Math.floor(index/6)*100);
    const pos:V3=drop??(doc.items.length?[x,item.pos[1]+8,[0,-86,86][Math.floor(index/2)%3]]:item.pos);
    const next={...item,id:"part_"+Date.now(),pos};
    save({...doc,items:[...doc.items,next]});
    if (!build) go("Build");
    if(getHardware(item.modelId)) setRecent(list=>[item.modelId!,...list.filter(k=>k!==item.modelId)].slice(0,10));
    chooseInScene(next.id);
    show(null);
    log(item.name+" added to workspace","ok");
    N(item.name+" added");
  }
  function add(key: string, schematic?: Point, drop?: V3) {
    const model = getHardware(key);
    if(model)return addModel(hardwareItem(model,"part"),drop);
    const part = component(key);
    if (!part || part.kind === "custom" || part.kind === "hardware" || !Object.hasOwn(catalog, part.kind)) return;
    const kind = part.kind;
    if (wire && !part.pins.length) {
      N("Mechanical parts can be placed in Build.");
      return;
    }
    const n = doc.items.filter((i) => i.kind === kind).length,
      k = doc.items.filter((i) => i.id.includes("_")).length;
    const pos: V3 =
      kind === "led" && doc.items.some((i) => i.id === "bread")
        ? [-35, 72.6, Math.max(-32, 26 - (n % 3) * 5)]
        : [(k % 2 ? -1 : 1) * (kind === "led" ? 42 : 104), 5, ((k % 4) - 1) * 32];
    const i: Item = {
      id: kind + "_" + Date.now(),
      kind,
      sku: key,
      ...(kind === "led" && guided ? { seriesResistance: 220 } : {}),
      name: part.name + (n ? " " + (n + 1) : ""),
      pos: drop ?? pos,
      rot: [0, 0, 0],
      scale: 1,
      schematic,
    };
    save({ ...doc, items: [...doc.items, i] });
    setRecent((list) => [kind, ...list.filter((v) => v !== kind)].slice(0, 10));
    chooseInScene(i.id);
    log(`${i.name} added to workspace`, "ok");
    if (!build && !wire) go("Build");
    show(null);
    N(`${i.name} added`);
  }
  function remove() {
    if (!item) return;
    save({
      ...doc,
      items: doc.items.filter((v) => v !== item),
      links: doc.links.filter((l) => ![l.from, l.to].some((p) => p.startsWith(item.id + "."))),
    });
    select("");
    log(`${item.name} removed`);
  }
  const update = (i: Item) => save({ ...doc, items: doc.items.map((v) => (i.id === v.id ? i : v)) });
  function duplicate() {
    if (!item) return;
    if (!item.mesh && !item.modelId) {
      add(item.sku || item.kind);
      return;
    }
    const copy: Item = {
      ...item,
      id: (item.modelId?"part_":"mesh_") + Date.now(),
      motor:item.motor?{...item.motor,loadId:undefined}:undefined,
      name: item.name + " copy",
      pos: [item.pos[0], item.pos[1] + 20, item.pos[2] + 20],
    };
    save({ ...doc, items: [...doc.items, copy] });
    select(copy.id);
  }
  const openRef = useRef(open);
  openRef.current = open;
  useEffect(() => {
    let version = 0;
    async function read() {
      const n = ++version;
      try {
        if(location.hash.startsWith("#example=")){
          const e=exampleById.get(location.hash.slice(9));
          if(!e)return N("Example not found. Browse Examples to choose a project.");
          window.history.replaceState(null,"",location.pathname+location.search);
          openRef.current(exampleProject(e));
          return;
        }
        const p = await readShare();
        if (n !== version || !p) return;
        openRef.current({ ...p, title: (p.title + " · copy").slice(0, 120) });
        window.history.replaceState(null, "", location.pathname + location.search);
        N("Shared copy opened. Review code before pressing Run.");
      } catch (e) {
        if (n === version) N(e instanceof Error ? e.message : "Cannot open this share");
      }
    }
    void read();
    window.addEventListener("hashchange", read);
    return () => {
      ++version;
      window.removeEventListener("hashchange", read);
    };
  }, []);
  function command(raw: string) {
    const q = raw.trim().toLowerCase();
    if (q === "clear") setLogs([]);
    else if (q === "run") run();
    else if (q === "pause") pause();
    else if (q === "reset") reset();
    else if (q === "help") log("Commands: run, pause, reset, clear, help");
    else log("Unknown command — type help for available commands", "warn");
  }
  function action() {
    if (next === 0) {
      open(makeProject(0));
      guide(true);
    } else if (next === 1) {
      go("Build");
      add("led");
    } else if (next === 2) {
      select(extras[0].id);
      go("Wire");
    } else if (next === 3) go("Code");
    else if (next === 4) run();
    else if (next === 5) show("Share");
    else guide(false);
  }
  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => N(""), 2200);
    return () => clearTimeout(t);
  }, [notice]);
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (
        dialog ||
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      )
        return;
      if (e.key === "Escape") {
        Z(false);
        M(false);
        setStart("");
        if (innerWidth <= 1100) I(false);
        if (innerWidth <= 850) L(false);
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        e.shiftKey ? redo() : undo();
      }
      if (e.key === "/" && !e.ctrlKey) {
        e.preventDefault();
        if (!build && !wire) go("Build");
        setOutliner(false);
        L(true);
        if (innerWidth <= 850) I(false);
        Z(false);
        requestAnimationFrame(() => document.getElementById("partSearch")?.focus());
      }
      if (e.key === "Delete" && build) remove();
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  const scene =
    build || code ? (
      <Scene
        key={index}
        frame={frame}
        mechanics={mechanics}
        doc={doc}
        selected={selected}
        select={chooseInScene}
        update={update}
        add={(kind, pos) => add(kind, undefined, pos)}
        focus={focus}
        toggleFocus={() => Z(!focus)}
        snap={snap}
        setSnap={setSnap}
        grid={grid}
        toggleGrid={toggleGrid}
        playing={player !== "ready"}
        seconds={seconds}
      />
    ) : null;
  const rail = [
    ["Projects", LayoutGrid, () => show("Projects")],
    ["Components", Boxes, () => panel(false)],
    ["Scene tree", Layers3, () => panel(true)],
    ["Mechanical CAD", PencilRuler, () => go("CAD")],
    ["PCB designer", CircuitBoard, () => go("PCB")],
    ["Robotics Lab", Bot, () => go("Robotics Lab")],
    ["Challenges", Trophy, () => show("Challenges")],
    ["AI assistant", Sparkles, () => show("Assistant")],
  ] as const;
  const active =
    build || wire
      ? left
        ? outliner
          ? "Scene tree"
          : "Components"
        : null
      : mode === "CAD"
        ? "Mechanical CAD"
        : mode === "PCB"
          ? "PCB designer"
          : mode;
  return (
    <div
      className="app"
      onPointerDown={(e) => {
        if (!(e.target as HTMLElement).closest(".project")) M(false);
      }}
    >
      <header className="topbar">
        <div className="top-left">
          <button className="brand" onClick={() => show("Projects")} title="My projects">
            <Brand />
            <span>RoboSim</span>
          </button>
          <i />
          <div className="project">
            <input
              aria-label="Project name"
              spellCheck={false}
              maxLength={60}
              title="Rename project"
              value={doc.title}
              onChange={(e) => save({ ...doc, title: e.target.value })}
              onBlur={() => {
                if (!doc.title.trim()) save({ ...doc, title: "Untitled project" });
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") e.currentTarget.blur();
              }}
              style={{ width: `${Math.min(19, Math.max(6, doc.title.length + 1))}ch` }}
            />
            <button aria-label="Project menu" aria-expanded={menu} onClick={() => M(!menu)}>
              <ChevronDown size={14} />
            </button>
            {menu && (
              <div className="pop">
                {(
                  [
                    ["Projects", FolderOpen],
                    ["Examples", LayoutGrid],
                    ["Models", Cuboid],
                    ["Account", UserRound],
                    ["Assistant", Sparkles],
                    ["New project", Plus],
                    ["Import", Upload],
                    ["Export", Download],
                  ] as const
                ).map(([t, Ic]) => (
                  <button
                    key={t}
                    onClick={() => {
                      M(false);
                      show(t);
                    }}
                  >
                    <Ic />
                    {t}
                  </button>
                ))}
              </div>
            )}
          </div>
          <div className="autosave" data-tip={storage} title={storage}>
            {saved || saving ? (
              <CloudCheck size={17} className={saving ? "pulse" : ""} />
            ) : (
              <CloudOff size={17} className="danger" />
            )}
          </div>
          <i className="divider" />
          <div className="undo-buttons">
            <button
              className="icon"
              aria-label="Undo"
              data-tip="Undo (Ctrl Z)"
              disabled={!history.length}
              onClick={undo}
            >
              <Undo2 />
            </button>
            <button
              className="icon"
              aria-label="Redo"
              data-tip="Redo"
              disabled={!future.length}
              onClick={redo}
            >
              <Redo2 />
            </button>
          </div>
        </div>
        <nav className="modes" aria-label="Workspace mode">
          {modes.map(([t, Ic]) => (
            <button
              aria-pressed={mode === t}
              className={mode === t ? "active" : ""}
              key={t}
              aria-label={t}
              onClick={() => go(t)}
            >
              <Ic size={17} />
              {t}
            </button>
          ))}
        </nav>
        <div className="top-right">
          <div className="player">
            <button className="run" disabled={running} onClick={run}>
              <Play size={15} fill="currentColor" />
              {running ? "Running" : player === "paused" ? "Resume" : "Run"}
            </button>
            <button
              disabled={!running}
              data-tip="Pause"
              aria-label="Pause"
              className="icon"
              onClick={pause}
            >
              <Pause fill="currentColor" />
            </button>
            <button data-tip="Reset simulation" aria-label="Reset" className="icon" onClick={reset}>
              <RotateCcw />
            </button>
          </div>
          <i />
          <button className="export" onClick={() => show("Export")} title="Export" aria-label="Export">
            <Download size={16} />
            <span>Export</span>
          </button>
          <button className="primary share" onClick={() => show("Share")} aria-label="Share">
            <Share2 size={15} />
            Share
          </button>
        </div>
      </header>
      {!focus && <GalleryBar key={"lesson-"+index} doc={doc} show={show} open={open}/>}
      {guided && (
        <div className="guided">
          <GraduationCap size={17} />
          First Light · {progress.filter(Boolean).length}/6{" "}
          <span>{goals[next] || "Mission complete! First Light earned."}</span>
          <button className="link" onClick={action}>
            {["Open rover", "Add LED", "Open Wire", "Open Code", "Run", "Share"][next] || "Done"}
            <ArrowRight size={14} />
          </button>
          <button className="icon" aria-label="Close guide" onClick={() => guide(false)}>
            <X />
          </button>
        </div>
      )}
      <div className="shell">
        {!focus && (
          <nav className="rail" aria-label="Tools and projects">
            {rail.map(([name, Ic, action]) => (
              <button
                key={name}
                className={active === name ? "selected" : ""}
                aria-pressed={active === name}
                data-tip={name}
                aria-label={name}
                onClick={action}
              >
                <Ic />
              </button>
            ))}
            <div className="spacer" />
            <button data-tip="Help and shortcuts" aria-label="Help" onClick={() => show("Help")}>
              <CircleHelp />
            </button>
            <button data-tip="Settings" aria-label="Settings" onClick={() => show("Settings")}>
              <Settings />
            </button>
            <button
              className="avatar"
              aria-label="Account"
              data-tip="Account and cloud projects"
              onClick={() => show("Account")}
            >
              <UserRound size={16} />
            </button>
          </nav>
        )}
        {!focus && ((left && (build || wire)) || (right && build)) && (
          <button
            className={"panel-shade " + (right && build ? "inspecting" : "")}
            aria-label="Close side panel"
            onClick={() => {
              if (innerWidth <= 850) L(false);
              I(false);
            }}
          />
        )}
        {!focus && left && build && outliner && (
          <SceneList
            doc={doc}
            selected={selected}
            choose={chooseInScene}
            hide={() => L(false)}
            library={() => setOutliner(false)}
          />
        )}
        {!focus && left && (build || wire) && !outliner && (
          <Library
            add={add}
            electrical={wire}
            selected={item}
            favs={favs}
            favorite={(s) => favorite((f) => (f.includes(s) ? f.filter((a) => s !== a) : [...f, s]))}
            recent={recent}
            hide={() => L(false)}
            explore={() => show("Components")}
          />
        )}
        <main>
          <ConsolePanel
            frame={frame}
            serial={serial}
            clearSerial={clearSerial}
            doc={doc}
            logs={logs}
            clear={() => setLogs([])}
            seconds={seconds}
            player={player}
            command={command}
            code={code}
          >
            {build ? (
              scene
            ) : mode === "Model" ? (
              <Model
                doc={doc}
                selected={selected}
                select={select}
                save={save}
                done={() => go("Build")}
                grid={grid}
                toggleGrid={toggleGrid}
                snap={snap}
                setSnap={setSnap}
                focus={focus}
                toggleFocus={() => Z(!focus)}
              />
            ) : wire ? (
              <Wire
                frame={frame}
                doc={doc}
                selected={selected}
                select={select}
                remove={remove}
                add={add}
                save={save}
                start={start}
                setStart={setStart}
              />
            ) : code ? (
              <Code step={step} reset={reset} doc={doc} save={save} log={log} pause={pause}>
                {scene}
              </Code>
            ) : sim ? (
              <Simulation
                mechanics={mechanics}
                doc={doc}
                save={save}
                frame={frame}
                log={log}
                onProgress={milestone}
                onRange={onRange}
                seconds={seconds}
                player={player}
                lab={mode === "Robotics Lab"}
                start={run}
                pause={pause}
                reset={reset}
              />
            ) : (
              <Design
                pcb={mode === "PCB"}
                key={mode}
                doc={doc}
                save={save}
                done={(id) => {
                  go("Build");
                  if (id) chooseInScene(id);
                }}
                notify={N}
              />
            )}
            {build && !right && !focus && (
              <button
                className="floating restore"
                title="Show Inspector"
                onClick={() => {
                  if (innerWidth <= 850) L(false);
                  I(true);
                }}
              >
                <PanelRightOpen size={16} />
              </button>
            )}
            {build && !left && !focus && (
              <button
                className="floating restore restore-left"
                title="Show components"
                onClick={() => panel(false)}
              >
                <PanelLeftOpen size={16} />
              </button>
            )}
            {notice && (
              <div role="status" className="notice">
                {notice}
              </div>
            )}
          </ConsolePanel>
        </main>
        {right && build && !focus && (
          <Inspector
            mechanics={mechanics}
            frame={frame}
            save={save}
            key={item?.id}
            doc={doc}
            item={item}
            select={chooseInScene}
            update={update}
            remove={remove}
            duplicate={duplicate}
            editMesh={() => go("Model")}
            hide={() => I(false)}
            learn={() => show("Learn")}
            connect={(p) => {
              go("Wire");
              setStart(p);
            }}
            unlink={(i) => save({ ...doc, links: doc.links.filter((_, j) => j !== i) })}
          />
        )}
      </div>
      <footer>
        <div className={"status " + (info.error ? "danger" : player === "paused" ? "peach" : "")}>
          <b />
          {!saved && !saving
            ? "Local save failed"
            : info.error
              ? "Check project"
              : player === "running"
                ? "Running"
                : player === "paused"
                  ? "Paused"
                  : "Ready"}
        </div>
        <i />
        <button
          className="footer-parts"
          title="Show scene tree"
          onClick={() => {
            Z(false);
            panel(true);
          }}
        >
          <Box />
          {doc.items.length} components
        </button>
        <button className="footer-connections" title="Open wiring" onClick={() => go("Wire")}>
          <Cable />
          {doc.links.length} connections
        </button>
        <div className="spacer" />
        <button title="Workspace help" onClick={() => show("Help")}>
          {frame.issues.length ? frame.issues.length + " circuit warnings" : "Physics lab"}
        </button>
        <i />
        <span>
          <Activity />
          {time(seconds)}
        </span>
        <i />
        <button onClick={() => show("Settings")}>
          <Magnet />
          Snap: {snap ? snap + " mm" : "Off"}
        </button>
        <i />
        <span>Units: mm</span>
      </footer>
      <Assistant
        key={index}
        doc={doc}
        visible={dialog === "Assistant"}
        close={() => show(null)}
        apply={(p) => {
          reset();
          save(p);
          show(null);
          go("Build");
          N("Applied changes · Review before running");
        }}
      />
      {dialog && dialog !== "Assistant" && (
        <Dialogs
          addModel={addModel}
          awards={awards}
          imported={(id) => {
            show(null);
            go("Build");
            chooseInScene(id);
            N("Mesh added · Select a motor to mount it");
          }}
          learn={() => {
            show(null);
            go("Robotics Lab");
          }}
          key={dialog}
          dialog={dialog}
          show={show}
          doc={doc}
          projects={projects}
          open={open}
          save={save}
          add={add}
          part={item ? component(item.sku || item.kind) : undefined}
          progress={progress}
          guide={() => {
            show(null);
            go("Build");
            guide(true);
          }}
          snap={snap}
          setSnap={setSnap}
          grid={grid}
          toggleGrid={toggleGrid}
          shared={() => setShared(true)}
        />
      )}
    </div>
  );
}
