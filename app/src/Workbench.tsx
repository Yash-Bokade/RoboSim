import { useState, useRef, useMemo, type ReactNode } from "react";
import { FileCode2, StepForward, RotateCcw, Upload, Cpu, CircleHelp } from "lucide-react";
import { files, languages, type Project } from "./lab";
import { Grip } from "./Console";
import { controller } from "./runtime";
import { image } from "./runtime/firmware";
import "./runtime/editor.css";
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
  step,
  reset,
}: {
  doc: Project;
  save: (doc: Project) => void;
  children: ReactNode;
  log: (s: string) => void;
  pause: () => void;
  step?: () => void;
  reset?: () => void;
}) {
  const [width, setWidth] = useState(415),
    [help, setHelp] = useState(false),
    [issue, setIssue] = useState(""),
    [word, setWord] = useState("");
  const upload=useRef<HTMLInputElement>(null);
  const board=controller(doc);
  const firmware=doc.firmware;
  const index = doc.language,
    code = doc.programs[index],
    input = useRef<HTMLTextAreaElement>(null),
    pre = useRef<HTMLPreElement>(null);
  const sourceView = useMemo(() => code.split("\n").map((line, i) => (
    <div key={i}>
      <small>{i + 1}</small>
      {highlight(line + " ")}
    </div>
  )), [code]);
  const choices = [
    [
      "digitalWrite",
      "digitalRead",
      "rangeMeters",
      "pulseIn",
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
    ["print", "sleep", "Pin", "machine", "import", "while", "ADC", "PWM", "sleep_ms"],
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
  const current=useRef(doc);
  current.current=doc;
  async function load(file: File) {
    setIssue("");
    pause();
    try {
      const firmware=await image(file);
      if(current.current!==doc) throw Error("The project changed during upload. Choose the file again.");
      reset?.();
      save({...doc,firmware});
      log(firmware.name+" loaded. Press Run to execute.");
    } catch(e) {
      setIssue((e as Error).message);
    }
  }
  const name = firmware
    ? firmware.format==="hex" ? "AVR · 16 MHz" : "RP2040 · M0+"
    : ["Arduino subset","CPython · WASM","QuickJS · WASM","C++ subset"][index];
  const guide = firmware
    ? "Only the uploaded firmware runs until you return to source. GPIO and UART0 feed the circuit and Serial Monitor. Execution can be slower than hardware."
    : [
        "Use setup() and loop() with pinMode, digitalWrite, analogWrite, analogRead, Serial.println, rangeMeters() and delay(ms). Servo.h supports attach(pin) and write(degrees) on the Uno. Upload compiled HEX or UF2 for other libraries.",
        "Use machine.Pin, PWM, ADC, print and time.sleep(seconds). Direct sleep calls yield to the simulator. Use time.ticks_ms() for simulated time. Import board to call board.range_m().",
        "Use board.pin(13).toggle(), analogRead('A0'), analogWrite, board.rangeMeters(), setInterval and console.log. Timers advance with simulation time.",
        "Use int main() with Arduino I/O and delay(ms). For full C/C++, compile externally and upload Uno HEX or Pico UF2.",
      ][index];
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
            disabled={!!firmware}
            value={index}
            onChange={(e) => {
              save({ ...doc, language: +e.target.value });
              setWord("");
              setIssue("");
            }}
          >
            {languages.map((l, i) => (
              <option key={l} value={i}>
                {l}
              </option>
            ))}
          </select>
          <div className="spacer" />
          <input ref={upload} type="file" hidden accept=".hex,.uf2" aria-label="Firmware image"
            onChange={e=>{
              const file=e.target.files?.[0];
              e.target.value="";
              if(file) void load(file);
            }} />
          <button className="icon" title="Upload firmware · Uno HEX or Pico UF2" onClick={()=>upload.current?.click()}>
            <Upload />
          </button>
          <button className={"icon "+(help?"accent":"")} title="Programming guide"
            aria-expanded={help} onClick={()=>setHelp(!help)}>
            <CircleHelp />
          </button>
          <button className="icon" title="Step simulation" onClick={step} disabled={!step}>
            <StepForward />
          </button>
          <button className="icon" title="Reset simulation" onClick={reset} disabled={!reset}>
            <RotateCcw />
          </button>
        </div>
        {help && <div className="runtime-guide">{guide}</div>}
        {issue && <div role="alert" className="runtime-guide">{issue}</div>}
        {firmware ? <div className="runtime-image">
          <Cpu size={32} />
          <h3>{firmware.name}</h3>
          <p>{firmware.format==="hex"?"ATmega328P · Intel HEX":"RP2040 · Pico SDK UF2"}</p>
          <p>{board ? "Press Run to execute firmware on "+board.name+"." :
            "Add a matching "+(firmware.format==="hex"?"Uno":"Pico")+" to run this firmware."}</p>
          <button className="outline" onClick={()=>{
            reset?.();
            setIssue("");
            save({...doc,firmware:undefined});
          }}>Remove firmware and return to source</button>
        </div> : <>
        <div className="file-tabs">
          {files.map((f, i) => (
            <button
              key={f}
              className={i === index ? "active" : ""}
              onClick={() => {
                save({ ...doc, language: i });
                setWord("");
                setIssue("");
              }}
            >
              {i === index && <FileCode2 size={13} />}
              {f}
            </button>
          ))}
        </div>
        <div className="text-editor">
          <pre ref={pre}>
            {sourceView}
          </pre>
          <textarea
            aria-label="Source code"
            maxLength={262144}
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
        </>}
        <div className="editor-status">
          <span>{board?.name ?? "No controller"}</span>
          <span>{name}</span>
        </div>
      </div>
      <div className="live-pane">{children}</div>
    </div>
  );
}
