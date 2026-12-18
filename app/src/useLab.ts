import { useEffect, useRef, useState } from "react";
import { time, type Project, type Player } from "./lab";
import { boardInputs } from "./boardInputs";
import { solve } from "./circuits";
import { useMechanics } from "./physics/useMechanics";
import type { Log } from "./Console";
import type { LogFn } from "./live";
import { controller, createRuntime } from "./runtime";

export function useLab(
  doc: Project,
  log: LogFn,
  notify: (s: string) => void,
  onRun: () => void,
  codeView: boolean,
) {
  const [player, play] = useState<Player>("ready"),
    [seconds, clock] = useState(0);
  const [frame, publish] = useState(() => solve(doc)),
    [serial, setSerial] = useState<Log[]>([]);
  const [fault, setFault] = useState("");
  const mechanics = useMechanics(doc, seconds, player !== "ready", frame);
  const machine = useRef<ReturnType<typeof createRuntime> | null>(null);
  const board = controller(doc);
  const session = useRef({
    t: 0,
    pins: {} as Record<string, number>,
    ready: false,
    step: false,
    range: 0,
  });
  const next = useRef({ doc, frame, mechanics, board, player });
  next.current = { doc, frame, mechanics, board, player };
  function stop() {
    machine.current?.stop();
    machine.current = null;
    session.current = { t: 0, pins: {}, ready: false, step: false, range: session.current.range };
    play("ready");
    clock(0);
    publish(solve(next.current.doc));
  }
  function reset() {
    stop();
    setSerial([]);
    setFault("");
    log("Simulation reset");
  }
  function fail(text: string) {
    stop();
    setFault(text);
    notify(text);
    log(text, "error");
  }
  function advance(dt: number) {
    const s = session.current;
    if (!s.ready) return;
    const { doc, board, frame, mechanics } = next.current;
    s.t += dt;
    for (const i of doc.items)
      if (i.kind === "sonar")
        s.pins[i.id + ".ECHO"] =
          s.range > 0 && s.range <= 4 && frame.voltage[i.id + ".TRIG"] > 2 ? 5 : 0;
    const current = solve(doc, s.pins, frame, dt, mechanics.backEmf);
    const short = current.issues.find((i) => i.startsWith("Short"));
    if (short) {
      fail(short);
      return;
    }
    if (machine.current) {
      const inputs = board ? boardInputs(doc, board, current, s.range) : { RANGE_M: s.range };
      machine.current.tick(s.t, inputs);
    }
    next.current.frame = current;
    publish(current);
    clock(s.t);
  }
  function start(single: boolean) {
    if (player === "running" && !single) return;
    setFault("");
    if (player === "ready") {
      const short = solve(doc).issues.find((i) => i.startsWith("Short"));
      if (short) {
        fail(short);
        return;
      }
      const s = session.current;
      s.step = single;
      if (board || doc.firmware || codeView) {
        if (!board && !doc.firmware)
          log("No board connected. Running code with serial output only.", "warn");
        if (!doc.firmware && !doc.programs[doc.language].trim()) {
          fail("Program is empty");
          return;
        }
        try {
          let reported = false;
          machine.current = createRuntime(doc, {
            pin: (key, volts) => {
              if (board && Number.isFinite(volts)) s.pins[board.id + "." + key] = volts;
            },
            release: (key) => {
              if (board) delete s.pins[board.id + "." + key];
            },
            frame: () => {
              if (session.current === s && !reported) {
                onRun();
                reported = true;
              }
              if (session.current !== s || (!s.step && next.current.player !== "paused")) return;
              const r = next.current;
              const f = solve(r.doc, s.pins, r.frame, 1e-8, r.mechanics.backEmf);
              const fault = f.issues.find((i) => i.startsWith("Short"));
              if (fault) {
                fail(fault);
                return;
              }
              r.frame = f;
              publish(f);
            },
            serial: (msg) => {
              if (session.current === s)
                setSerial((prev) => [...prev.slice(-299), [time(s.t), msg, "info"]]);
            },
            error: (msg) => {
              if (session.current === s) fail(msg);
            },
            ready: () => {
              if (session.current !== s) return;
              s.ready = true;
              log("Controller ready", "ok");
              if (s.step) advance(0.01);
            },
          });
          if (session.current !== s) return;
        } catch (err) {
          fail(String(err));
          return;
        }
      } else {
        s.ready = true;
        onRun();
      }
    }
    const s = session.current;
    s.step = single;
    play(single ? "paused" : "running");
    if (single) advance(0.01);
    else log(player === "paused" ? "Simulation resumed" : "Simulation started", "ok");
  }
  // Code changes invalidate the worker. Moving parts or operating a switch does not.
  useEffect(() => {
    if (session.current.t || machine.current) stop();
    setFault("");
  }, [doc.language, doc.programs[doc.language], doc.firmware, board?.id]);
  useEffect(() => {
    if (player === "ready") publish(solve(doc));
    else if (player === "paused")
      publish(solve(doc, session.current.pins, frame, 1e-8, mechanics.backEmf));
  }, [doc]);
  useEffect(() => {
    if (player !== "running") return;
    let last = performance.now(),
      id = 0;
    const loop = (now: number) => {
      if (now - last >= 15) {
        advance(Math.min(0.08, (now - last) / 1000));
        last = now;
      }
      id = requestAnimationFrame(loop);
    };
    id = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(id);
  }, [player]);
  useEffect(() => () => machine.current?.stop(), []);
  function pause() {
    if (player === "running") {
      play("paused");
      log("Paused at " + time(seconds));
    }
  }
  return {
    player,
    seconds,
    frame,
    mechanics,
    serial,
    clearSerial: () => setSerial([]),
    fault,
    run: () => start(false),
    step: () => start(true),
    pause,
    reset,
    onRange: (metres: number) => {
      session.current.range = metres;
    },
  };
}
