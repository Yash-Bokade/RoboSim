import { useEffect, useRef, useState } from "react";
import {
  Check, Clipboard, CloudUpload, FolderOpen, History, Link2, LogOut,
  RefreshCw, Trash2, Unlink,
} from "lucide-react";
import type { Project } from "../lab";
import * as cloud from "./client";
import "./style.css";

export { readShare } from "./client";

const date = (n: number) => new Date(n).toLocaleString(undefined, {
  dateStyle: "medium",
  timeStyle: "short",
});

// Keep request results in the modal that initiated them. An Open arriving after
// the user has closed the account dialog must never switch the active document.
function useRequests(load: () => Promise<void>) {
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(true);
  const mounted = useRef(false);
  async function run(task: () => Promise<string | void>) {
    setMessage("");
    setError("");
    setBusy(true);
    try {
      const result = await task();
      if (result) setMessage(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Request failed.");
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    mounted.current = true;
    // Strict Mode mounts twice during development.
    const timer = setTimeout(() => void run(load), 0);
    return () => {
      mounted.current = false;
      clearTimeout(timer);
    };
  }, []);
  const status = error ? (
    <p className="danger" role="alert">{error}</p>
  ) : (
    <div className="cloud-status" role="status">{busy ? "Connecting…" : message}</div>
  );
  return { run, status, busy, mounted };
}

export function AccountPanel({ doc, open }: { doc: Project; open: (doc: Project) => void }) {
  const [user, setUser] = useState<cloud.User | null | undefined>();
  const [register, setRegister] = useState(false);
  const [rows, setRows] = useState<cloud.CloudProject[]>([]);
  const [history, setHistory] = useState<{ id: string; versions: cloud.Revision[] }>();
  const [confirm, setConfirm] = useState<{ id: string; remove: boolean }>();

  async function reload() {
    setConfirm(undefined);
    setHistory(undefined);
    const session = await cloud.session();
    setUser(session.user);
    setRows([]);
    if (session.user) setRows((await cloud.projects()).projects);
  }
  const { run, status, busy, mounted } = useRequests(reload);

  function save(previous?: cloud.CloudProject) {
    void run(async () => {
      const { revision } = await cloud.saveProject(doc, previous);
      await reload();
      return "Saved “" + doc.title + "” as v" + revision + ".";
    });
  }
  function load(id: string, revision: number) {
    void run(async () => {
      const document = await cloud.openProject(id, revision);
      if (mounted.current) open(document);
    });
  }

  return (
    <div className="dialog-body scroll cloud-pane">
      <fieldset disabled={busy}>
        <div className="cloud-row">
          <h3>{user ? user.email : register ? "Create an account" : "Sign in"}</h3>
          {user && (
            <button className="link" onClick={() => run(async () => {
              await cloud.signOut();
              setRows([]);
              setUser(null);
              setRegister(false);
              return "Signed out. Local projects are still on this device.";
            })}>
              <LogOut size={15} /> Sign out
            </button>
          )}
          <button className="icon" title="Refresh" aria-label="Refresh" onClick={() => run(reload)}>
            <RefreshCw />
          </button>
        </div>
        {status}
        {user === null && (
          <form onSubmit={(e) => {
            e.preventDefault();
            const form = e.currentTarget;
            const data = new FormData(form);
            void run(async () => {
              await cloud.signIn(register, String(data.get("email")), String(data.get("password")));
              form.reset();
              await reload();
            });
          }}>
            <p>Save private projects and open previous versions from any browser on this server.</p>
            <label>Email
              <input name="email" type="email" autoComplete="username" required maxLength={254} />
            </label>
            <label>Password
              <input name="password" type="password" key={String(register)} required minLength={12}
                maxLength={256} autoComplete={register ? "new-password" : "current-password"}
                placeholder="At least 12 characters" />
            </label>
            <button className="primary" type="submit">{register ? "Create account" : "Sign in"}</button>
            <button type="button" className="link cloud-alt" onClick={() => setRegister(!register)}>
              {register ? "Already registered? Sign in" : "Create an account"}
            </button>
          </form>
        )}
        {user && (
          <>
            <p>Open a local copy to edit. Use Save version to keep the latest 25 versions on this server. Signing out leaves local copies on this device.</p>
            <div className="cloud-current">
              <strong>{doc.title}</strong>
              <small>{doc.items.length} parts · {doc.links.length} connections</small>
              <button className="primary" onClick={() => save()}><CloudUpload /> Save as new project</button>
            </div>
            <h4>Private projects · {rows.length}</h4>
            {!rows.length && <p>No projects saved on this account yet.</p>}
            {rows.map((p) => (
              <section className="cloud-card" key={p.id}>
                <strong>{p.title}</strong>
                <small>v{p.revision} · {date(p.updated)}</small>
                <div className="cloud-actions">
                  <button className="outline" onClick={() => load(p.id, p.revision)}>
                    <FolderOpen /> Open
                  </button>
                  <button className="outline" onClick={() => setConfirm({ id: p.id, remove: false })}>
                    Save version
                  </button>
                  <button className="icon" aria-label={"Version history of " + p.title} title="Version history"
                    onClick={() => run(async () => {
                      setConfirm(undefined);
                      setHistory(history?.id === p.id ? undefined :
                        { id: p.id, versions: (await cloud.versions(p.id)).versions });
                    })}>
                    <History />
                  </button>
                  <button className="icon danger" title="Delete project" aria-label={"Delete " + p.title}
                    onClick={() => setConfirm({ id: p.id, remove: true })}>
                    <Trash2 />
                  </button>
                </div>
                {confirm?.id === p.id && (
                  <div className="cloud-confirm">
                    <p>{confirm.remove
                      ? "Delete this private project and all its versions? Existing share links stay active."
                      : "Save “" + doc.title + "” as v" + (p.revision + 1) + " of “" + p.title + "”?"}</p>
                    <div className="cloud-actions">
                      <button className="outline" onClick={() => setConfirm(undefined)}>Cancel</button>
                      {confirm.remove ? (
                        <button className="outline danger" onClick={() => run(async () => {
                          await cloud.deleteProject(p.id);
                          await reload();
                          return "Project deleted.";
                        })}>Delete project</button>
                      ) : (
                        <button className="outline" onClick={() => save(p)}>Save v{p.revision + 1}</button>
                      )}
                    </div>
                  </div>
                )}
                {history?.id === p.id && history.versions.map((v) => (
                  <div key={v.revision} className="cloud-row cloud-version">
                    <small>v{v.revision} · {date(v.updated)}</small>
                    <button className="link" onClick={() => load(p.id, v.revision)}>Open v{v.revision}</button>
                  </div>
                ))}
              </section>
            ))}
          </>
        )}
      </fieldset>
    </div>
  );
}

export function SharePanel({ doc, shared }: { doc: Project; shared: () => void }) {
  const [user, setUser] = useState<cloud.User | null | undefined>();
  const [rows, setRows] = useState<cloud.Share[]>([]);
  const [selected, setSelected] = useState("");
  const [copied, setCopied] = useState("");
  const [deleting, setDeleting] = useState("");
  async function reload() {
    setUser((await cloud.session()).user);
    setRows((await cloud.shares()).shares);
    setDeleting("");
    setSelected("");
  }
  const { run, status, busy, mounted } = useRequests(reload);
  return (
    <div className="dialog-body scroll cloud-pane">
      <fieldset disabled={busy}>
        <div className="cloud-row">
          <h3>{doc.title}</h3>
          <button className="icon" aria-label="Refresh" title="Refresh" onClick={() => run(reload)}>
            <RefreshCw />
          </button>
        </div>
        <p>Anyone with the link can open and remix this snapshot, including code and firmware.
          Remove secrets from your files first. Later edits stay private.</p>
        {user !== undefined && (
          <>
            <div className="cloud-current">
              {user
                ? "Links stay active until you revoke them from this account."
                : "Guest links expire after 30 days. Keep this browser’s cookies and sign out to manage guest links."}
              <button className="primary" onClick={() => run(async () => {
                const row = await cloud.createShare(doc);
                if (mounted.current) shared();
                setRows([row, ...rows]);
                setSelected(row.token);
                return "Snapshot created.";
              })}><Link2 /> Create share link</button>
            </div>
            <h4>{user ? "Your links" : "Guest links on this browser"} · {rows.length}</h4>
          </>
        )}
        {status}
        {rows.map((row) => (
          <section className="cloud-card" key={row.token}>
            <div className="cloud-row">
              <strong>{row.title}</strong>
              <button className="icon danger" aria-label={"Revoke " + row.title} title="Revoke link"
                onClick={() => setDeleting(row.token)}><Unlink /></button>
            </div>
            <small>{date(row.created)}{row.expires && " · Expires " + new Date(row.expires).toLocaleDateString()}</small>
            <div className="cloud-actions">
              <button className="outline" onClick={() => run(async () => {
                setSelected(row.token);
                try {
                  await navigator.clipboard.writeText(cloud.shareUrl(row.token));
                  setCopied(row.token);
                  setTimeout(() => setCopied(""), 2500);
                } catch {
                  return "Select and copy the link below.";
                }
              })}>
                {copied === row.token ? <Check /> : <Clipboard />}
                {copied === row.token ? "Copied" : "Copy link"}
              </button>
              <button className="link" onClick={() => setSelected(selected === row.token ? "" : row.token)}>
                {selected === row.token ? "Hide link" : "Show link"}
              </button>
            </div>
            {selected === row.token && (
              <input readOnly aria-label="Share link" value={cloud.shareUrl(row.token)}
                onFocus={(e) => e.target.select()} onClick={(e) => e.currentTarget.select()} />
            )}
            {deleting === row.token && (
              <div className="cloud-confirm">
                <p>Stop sharing this snapshot? Copies already saved by others will remain.</p>
                <div className="cloud-actions">
                  <button className="outline" onClick={() => setDeleting("")}>Cancel</button>
                  <button className="outline danger" onClick={() => run(async () => {
                    await cloud.revokeShare(row.token);
                    setRows(rows.filter((s) => s.token !== row.token));
                    setDeleting("");
                    return "Link revoked.";
                  })}>Revoke link</button>
                </div>
              </div>
            )}
          </section>
        ))}
      </fieldset>
    </div>
  );
}
