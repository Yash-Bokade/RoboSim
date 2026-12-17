import { catalog, type Project } from "../lab";

declare module "../lab" {
  interface Item {
    closed?: boolean;
    resistance?: number; // Ω
    seriesResistance?: number; // Ω, LED module
    supply?: number; // V
    capacitance?: number; // µF
  }
}

/** The 400 tie points are grouped into two banks of 30 rows and four power rails. */
export function breadStrip(name: string): string | undefined {
  if (name === "+" || name === "-") return "north" + name;
  const rail = /^(north[+-]|south[+-]):([1-9]|1\d|2[0-5])$/.exec(name);
  if (rail) return rail[1];
  const hole = /^([a-j])([1-9]|[12]\d|30)$/i.exec(name);
  if (hole) return (hole[1].toLowerCase() <= "e" ? "a" : "f") + hole[2];
}

export const isBreadPin = (name: string) => breadStrip(name) !== undefined;

/** Assign stable net names independently of wire order and direction. */
export class Groups {
  private parent = new Map<string, string>();

  root(name: string): string {
    let head = name;
    while (this.parent.has(head)) head = this.parent.get(head)!;
    if (head !== name) this.parent.set(name, head);
    return head;
  }

  join(a: string, b: string) {
    const left = this.root(a),
      right = this.root(b);
    if (left !== right) this.parent.set(left < right ? right : left, left < right ? left : right);
  }
}

/** Map terminal IDs to conductors. PCB copper must never depend on a switch's current state. */
export function nets(doc: Project, includeSwitches = false, joinLinks = true): Map<string, string> {
  const groups = new Groups();
  const endpoints = new Set<string>();
  const items = new Map(doc.items.map((item) => [item.id, item]));
  const strips = new Map<string, string>();

  function register(endpoint: string) {
    const at = endpoint.indexOf(".");
    const id = endpoint.slice(0, at),
      pin = endpoint.slice(at + 1);
    if (items.get(id)?.kind === "bread") {
      const strip = breadStrip(pin);
      if (strip) {
        const key = id + "." + strip;
        const other = strips.get(key);
        if (other) groups.join(endpoint, other);
        else strips.set(key, endpoint);
      }
    }
    endpoints.add(endpoint);
  }

  for (const item of doc.items) {
    for (const pin of catalog[item.kind]?.pins ?? []) register(item.id + "." + pin);
    if (item.kind === "wire" || (includeSwitches && item.kind === "switch" && item.closed === true))
      groups.join(item.id + ".A", item.id + ".B");
  }
  for (const { from, to } of doc.links) {
    register(from);
    register(to);
    if (joinLinks) groups.join(from, to);
  }
  return new Map(Array.from(endpoints, (pin) => [pin, groups.root(pin)]));
}

/** Tie-point positions in the 30 columns of the 400 contact breadboard. */
export const breadRows = ["north+", "north-", ..."ABCDEFGHIJ", "south-", "south+"];
export function breadRowPins(row: string): string[] {
  const rail = row.length > 1;
  return Array.from({ length: rail ? 25 : 30 }, (_, i) => row + (rail ? ":" : "") + (i + 1));
}

/** Follow a direct short through leads and internal conductors. Do not blame unrelated
 * branches on the same rail. Search the most recently placed leads first. */
export function shortPath(doc: Project, start: string, end: string): number[] {
  const internal = nets(doc, true, false);
  const node = (key: string) => internal.get(key) ?? key;
  const edges = new Map<string, { to: string; index: number }[]>();
  function add(from: string, to: string, index: number) {
    const list = edges.get(from) ?? [];
    list.push({ to, index });
    edges.set(from, list);
  }
  for (let i = doc.links.length - 1; i >= 0; i--) {
    const from = node(doc.links[i].from),
      to = node(doc.links[i].to);
    add(from, to, i);
    add(to, from, i);
  }
  const a = node(start),
    b = node(end),
    queue = [a];
  const parents = new Map<string, { from: string; index: number }>();
  for (const from of queue) {
    if (from === b) break;
    for (const { to, index } of edges.get(from) ?? []) {
      if (to === a || parents.has(to)) continue;
      parents.set(to, { from, index });
      queue.push(to);
    }
  }
  const path: number[] = [];
  let entry = parents.get(b);
  while (entry) {
    path.push(entry.index);
    entry = parents.get(entry.from);
  }
  return path;
}
