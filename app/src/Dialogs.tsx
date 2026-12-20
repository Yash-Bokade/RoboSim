import { ExampleBrowser, ModelBrowser } from "./gallery/Gallery";
import { exampleById, examples, scout, exampleProject } from "./gallery/examples";
import { modelImage } from "./gallery/hardware";
import { modelObject } from "./gallery/assets";
import { useState, useRef, useEffect, type ReactNode } from "react";
import {
  ArrowRight,
  Award,
  Check,
  CircleCheck,
  Download,
  Folder,
  FolderPlus,
  Plus,
  Trophy,
  Upload,
  X,
} from "lucide-react";
import { AccountPanel, SharePanel } from "./cloud";
import { makeProject, templates } from "./templates";
import { couplersAtRest } from "./physics/coupler";
import { exportPcb } from "./design/pcb";
import { ImportPanel } from "./importPanel";
import { validateProject } from "./projectFile";
import * as T from "three";
import { buildPart, type V3 } from "./models";
import { connections, stockHarness } from "./connections";
import {
  variants,
  catalog,
  parts,
  project,
  categories,
  files,
  partImage,
  type Project,
  type Item,
  type Dialog,
  type Part,
} from "./lab";
import { SearchBox, Specs } from "./Panels";
import Scene from "./Scene";
import { meshObject } from "./mesh";

function csvCell(value: string) {
  const safe = /^[\s]*[=+@-]/.test(value) ? "'" + value : value;
  return '"' + safe.replaceAll('"', '""') + '"';
}
async function download(doc: Project, type: number) {
  let data: BlobPart = JSON.stringify(validateProject(doc)),
    ext = ".robosim.json";
  if ([1, 4, 5].includes(type)) {
    const { GLTFExporter } = await import("three/examples/jsm/exporters/GLTFExporter.js");
    const scene = new T.Scene();
    const units = type === 1 ? 0.001 : 1;
    for (const item of doc.items) {
      if (item.id === "wire" && !stockHarness(doc)) continue;
      const o = item.modelId ? await modelObject(item.modelId) : item.mesh ? meshObject(item.mesh) : buildPart(item.id, item.kind);
      delete o.userData.data;
      o.name = item.name.replace(/[\r\n]/g, " ");
      o.position.set(...item.pos).multiplyScalar(units);
      o.scale.setScalar(item.scale * units * 25);
      o.rotation.set(...(item.rot.map(T.MathUtils.degToRad) as V3));
      scene.add(o);
    }
    const wires = connections(doc);
    wires.add(couplersAtRest(doc));
    wires.scale.setScalar(units * 25);
    scene.add(wires);
    scene.updateMatrixWorld(true);
    if (type === 1) {
      data = (await new GLTFExporter().parseAsync(scene, { binary: true })) as ArrayBuffer;
      ext = ".glb";
    } else if (type === 4) {
      const { OBJExporter } = await import("three/examples/jsm/exporters/OBJExporter.js");
      data = new OBJExporter().parse(scene);
      ext = ".obj";
    } else {
      const { STLExporter } = await import("three/examples/jsm/exporters/STLExporter.js");
      data = new STLExporter().parse(scene, { binary: true }).buffer as ArrayBuffer;
      ext = ".stl";
    }
  } else if (type === 2) {
    data = Uint8Array.from(exportPcb(doc)).buffer;
    ext = "-pcb.zip";
  } else if (type === 3) {
    data = doc.programs[doc.language];
    ext = "-" + files[doc.language];
  } else if (type === 6) {
    data =
      "ID,Part,Kind,SKU\r\n" +
      doc.items.map((i) => [i.id, i.name, i.kind, i.modelId || i.sku || i.kind].map(csvCell).join(",")).join("\r\n");
    ext = "-bom.csv";
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([data]));
  a.download = doc.title + ext;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 3000);
}
export function Modal({
  title,
  close,
  wide,
  children,
}: {
  title: string;
  close: () => void;
  wide?: boolean;
  children: ReactNode;
}) {
  const box = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = box.current!;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog
      aria-label={title}
      ref={box}
      className={wide ? "wide" : ""}
      onCancel={close}
      onMouseDown={(e) => {
        if (e.target === box.current) close();
      }}
    >
      <div className="modal-content">
        <div className="modal-head">
          <h2>{title}</h2>
          <button className="icon" aria-label="Close" onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
function Explorer({ add }: { add: (s: string) => void }) {
  const [query, Q] = useState(""),
    [cat, C] = useState(categories[0]),
    [selected, P] = useState(variants[0]),
    [limit, L] = useState(40);
  const clean = (s: string) => s.toLowerCase().replaceAll("ohm", "ω").replaceAll(" ", "");
  const data = variants.filter(
    (p) =>
      (cat === categories[0] || p.category === cat) &&
      clean([p.name, p.sku, p.type, p.category].join(" ")).includes(clean(query)),
  );
  const part = data.includes(selected) ? selected : data[0];
  return (
    <div className="explorer-body">
      <div className="explorer-list">
        <div className="dialog-tools">
          <SearchBox value={query} change={Q} />
          <select aria-label="Filter by category" value={cat} onChange={(e) => C(e.target.value)}>
            {categories.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </div>
        <p>
          {data.length.toLocaleString()} part variants · {parts.length} base models
        </p>
        <div className="explorer-grid scroll">
          {data.slice(0, limit).map((p) => (
            <button
              key={p.sku}
              className={"tile " + (p.sku === part.sku ? "selected" : "")}
              onClick={() => P(p)}
            >
              <img src={partImage(p.kind)} alt="" />
              {p.name}
            </button>
          ))}
          {!data.length && <p>No matching components</p>}
          {data.length > limit && (
            <button className="link" onClick={() => L(limit + 50)}>
              Show more
            </button>
          )}
        </div>
      </div>
      <div className="explorer-details scroll">
        {part ? (
          <>
            <Scene
              doc={{
                ...project(),
                links: [],
                items: [
                  {
                    id: "preview",
                    kind: part.kind,
                    name: part.name,
                    pos: [0, 0, 0],
                    rot: [0, 0, 0],
                    scale: 1,
                  },
                ],
              }}
              selected=""
              select={() => {}}
              update={() => {}}
              add={() => {}}
              focus={false}
              toggleFocus={() => {}}
              snap={0}
              setSnap={() => {}}
              grid={false}
              toggleGrid={() => {}}
              playing={false}
              seconds={0}
              preview
            />
            <h3>{part.name}</h3>
            <p>Drag to orbit · {part.sku}</p>
            <Specs part={part} />
            <button className="primary" onClick={() => add(part.sku)}>
              <Plus />
              Add to workspace
            </button>
          </>
        ) : (
          <div className="empty">
            <button
              className="outline"
              onClick={() => {
                Q("");
                C(categories[0]);
              }}
            >
              Reset filters
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
export const goals = [
  "Open Warehouse Rover",
  "Add an LED from Components",
  "Wire D13 to Anode and GND to Cathode",
  "Edit the program in Code",
  "Run the simulation",
  "Share the project link",
];

export default function Dialogs({
  addModel,
  dialog,
  awards,
  imported,
  learn,
  show,
  doc,
  projects,
  open,
  add,
  part,
  progress,
  guide,
  snap,
  setSnap,
  grid,
  toggleGrid,
  shared,
  save,
}: {
  dialog: Dialog;
  addModel: (item:Item)=>void;
  awards: string[];
  imported: (id: string) => void;
  learn: () => void;
  show: (d: Dialog) => void;
  doc: Project;
  projects: Project[];
  open: (p: Project, i?: number) => void;
  add: (s: string) => void;
  part?: Part;
  progress: boolean[];
  guide: () => void;
  snap: number;
  setSnap: (s: number) => void;
  grid: boolean;
  toggleGrid: () => void;
  shared: () => void;
  save: (p: Project) => void;
}) {
  const [query, Q] = useState(""),
    [folder, F] = useState("All projects"),
    [name, N] = useState(""),
    [template, Tpl] = useState(0),
    [status, S] = useState(""),
    [busy, B] = useState(false),
    [addFolder, AF] = useState(false);
  const close = () => show(null);
  if (!dialog) return null;
  const folders = [...new Set(projects.map((p) => p.folder))];
  const count = progress.filter(Boolean).length;
  const titles: Record<string, string> = {
    Projects: "My projects",
    Models:"3D models",
    Components: "Component explorer",
    Challenges: "Challenge center",
    Help: "Workspace help",
    Share: "Share project",
    Import: "Import project",
    Export: "Export project",
    Learn: part?.name || "",
  };
  return (
    <Modal
      title={titles[dialog] || dialog}
      close={close}
      wide={["Projects", "Components","Examples","Models"].includes(dialog)}
    >
      {dialog === "Examples" ? <ExampleBrowser open={open}/> : dialog==="Models"? <ModelBrowser add={addModel} open={open}/> : dialog === "Components" ? (
        <Explorer add={add} />
      ) : dialog === "Projects" ? (
        <div className="dashboard scroll">
          <div className="dialog-tools">
            <SearchBox value={query} change={Q} placeholder="Search projects..." />
            <button className="outline" onClick={() => show("Import")}>
              <Upload />
              Import
            </button>
            <button className="primary" onClick={() => show("New project")}>
              <Plus />
              New project
            </button>
          </div>
          <div className="project-shortcuts">
            <button onClick={()=>open(exampleProject(scout))}><img src={scout.image} alt=""/>Open Scout 01</button>
            <button onClick={()=>show("Examples")}>Browse {examples.length} examples<ArrowRight size={14}/></button>
            <button onClick={()=>show("Models")}>3D models<ArrowRight size={14}/></button>
          </div>
          <div className="folders">
            {["All projects", ...folders].map((f) => (
              <button key={f} className={folder === f ? "active" : ""} onClick={() => F(f)}>
                <Folder size={15} />
                {f}
              </button>
            ))}
            <button title="Move current project to a folder" onClick={() => AF(!addFolder)}>
              <FolderPlus size={16} />
              Organize
            </button>
          </div>
          {addFolder && (
            <form
              className="dialog-tools"
              onSubmit={(e) => {
                e.preventDefault();
                if (name.trim()) {
                  save({ ...doc, folder: name.trim() });
                  AF(false);
                  F(name.trim());
                }
              }}
            >
              <input
                maxLength={120}
                placeholder="Folder for current project"
                value={name}
                onChange={(e) => N(e.target.value)}
              />
              <button className="outline">Move {doc.title}</button>
            </form>
          )}
          <h3>Recent projects</h3>
          <div className="dashboard-grid">
            {projects.map((p, i) =>
              (!query || p.title.toLowerCase().includes(query.toLowerCase())) &&
              (folder === "All projects" || p.folder === folder) ? (
                <button key={i} className="tile" aria-current={p === doc} onClick={() => open(p, i)}>
                  <img
                    alt=""
                    src={exampleById.get(p.exampleId??"")?.image || (p.items[0]?.modelId ? modelImage(p.items[0].modelId) : partImage(
                      p.items.some((i) => i.kind === "chassis") ? "rover" : p.items[0]?.kind || "bread",
                    ))}
                  />
                  <h4>
                    <span>{p.title}</span>
                    {p === doc && <small>Open</small>}
                  </h4>
                  <p>
                    {p.folder} · {p.items.length} parts
                  </p>
                </button>
              ) : null,
            )}
            <div className="empty">No projects found</div>
          </div>
          <h3>Start from a template</h3>
          <div className="dashboard-grid">
            {templates.map((t, i) => (
              <button key={t} className="outline" onClick={() => open(makeProject(i, t))}>
                <Plus />
                {t}
              </button>
            ))}
          </div>
        </div>
      ) : dialog === "Share" ? (
        <SharePanel doc={doc} shared={shared} />
      ) : dialog === "Account" ? (
        <AccountPanel doc={doc} open={open} />
      ) : (
        <div className="dialog-body scroll">
          {dialog === "New project" && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (name.trim())
                  open(
                    makeProject(template, name.trim(), folder === "All projects" ? "Robotics" : folder),
                  );
              }}
            >
              <label>
                Project name
                <input
                  required
                  maxLength={60}
                  value={name}
                  placeholder="My new robot"
                  onChange={(e) => N(e.target.value)}
                />
              </label>
              <label>
                Template
                <select value={template} onChange={(e) => Tpl(+e.target.value)}>
                  {templates.map((t, i) => (
                    <option value={i} key={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Folder
                <select onChange={(e) => F(e.target.value)}>
                  {folders.map((f) => (
                    <option key={f}>{f}</option>
                  ))}
                </select>
              </label>
              <button disabled={!name.trim()} className="primary">
                Create project
              </button>
            </form>
          )}

          {dialog === "Export" && (
            <>
              <p>
                Export <b>{doc.title}</b> as
              </p>
              {[
                "Editable RoboSim project · JSON",
                "3D assembly · GLB",
                "PCB · Gerber, drill and BOM",
                "Source code · " + files[doc.language],
                "3D assembly · OBJ (mm)",
                "3D assembly · STL (mm)",
                "Parts list · CSV",
              ].map((t, i) => (
                <button
                  key={t}
                  className={"export-option " + (template === i ? "active" : "")}
                  onClick={() => Tpl(i)}
                >
                  {t}
                  {template === i && <Check size={15} />}
                </button>
              ))}
              {template === 2 && (
                <p className="peach">Check design rules and review footprints before fabrication.</p>
              )}
              <button
                className="primary"
                disabled={busy}
                onClick={async () => {
                  B(true);
                  try {
                    await download(doc, template);
                    S("Download started");
                  } catch (e) {
                    S(e instanceof Error ? e.message : "Export failed.");
                  }
                  B(false);
                }}
              >
                <Download />
                {busy ? "Preparing…" : "Export"}
              </button>
              <p>{status}</p>
            </>
          )}
          {dialog === "Import" && (
            <ImportPanel doc={doc} open={open} save={save} close={close} imported={imported} />
          )}
          {dialog === "Challenges" && (
            <>
              <div className="mission">
                <Trophy />
                Robotics foundations · Mission 01
              </div>
              <h3>Blink an LED</h3>
              <p>
                Build your first circuit, run a program and share your rover. {count}/{goals.length}{" "}
                complete.
              </p>
              <progress value={count} max={goals.length} />
              {goals.map((goal, i) => (
                <div key={goal} className={"goal " + (progress[i] ? "done" : "")}>
                  <CircleCheck size={16} />
                  {goal}
                </div>
              ))}
              <div className="mission">
                <Award />
                First Light · {count === goals.length ? "Earned" : "Complete the mission to unlock"}
              </div>
              <button className="primary" onClick={guide}>
                Start guided tutorial <ArrowRight />
              </button>
              <h3 style={{ marginTop: 24 }}>Warehouse operations</h3>
              <p>Use the Robotics Lab to complete four tasks. Progress stays on this device.</p>
              {[
                ["pickup", "Collect a package"],
                ["delivery", "Deliver it to the drop zone"],
                ["fleet", "Coordinate a fleet"],
                ["trained", "Train a navigation policy"],
              ].map(([id, goal]) => (
                <div key={id} className={"goal " + (awards.includes(id) ? "done" : "")}>
                  <CircleCheck size={16} />
                  {goal}
                </div>
              ))}
              <button className="outline" onClick={learn}>
                Open Robotics Lab <ArrowRight />
              </button>
            </>
          )}
          {dialog === "Settings" && (
            <>
              <label>
                Grid snapping
                <select value={snap} onChange={(e) => setSnap(+e.target.value)}>
                  {[0, 1, 5, 10, 25].map((n) => (
                    <option key={n} value={n}>
                      {n ? n + " mm" : "Off"}
                    </option>
                  ))}
                </select>
              </label>
              <button className="outline" onClick={toggleGrid}>
                {grid ? "Hide" : "Show"} engineering grid
              </button>
              <p>
                This browser saves your workspace locally. Use Account to save a private copy on the
                server. Shared links open a separate copy.
              </p>
            </>
          )}
          {dialog === "Learn" && part && (
            <>
              <img className="learn-image" src={partImage(part.kind)} />
              <p>{part.tip}</p>
              <Specs part={part} />
              <p>{part.pins.length ? `Pins: ${part.pins.join(", ")}` : "Mechanical component"}</p>
              <button className="primary" onClick={() => show("Challenges")}>
                Explore challenges
              </button>
            </>
          )}
          {dialog === "Help" && (
            <>
              <h3>Workspace controls</h3>
              {[
                "Drag the background to orbit · Right-drag to pan · Scroll to zoom",
                "Build: drag the selected part to move it.",
                "Wire: drag between pins, including pins on the same board. Drag a wire to bend it, or select it and drag either end to reconnect.",
                "Model: 1 Object · 2 Face · 3 Vertex · E Extrude · I Inset. Hold Shift while dragging for unsnapped edits.",
                "Click or drag parts from the library to add them.",
                "V Select · G Move · R Rotate · S Scale · M Measure",
                "F Fit view · / Search · Delete Remove selection",
                "Ctrl/Cmd + Z Undo · Ctrl/Cmd + Shift + Z Redo",
              ].map((t) => (
                <p key={t}>{t}</p>
              ))}
              <h3>Experiment with a real load</h3>
              <p>
                Open Motor pendulum in Projects. Press Run and change gravity, mass and shaft offset in
                the motor inspector. Import a model or create one in CAD, then attach it to a motor.
              </p>
              <p>
                Wired drive links the controller to an H-bridge. Open Obstacle stop in Simulate to see a
                programmed rover brake 20 cm from a barrier. Electrical and mechanical models are
                approximations for learning. Inspect shared programs before running them.
              </p>
              <button className="primary" onClick={() => show("Challenges")}>
                Start a guided challenge
              </button>
            </>
          )}
        </div>
      )}
    </Modal>
  );
}
