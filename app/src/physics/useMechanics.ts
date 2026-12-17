import { useLayoutEffect, useMemo, useRef } from "react";
import type { Project } from "../lab";
import type { SignalFrame } from "../live";
import { prepare, simulate, type Mechanics } from "./motion";

export function useMechanics(doc: Project, seconds: number, active: boolean, frame: SignalFrame): Mechanics {
  const previous = useRef<Mechanics | undefined>(undefined);
  const rigs = useMemo(() => prepare(doc), [doc.items, doc.gravity]);
  const next = useMemo(() => simulate(rigs, previous.current, seconds, active, frame),
    [rigs, seconds, active, frame]);
  // Keep speculative React renders from advancing the clock twice.
  useLayoutEffect(() => { previous.current = next; }, [next]);
  return next;
}
