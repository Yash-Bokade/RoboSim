import { useState } from "react";
import { Box } from "lucide-react";
import { files, type Item, type Project } from "./lab";
import { readGeometry } from "./geometryIO";
import { maxProjectBytes, validateProject } from "./projectFile";

const library = import.meta.glob<string>("../../assets/*/model.glb", {
  eager: true,
  query: "?url",
  import: "default",
});
const names = import.meta.glob<string>("../../assets/*/part.json", { eager: true, import: "name" });
const entries = Object.entries(library)
  .map(([path, url]) => ({
    name: names[path.replace("model.glb", "part.json")] || path.split("/").at(-2)!,
    url,
  }))
  .sort((a, b) => a.name.localeCompare(b.name));

export function ImportPanel({
  doc,
  open,
  save,
  close,
  imported,
}: {
  doc: Project;
  open: (p: Project) => void;
  save: (p: Project) => void;
  close: () => void;
  imported: (id: string) => void;
}) {
  const [unit, setUnit] = useState(0),
    [model, pick] = useState(0),
    [error, warn] = useState(""),
    [busy, wait] = useState(false);
  async function handle(file?: File) {
    wait(true);
    warn("");
    try {
      const fromLibrary = !file;
      if (!file) {
        const { url, name } = entries[model];
        const res = await fetch(url);
        if (!res.ok) throw Error("Cannot load the model.");
        file = new File([await res.blob()], name + ".glb");
      }
      const ext = file.name.toLowerCase().split(".").pop();
      if (ext === "json") {
        if (file.size > maxProjectBytes) throw Error("Choose a project under 8 MiB.");
        open(validateProject(JSON.parse(await file.text())));
      } else if (ext && ["obj", "glb", "stl"].includes(ext)) {
        const mesh = await readGeometry(file, fromLibrary ? 1000 : unit || undefined);
        const item: Item = {
          mesh,
          kind: "custom",
          id: "mesh_" + Date.now(),
          name: file.name.slice(0, -4),
          pos: [0, 45, 0],
          rot: [0, 0, 0],
          scale: 1,
        };
        save(validateProject({ ...doc, items: [...doc.items, item] }));
        imported(item.id);
      } else {
        const language = ext === "c" ? 3 : files.findIndex((f) => f.split(".").pop() === ext);
        if (language < 0 || file.size > 1024 * 1024)
          throw Error("Choose a supported source file under 1 MiB.");
        const programs = doc.programs.slice();
        programs[language] = await file.text();
        save(validateProject({ ...doc, programs, language, firmware: undefined }));
        close();
      }
    } catch (e) {
      warn(e instanceof Error ? e.message : "Could not open that file.");
    } finally {
      wait(false);
    }
  }
  return (
    <>
      <h3>Project, 3D model or source</h3>
      <p>
        JSON opens a separate project. OBJ, STL and GLB add an editable mesh to this assembly. Source
        replaces the matching program.
      </p>
      <label>
        3D file units
        <select value={unit} onChange={(e) => setUnit(+e.target.value)}>
          <option value={0}>Automatic · mm for OBJ/STL, m for GLB</option>
          {[
            [1, "mm"],
            [10, "cm"],
            [1000, "m"],
            [25.4, "in"],
          ].map(([v, label]) => (
            <option key={v} value={v}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <input
        aria-label="Import file"
        type="file"
        disabled={busy}
        accept=".json,.obj,.glb,.stl,.js,.ino,.py,.cpp,.c"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void handle(f);
          e.target.value = "";
        }}
      />
      <h3 style={{ marginTop: 20 }}>3D model library</h3>
      <p>Mount a detailed model on a motor or edit it in Model. For electrical pins use Components.</p>
      <label>
        Mechanical model
        <select value={model} onChange={(e) => pick(+e.target.value)}>
          {entries.map(({ name }, i) => (
            <option value={i} key={name}>
              {name}
            </option>
          ))}
        </select>
      </label>
      <button className="primary" disabled={busy} onClick={() => handle()}>
        <Box />
        {busy ? "Loading…" : "Add 3D model"}
      </button>
      <p className="danger" role="alert">
        {error}
      </p>
    </>
  );
}
