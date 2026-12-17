import { useState, useEffect } from "react";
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
  project,
  starter,
  programInfo,
  time,
  type Mode,
  type Item,
  type Project,
  type Point,
  type Player,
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
import Dialogs, { fromLink, goals } from "./Dialogs";

const modes = [
  ["Build", Box],
  ["Model", Cuboid],
  ["Wire", Cable],
  ["Code", CodeXml],
  ["Simulate", Activity],
] as const;
const first = fromLink();
const base = first || project();
const boot = (p: Project): Log[] => [
  ["10:24:01", "Opened project: " + p.title, "info"],
  ["10:24:01", `${p.items.length} components and ${p.links.length} connections loaded`, "ok"],
  ["10:24:02", "Simulation preview ready", "ok"],
];
const startProjects = [
  base,
  project("Obstacle Avoider", "rover", "Class projects"),
  project("LED Blink", "starter", "Electronics"),
];
function Brand() {
  return (
    <svg width="32" height="32" viewBox="0 0 32 32" fill="none" aria-hidden>
      <path
        d="M16 4v6M3 16v5m26-5v5"
        stroke="currentColor"
        strokeWidth="3.2"
        strokeLinecap="round"
      />
      <circle cx="16" cy="4.3" r="2.6" fill="currentColor" />
      <rect x="4.5" y="8" width="23" height="19" rx="4" fill="currentColor" />
      <rect x="7.6" y="12.6" width="16.8" height="10.6" rx="4" fill="#1b1b2e" />
      <path
        d="M12 16.6v2.6m8-2.6v2.6"
        stroke="currentColor"
        strokeWidth="2.7"
        strokeLinecap="round"
      />
    </svg>
  );
}
export default function App() {
  const [projects, setProjects] = useState(startProjects),
    [index, setIndex] = useState(0),
    doc = projects[index];
  const [history, H] = useState<Project[]>([]),
    [future, R] = useState<Project[]>([]);
  const [mode, setMode] = useState<Mode>("Build"),
    [selected, select] = useState(
      base.items.find((i) => i.kind === "uno")?.id || base.items[0]?.id || "",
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
  const [player, play] = useState<Player>("ready"),
    [seconds, clock] = useState(0),
    [logs, setLogs] = useState<Log[]>(() => boot(base)),
    [notice, N] = useState(""),
    [saving, setSaving] = useState(false);
  const [guided, guide] = useState(false),
    [ran, setRan] = useState(false),
    [shared, setShared] = useState(false);
  const build = mode === "Build",
    wire = mode === "Wire",
    code = mode === "Code",
    sim = mode === "Simulate" || mode === "Robotics Lab",
    running = player === "running",
    info = programInfo(doc);
  const extras = doc.items.filter(
    (i) => i.kind === "led" && !initialItems.some((a) => a.id === i.id),
  );
  const progress = [
      true,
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
  const log = (s: string, kind: Log[2] = "info") =>
    setLogs((l) => [...l.slice(-150), [new Date().toTimeString().slice(0, 8), s, kind]]);
  function replace(p: Project) {
    setProjects((all) => all.map((v, i) => (i === index ? p : v)));
    setSaving(true);
    setShared(false);
  }
  function save(p: Project) {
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
    if (i === undefined) {
      setProjects([...projects, p]);
      setIndex(projects.length);
    } else setIndex(i);
    select(p.items.find((i) => i.kind === "uno")?.id || p.items[0]?.id || "");
    H([]);
    R([]);
    go("Build");
    reset();
    show(null);
    setLogs(boot(p));
    guide(false);
    setRan(false);
    setShared(false);
  }
  function add(key: string, schematic?: Point, drop?: V3) {
    const part = component(key);
    if (!part || part.kind === "custom" || !Object.hasOwn(catalog, part.kind)) return;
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
  const update = (i: Item) =>
    save({ ...doc, items: doc.items.map((v) => (i.id === v.id ? i : v)) });
  function duplicate() {
    if (!item) return;
    if (!item.mesh) {
      add(item.sku || item.kind);
      return;
    }
    const copy: Item = {
      ...item,
      id: "mesh_" + Date.now(),
      name: item.name + " copy",
      pos: [item.pos[0], item.pos[1] + 20, item.pos[2] + 20],
    };
    save({ ...doc, items: [...doc.items, copy] });
    select(copy.id);
  }
  const run = () => {
    if (info.error) {
      N(info.error);
      log(info.error, "error");
      return;
    }
    if (!running) {
      play("running");
      setRan(true);
      log("Simulation started · Prototype", "ok");
      log(info.message);
    }
  };
  const pause = () => {
    if (running) {
      play("paused");
      log("Simulation paused at " + time(seconds), "warn");
    }
  };
  const reset = () => {
    clock(0);
    play("ready");
    log("Simulation reset");
  };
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
    if (next === 1) {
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
    if (!running) return;
    const id = setInterval(() => clock((t) => +(t + 0.1).toFixed(1)), 100);
    return () => clearInterval(id);
  }, [running]);
  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => N(""), 2200);
    return () => clearTimeout(t);
  }, [notice]);
  useEffect(() => {
    if (!saving) return;
    const t = setTimeout(() => setSaving(false), 450);
    return () => clearTimeout(t);
  }, [doc, saving]);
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
          <div className="autosave" data-tip={saving ? "Saving…" : "Autosaved in this session"}>
            <CloudCheck size={17} className={saving ? "pulse" : ""} />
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
          <button
            className="export"
            onClick={() => show("Export")}
            title="Export"
            aria-label="Export"
          >
            <Download size={16} />
            <span>Export</span>
          </button>
          <button className="primary share" onClick={() => show("Share")} aria-label="Share">
            <Share2 size={15} />
            Share
          </button>
        </div>
      </header>
      {guided && (
        <div className="guided">
          <GraduationCap size={17} />
          First Light · {progress.filter(Boolean).length}/6{" "}
          <span>{goals[next] || "Mission complete! First Light earned."}</span>
          <button className="link" onClick={action}>
            {["", "Add LED", "Open Wire", "Open Code", "Run", "Share"][next] || "Done"}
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
              aria-label="Personal projects"
              onClick={() => show("Projects")}
            >
              JD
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
            favorite={(s) =>
              favorite((f) => (f.includes(s) ? f.filter((a) => s !== a) : [...f, s]))
            }
            recent={recent}
            hide={() => L(false)}
            explore={() => show("Components")}
          />
        )}
        <main>
          <ConsolePanel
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
              <Code doc={doc} save={save} log={log} pause={pause}>
                {scene}
              </Code>
            ) : sim ? (
              <Simulation
                seconds={seconds}
                player={player}
                lab={mode === "Robotics Lab"}
                start={run}
                pause={pause}
                reset={reset}
              />
            ) : (
              <Design pcb={mode === "PCB"} key={mode} />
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
          {info.error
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
        <button title="About this prototype" onClick={() => show("Help")}>
          Prototype simulation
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
      {dialog && (
        <Dialogs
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
