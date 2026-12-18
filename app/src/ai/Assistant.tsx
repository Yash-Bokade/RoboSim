import { useEffect, useRef, useState } from "react";
import { KeyRound, MessageCircle, Send, Hammer, Trash2, Check } from "lucide-react";
import { Modal } from "../Dialogs";
import { files, type Project } from "../lab";
import { ask, providers, type Provider, type Settings, type Message } from "./provider";
import { instruction, proposal } from "./proposal";
import "./style.css";

type Preview = ReturnType<typeof proposal>;
export default function Assistant({
  doc,
  visible,
  close,
  apply,
}: {
  doc: Project;
  visible: boolean;
  close: () => void;
  apply: (p: Project) => void;
}) {
  const [settings, configure] = useState<Settings>({ provider: "OpenAI", ...providers.OpenAI, key: "" });
  const [build, mode] = useState(false),
    [wiring, sendParts] = useState(false),
    [code, sendCode] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]),
    [prompt, write] = useState(""),
    [error, warn] = useState("");
  const [busy, wait] = useState(false),
    [preview, review] = useState<Preview>();
  const request = useRef<AbortController | null>(null),
    bottom = useRef<HTMLDivElement>(null);
  const { key, model, provider, base } = settings;
  const custom = provider === "Custom" || provider === "Ollama";
  useEffect(() => () => request.current?.abort(), []);
  useEffect(() => {
    if (visible) bottom.current?.scrollIntoView({ block: "nearest" });
  }, [visible, messages, busy]);
  function clear() {
    request.current?.abort();
    setMessages([]);
    write("");
    warn("");
    review(undefined);
  }
  async function submit() {
    const q = prompt.trim();
    if (!q || busy) return;
    if (key && q.includes(key)) {
      warn("Remove your API key from the message.");
      return;
    }
    const thread: Message[] = [...messages, { role: "user", content: q }];
    const controller = new AbortController();
    request.current = controller;
    const timer = setTimeout(() => controller.abort("timeout"), 90000);
    wait(true);
    warn("");
    review(undefined);
    try {
      const text = await ask(
        settings,
        instruction(build, doc, wiring, code),
        thread.slice(-9),
        controller.signal,
      );
      if (controller.signal.aborted) return;
      const draft = build ? proposal(text, doc) : undefined;
      setMessages([...thread, { role: "assistant", content: draft?.explanation ?? text }]);
      write("");
      review(draft);
    } catch (err) {
      warn(
        controller.signal.aborted
          ? controller.signal.reason === "timeout"
            ? "Provider timed out."
            : "Request canceled."
          : err instanceof TypeError
            ? "Connection failed. Check the endpoint and provider browser access (CORS)."
            : err instanceof Error
              ? err.message
              : "Could not generate an answer.",
      );
    } finally {
      clearTimeout(timer);
      request.current = null;
      wait(false);
    }
  }
  if (!visible) return null;
  return (
    <Modal
      title="AI assistant"
      wide
      close={() => {
        request.current?.abort();
        close();
      }}
    >
      <div className="assistant scroll">
        <section className="dialog-body ai-config">
          <h3>
            <KeyRound size={16} /> Personal connection
          </h3>
          <fieldset disabled={busy}>
            <label>
              Provider
              <select
                value={provider}
                onChange={(e) => {
                  clear();
                  const provider = e.target.value as Provider;
                  configure({ provider, ...providers[provider], key: "" });
                }}
              >
                {Object.keys(providers).map((p) => (
                  <option key={p}>{p}</option>
                ))}
              </select>
            </label>
            {custom && (
              <label>
                API base URL
                <input
                  value={base}
                  placeholder="https://example.org/v1"
                  onChange={(e) => {
                    clear();
                    configure({ ...settings, base: e.target.value, key: "" });
                  }}
                />
              </label>
            )}
            <label>
              Model
              <input value={model} onChange={(e) => configure({ ...settings, model: e.target.value })} />
            </label>
            <label>
              API key {custom ? "(optional)" : ""}
              <input
                type="password"
                autoComplete="off"
                spellCheck={false}
                value={key}
                placeholder="Session only"
                onChange={(e) => configure({ ...settings, key: e.target.value.trim() })}
              />
            </label>
            <p>
              Requests go directly to {base || "your endpoint"}. Your provider may charge for usage. Keys
              and chat stay in memory until disconnect, project switch or reload.
            </p>
            <button
              className="outline"
              onClick={() => {
                clear();
                configure({ ...settings, key: "" });
                sendParts(false);
                sendCode(false);
              }}
            >
              Disconnect
            </button>
          </fieldset>
          <hr />
          <h3>Include with messages</h3>
          <label className="ai-check">
            <input type="checkbox" checked={wiring} onChange={(e) => sendParts(e.target.checked)} /> Part
            IDs, positions and wiring
          </label>
          <label className="ai-check">
            <input type="checkbox" checked={code} onChange={(e) => sendCode(e.target.checked)} /> Source
            · {files[doc.language]}
          </label>
          <p>
            Each request includes recent chat and the component catalog. Remove secrets from source
            first.
          </p>
          <p>Managed RoboSim AI is planned. No subscription is needed for a personal key.</p>
        </section>
        <section className="ai-chat">
          <div className="ai-tools">
            <button
              disabled={busy}
              aria-pressed={!build}
              onClick={() => {
                mode(false);
                review(undefined);
              }}
            >
              <MessageCircle size={16} />
              Ask
            </button>
            <button disabled={busy} aria-pressed={build} onClick={() => mode(true)}>
              <Hammer size={16} />
              Build
            </button>
            <button
              className="icon"
              title="Clear chat"
              aria-label="Clear chat"
              disabled={busy}
              onClick={clear}
            >
              <Trash2 />
            </button>
          </div>
          <div className="ai-thread scroll" aria-live="polite">
            {!messages.length && (
              <div className="ai-start">
                <h2>{build ? "What would you like to build?" : "What are you working on?"}</h2>
                <p>
                  {build
                    ? "Review proposed parts, connections and source before applying them as one undoable edit."
                    : "Ask about a circuit or a robotics concept. Enable project context to discuss your own design."}
                </p>
                {(build
                  ? [
                      "Make a wired motor and wheel with an Uno and a driver.",
                      "Build a blinking LED circuit with Python.",
                    ]
                  : ["Why does my motor stall under load?", "How do I limit the current through an LED?"]
                ).map((q) => (
                  <button key={q} className="outline" onClick={() => write(q)}>
                    {q}
                  </button>
                ))}
              </div>
            )}
            {messages.map((m, i) => (
              <article key={i} className={m.role}>
                <strong>{m.role === "user" ? "You" : "Assistant"}</strong>
                <div>{m.content}</div>
              </article>
            ))}
            {busy && <p>Waiting for {provider}…</p>}
            {error && (
              <div role="alert" className="danger">
                {error}
              </div>
            )}
            {preview && (
              <div className="ai-review">
                <h3>{preview.changes.length} proposed changes</h3>
                <ol>
                  {preview.changes.map((line, i) => (
                    <li key={i}>{line}</li>
                  ))}
                </ol>
                {preview.program && (
                  <>
                    <details>
                      <summary>Previous source</summary>
                      <pre>{preview.base.programs[preview.doc.language]}</pre>
                    </details>
                    <h4>Proposed {files[preview.doc.language]}</h4>
                    <pre>{preview.doc.programs[preview.doc.language]}</pre>
                  </>
                )}
                <p>
                  {preview.issues.join(" · ") || "Pin and static short checks passed."} Review the design
                  and code. Applying resets the simulation and leaves it stopped.
                </p>
                {preview.base !== doc && (
                  <div className="danger">The project changed. Request a fresh proposal.</div>
                )}
                <button className="outline" onClick={() => review(undefined)}>
                  Discard
                </button>
                <button
                  className="primary"
                  disabled={preview.base !== doc}
                  onClick={() => {
                    if (preview.base === doc) {
                      apply(preview.doc);
                      review(undefined);
                    }
                  }}
                >
                  <Check size={16} />
                  Apply changes
                </button>
              </div>
            )}
            <div ref={bottom} />
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void submit();
            }}
          >
            <textarea
              value={prompt}
              maxLength={8000}
              aria-label="Message"
              placeholder={build ? "Describe the assembly…" : "Ask about robotics…"}
              rows={3}
              onChange={(e) => write(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  void submit();
                }
              }}
            />
            {busy ? (
              <button type="button" className="outline" onClick={() => request.current?.abort()}>
                Cancel
              </button>
            ) : (
              <button disabled={!prompt.trim()} className="primary">
                <Send size={14} />
                {build ? "Preview" : "Send"}
              </button>
            )}
          </form>
        </section>
      </div>
    </Modal>
  );
}
