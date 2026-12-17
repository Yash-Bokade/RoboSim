import type { Project } from "../lab";
import { validateProject } from "../projectFile";

export interface User { email: string }
export interface Revision { revision: number; title: string; updated: number }
export interface CloudProject extends Revision { id: string }
export interface Share { token: string; title: string; created: number; expires: number | null }

async function api<T>(path: string, method = "GET", data?: unknown): Promise<T> {
  let response: Response;
  try {
    response = await fetch("/api/" + path, {
      method,
      credentials: "same-origin",
      cache: "no-store",
      redirect: "error",
      headers: { "Content-Type": "application/json", "X-RoboSim": "1" },
      body: method === "GET" ? undefined : JSON.stringify(data ?? {}),
      signal: AbortSignal.timeout(30_000),
    });
  } catch {
    throw Error("Could not reach the project server. Your local copy is unchanged.");
  }
  const result = await response.json().catch(() => null);
  if (!response.ok || !result)
    throw Error(result?.error ?? "Project server unavailable. Check your connection.");
  return result;
}

type Session = { user: User | null };
export const session = () => api<Session>("session");
export const signIn = (register: boolean, email: string, password: string) =>
  api<Session>(register ? "auth/register" : "auth/login", "POST", { email, password });
export const signOut = () => api<Session>("auth/logout", "POST");
export const projects = () => api<{ projects: CloudProject[] }>("projects");
export const versions = (id: string) => api<{ versions: Revision[] }>("projects/" + id + "/versions");
export const saveProject = (document: Project, previous?: CloudProject) =>
  api<{ id: string; revision: number }>(
    previous ? "projects/" + previous.id : "projects",
    previous ? "PUT" : "POST",
    { document: validateProject(document), revision: previous?.revision },
  );
export const deleteProject = (id: string) => api("projects/" + id, "DELETE");
async function readProject(path: string): Promise<Project> {
  return validateProject((await api<{ document: unknown }>(path)).document);
}
export const openProject = (id: string, revision: number) =>
  readProject("projects/" + id + "/versions/" + revision);
export const shares = () => api<{ shares: Share[] }>("shares");
export const createShare = (document: Project) =>
  api<Share>("shares", "POST", { document: validateProject(document) });
export const revokeShare = (token: string) => api("shares/" + token, "DELETE");
export const shareUrl = (token: string) => location.origin + location.pathname + "#share=" + token;

export async function readShare(): Promise<Project | null> {
  if (!location.hash.startsWith("#share=")) return null;
  const token = location.hash.slice(7);
  if (!/^[\w-]{43}$/.test(token)) throw Error("Invalid RoboSim share link.");
  return readProject("shares/" + token);
}
