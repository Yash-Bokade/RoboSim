import { useEffect, useState } from "react";
import type { Project } from "./lab";
import { validateProject } from "./projectFile";
import { validateProject as validateEnvelope } from "../server/validate.mjs";

export type Workspace = { projects: Project[]; index: number; awards: string[] };
let db: IDBDatabase | undefined;
export async function restore(): Promise<Workspace | undefined> {
  db = await new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open("robosim", 1);
    req.onupgradeneeded = () => req.result.createObjectStore("local");
    req.onerror = () => reject(req.error);
    req.onsuccess = () => resolve(req.result);
  });
  const initial = await new Promise<Workspace | undefined>((resolve, reject) => {
    const read = db!.transaction("local").objectStore("local").get("workspace");
    read.onerror = () => reject(read.error);
    read.onsuccess = () => resolve(read.result);
  });
  if (!initial) return;
  try {
    const projects = initial.projects.map(validateProject);
    if (!projects[initial.index]) throw Error("Missing open project");
    return { projects, index: initial.index, awards: initial.awards ?? [] };
  } catch (error) {
    // Leave an incompatible local workspace intact for recovery.
    db.close();
    db = undefined;
    throw error;
  }
}

export function useAutosave(projects: Project[], index: number, awards: string[]) {
  const [status, setStatus] = useState("Saving…");
  useEffect(() => {
    if (!db) {
      setStatus("Local storage unavailable · Export to keep your work");
      return;
    }
    let active = true,
      started = false;
    setStatus("Saving…");
    const write = () => {
      if (started) return;
      started = true;
      const failed = () => {
        if (active) setStatus("Save failed · Export to keep your work");
      };
      try {
        // Never replace the last readable workspace with an incomplete rename
        // or an oversized assembly that could prevent reopening other projects.
        validateEnvelope(projects[index]);
        const tx = db!.transaction("local", "readwrite");
        tx.onabort = failed;
        tx.oncomplete = () => {
          if (active) setStatus("Saved on this device");
        };
        tx.objectStore("local").put({ projects, index, awards }, "workspace");
      } catch (error) {
        if (active && error instanceof Error) setStatus("Not saved · " + error.message);
        else failed();
      }
    };
    const t = setTimeout(write, 250);
    window.addEventListener("pagehide", write);
    return () => {
      active = false;
      clearTimeout(t);
      window.removeEventListener("pagehide", write);
    };
  }, [projects, index, awards]);
  return status;
}
