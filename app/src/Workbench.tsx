import { useState, useRef, type ReactNode } from "react";
import {
  FileCode2,
  Bug,
  StepForward,
  RotateCcw,
  Box,
  Navigation,
  ScanLine,
  Camera,
} from "lucide-react";
import { files, languages, partImage, programInfo, type Project, type Player } from "./lab";
import { Grip, Chart } from "./Console";
const syntax =
  /(\/\/[^\n]*|#[^\n]*|"[^"]*"|'[^']*'|\b(?:void|const|int|float|while|from|import|for|if|else|return|def|let|function|true|True)\b|\b\d+(?:\.\d+)?\b|\b\w+(?=\()|\b[A-Z_]{2,}\b)/g;
function highlight(line: string) {
  return line.split(syntax).map((s, i) => (
    <span
      key={i}
      style={{
        color:
          i % 2 === 0
            ? ""
            : /^(\/|#)/.test(s)
              ? "#7788ac"
              : /^["']/.test(s)
                ? "#9fdfbc"
                : /^\d/.test(s)
                  ? "#ffb47f"
                  : /^[A-Z_]+$/.test(s)
                    ? "#f69caa"
                    : line.includes(s + "(")
                      ? "#83bcff"
                      : "#c7a5ff",
      }}
    >
      {s}
    </span>
  ));
}
export function Code({
  doc,
  save,
  children,
  log,
  pause,
}: {
  doc: Project;
  save: (doc: Project) => void;
  children: ReactNode;
  log: (s: string) => void;
  pause: () => void;
}) {
  const [width, setWidth] = useState(415),
    [debug, setDebug] = useState(false),
    [row, setRow] = useState(0),
    [word, setWord] = useState("");
  const index = doc.language,
    code = doc.programs[index],
    lines = code.split("\n"),
    input = useRef<HTMLTextAreaElement>(null),
    pre = useRef<HTMLPreElement>(null);
  const choices = [
    [
      "digitalWrite",
      "digitalRead",
      "analogRead",
      "pinMode",
      "Serial.println",
      "delay",
      "HIGH",
      "LOW",
      "OUTPUT",
      "void",
      "setup",
      "loop",
    ],
    ["print", "sleep", "Pin", "machine", "import", "while"],
    ["console.log", "function", "setInterval", "board", "const", "toggle"],
  ][index === 3 ? 0 : index];
  const suggestion = word.length >= 2 && choices.find((s) => s.startsWith(word) && s !== word);
  function change(text: string) {
    const programs = [...doc.programs];
    programs[index] = text;
    save({ ...doc, programs });
  }
  function insert(text: string) {
    const el = input.current!;
    el.setRangeText(text, el.selectionStart, el.selectionEnd, "end");
    change(el.value);
    setWord("");
    el.focus();
  }
  function step() {
    const next = (row + 1) % lines.length;
    setRow(next);
    setDebug(true);
    pause();
    log(`Step ${next + 1} · ${lines[next] || "—"}`);
  }
  return (
    <div className="split-work">
      <div className="editor" style={{ width }}>
        <Grip
          vertical
          label="Resize code editor"
          change={(n) => setWidth((w) => Math.max(250, Math.min(w + n, innerWidth * 0.65)))}
        />
        <div className="work-title">
          <select
            aria-label="Programming language"
            value={index}
            onChange={(e) => {
              save({ ...doc, language: +e.target.value });
              setWord("");
              setRow(0);
            }}
          >
            {languages.map((l, i) => (
              <option key={l} value={i}>
                {l}
              </option>
            ))}
          </select>
          <div className="spacer" />
          <button
            className={"icon " + (debug ? "accent" : "")}
            title="Toggle debugger"
            onClick={() => {
              setDebug(!debug);
              setRow(0);
              pause();
            }}
          >
            <Bug />
          </button>
          <button className="icon" title="Step over" onClick={step}>
            <StepForward />
          </button>
          <button
            className="icon"
            title="Restart debugger"
            onClick={() => {
              setRow(0);
              setDebug(true);
              pause();
            }}
          >
            <RotateCcw />
          </button>
        </div>
        <div className="file-tabs">
          {files.map((f, i) => (
            <button
              key={f}
              className={i === index ? "active" : ""}
              onClick={() => {
                save({ ...doc, language: i });
                setWord("");
                setRow(0);
              }}
            >
              {i === index && <FileCode2 size={13} />}
              {f}
            </button>
          ))}
        </div>
        <div className="text-editor">
          <pre ref={pre}>
            {lines.map((l, i) => (
              <div key={i} className={debug && row === i ? "break" : ""}>
                <small>{i + 1}</small>
                {highlight(l + " ")}
              </div>
            ))}
          </pre>
          <textarea
            aria-label="Source code"
            ref={input}
            wrap="off"
            spellCheck={false}
            value={code}
            onChange={(e) => {
              change(e.target.value);
              setWord(e.target.value.slice(0, e.target.selectionStart).match(/[\w.]+$/)?.[0] || "");
            }}
            onClick={() => setWord("")}
            onScroll={(e) => {
              pre.current!.scrollTop = e.currentTarget.scrollTop;
              pre.current!.scrollLeft = e.currentTarget.scrollLeft;
            }}
            onKeyDown={(e) => {
              if (e.key === "Tab" && !e.shiftKey) {
                e.preventDefault();
                insert(suggestion ? suggestion.slice(word.length) : "  ");
              }
              if (e.key === "Escape") setWord("");
            }}
          />
          {suggestion && (
            <button className="autocomplete" onClick={() => insert(suggestion.slice(word.length))}>
              {suggestion} <kbd>Tab</kbd>
            </button>
          )}
        </div>
        <div className="editor-status">
          {programInfo(doc).error ||
            (debug
              ? `Debug · Line ${row + 1} of ${lines.length}`
              : `${lines.length} lines  ·  UTF-8`)}
          <span>Prototype runtime</span>
        </div>
      </div>
      <div className="live-pane">{children}</div>
    </div>
  );
}
