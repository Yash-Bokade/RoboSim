import { useState, useRef, useEffect, type ReactNode } from "react";
import {
  ArrowRight,
  Award,
  Check,
  CircleCheck,
  Download,
  Folder,
  FolderPlus,
  Link2,
  Plus,
  Trophy,
  Upload,
  X,
} from "lucide-react";
import { strToU8, strFromU8, zlibSync, unzlibSync, zipSync } from "fflate";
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
  type Dialog,
  type Part,
} from "./lab";
import { SearchBox, Specs } from "./Panels";
import Scene from "./Scene";
import { isMesh, meshObject } from "./mesh";

function validate(v: Project) {
  const point = (p?: { x: number; y: number }) =>
    p === undefined || (!!p && Number.isFinite(p.x) && Number.isFinite(p.y));
  if (
    typeof v?.title !== "string" ||
    !v.title.trim() ||
    !Array.isArray(v.items) ||
    v.items.length > 150 ||
    !v.items.every(
      (i) =>
        typeof i.id === "string" &&
        typeof i.name === "string" &&
        Object.hasOwn(catalog, i.kind) &&
        point(i.schematic) &&
        (i.kind === "custom" ? !!i.mesh && isMesh(i.mesh) : !i.mesh) &&
        [i.rot, i.pos].every(
          (a) => Array.isArray(a) && a.length === 3 && a.every(Number.isFinite),
        ) &&
        Number.isFinite(i.scale),
    ) ||
    !Array.isArray(v.programs) ||
    v.programs.length !== 4 ||
    !v.programs.every((t) => typeof t === "string") ||
    !files[v.language] ||
    !Array.isArray(v.links) ||
    !v.links.every(
      (l) => point(l.bend) && [l.from, l.to, l.color].every((k) => typeof k === "string"),
    ) ||
    typeof v.folder !== "string"
  )
    throw Error("Unsupported project format");
  return v;
}
export function fromLink() {
  try {
    const hash = location.hash;
    if (hash.startsWith("#robo="))
      return validate(
        JSON.parse(
          strFromU8(unzlibSync(Uint8Array.from(atob(hash.slice(6)), (c) => c.charCodeAt(0)))),
        ),
      );
  } catch {
    return null;
  }
}
function link(doc: Project) {
  return (
    location.href.split("#")[0] +
    "#robo=" +
    btoa(Array.from(zlibSync(strToU8(JSON.stringify(doc))), (c) => String.fromCharCode(c)).join(""))
  );
}
async function download(doc: Project, type: number) {
  let data: BlobPart = JSON.stringify(doc, null, 2),
    ext = ".robosim.json";
  if (type === 1) {
    const { GLTFExporter } = await import("three/examples/jsm/exporters/GLTFExporter.js");
    const scene = new T.Scene();
    for (const item of doc.items) {
      if (item.id === "wire" && !stockHarness(doc)) continue;
      const o = item.mesh ? meshObject(item.mesh) : buildPart(item.id, item.kind);
      o.name = item.name;
      o.position.set(...item.pos).multiplyScalar(0.001);
      o.scale.setScalar(item.scale * 0.025);
      o.rotation.set(...(item.rot.map(T.MathUtils.degToRad) as V3));
      scene.add(o);
    }
    const wires = connections(doc);
    wires.scale.setScalar(0.025);
    scene.add(wires);
    data = (await new GLTFExporter().parseAsync(scene, { binary: true })) as ArrayBuffer;
    ext = ".glb";
  }
  if (type === 2) {
    data = zipSync({
      "README.txt": strToU8("Illustrative RoboSim PCB output only. Not for fabrication."),
      "sample.gbr": strToU8(
        "G04 RoboSim sample*\n%FSLAX24Y24*%\n%MOMM*%\n%ADD10C,0.25*%\nD10*\nX10000Y10000D02*\nX30000Y30000D01*\nM02*",
      ),
      "bom.csv": strToU8("Part,Type\n" + doc.items.map((i) => `${i.name},${i.kind}`).join("\n")),
    }).slice().buffer;
    ext = "-pcb-sample.zip";
  }
  if (type === 3) {
    data = doc.programs[doc.language];
    ext = "-" + files[doc.language];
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
          {data.length.toLocaleString()} sample variants · {parts.length} base models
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
const templates = ["Warehouse Rover", "LED Starter", "Blank project"];
export default function Dialogs({
  dialog,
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
  const input = useRef<HTMLInputElement>(null),
    close = () => show(null);
  if (!dialog) return null;
  const url = dialog === "Share" ? link(doc) : "",
    folders = [...new Set(projects.map((p) => p.folder))];
  const count = progress.filter(Boolean).length;
  const titles: Record<string, string> = {
    Projects: "My projects",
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
      wide={["Projects", "Components"].includes(dialog)}
    >
      {dialog === "Components" ? (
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
                <button
                  key={i}
                  className="tile"
                  aria-current={p === doc}
                  onClick={() => open(p, i)}
                >
                  <img
                    alt=""
                    src={partImage(
                      p.items.some((i) => i.kind === "chassis")
                        ? "rover"
                        : p.items[0]?.kind || "bread",
                    )}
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
              <button
                key={t}
                className="outline"
                onClick={() => open(project(t, ["rover", "starter", "empty"][i]))}
              >
                <Plus />
                {t}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div className="dialog-body scroll">
          {dialog === "New project" && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (name.trim())
                  open(
                    project(
                      name.trim(),
                      ["rover", "starter", "empty"][template],
                      folder === "All projects" ? "Robotics" : folder,
                    ),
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
          {dialog === "Share" && (
            <>
              <h3>{doc.title}</h3>
              <p>
                Anyone with this link can open an editable copy of this snapshot in RoboSim. The
                data is included in the link, not uploaded to a server.
              </p>
              <label>
                Project link
                <input readOnly value={url} ref={input} onFocus={(e) => e.target.select()} />
              </label>
              <button
                className="primary"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(url);
                    S("Link copied");
                  } catch {
                    input.current?.select();
                    S(
                      document.execCommand("copy")
                        ? "Link copied"
                        : "Link selected — press Ctrl/Cmd + C to copy",
                    );
                  }
                  shared();
                }}
              >
                {status ? <Check /> : <Link2 />}
                {status || "Copy link"}
              </button>
            </>
          )}
          {dialog === "Export" && (
            <>
              <p>
                Export <b>{doc.title}</b> as
              </p>
              {[
                "Editable RoboSim project · JSON",
                "3D assembly · GLB",
                "PCB sample · Gerber + BOM",
                "Source code · " + files[doc.language],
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
                <p className="peach">Illustrative files only. Not for fabrication.</p>
              )}
              <button
                className="primary"
                disabled={busy}
                onClick={async () => {
                  B(true);
                  try {
                    await download(doc, template);
                    S("Download started");
                  } catch {
                    S("Export failed. Please try another format.");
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
            <>
              <p>
                Open an editable RoboSim JSON project or import source code into the current
                workspace.
              </p>
              <input
                type="file"
                accept=".json,.js,.ino,.py,.cpp,.c"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (!f) return;
                  try {
                    const text = await f.text();
                    if (f.name.endsWith(".json")) open(validate(JSON.parse(text)));
                    else {
                      const language = files.findIndex(
                        (t) => t.split(".")[1] === f.name.split(".").pop(),
                      );
                      const programs = [...doc.programs];
                      programs[language < 0 ? 3 : language] = text;
                      save({ ...doc, programs, language: language < 0 ? 3 : language });
                      close();
                    }
                  } catch {
                    S("Cannot open this file. Choose a valid RoboSim project.");
                  }
                }}
              />
              <p className="danger">{status}</p>
            </>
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
                Projects autosave in this workspace session. Export a project or copy a snapshot
                link before reloading.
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
              <h3>Prototype simulation</h3>
              <p>
                RoboSim previews LED states, delays and serial messages from the active example. It
                does not compile or execute code. Warehouse data, design checks and training results
                are illustrative.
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
