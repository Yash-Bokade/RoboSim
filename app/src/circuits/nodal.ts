import { Groups } from "./nets";

/** Thevenin branch, positive current from a to b. V(a) - V(b) = E + I·R. */
export interface Branch {
  a: string;
  b: string;
  emf: number;
  ohms: number;
}

/**
 * Kirchhoff current balance, one local zero per electrically connected island.
 * Sparse symmetric elimination stores only the upper triangle. All branch
 * resistances are positive so the grounded conductance matrix is SPD.
 */
export function potentials(branches: Branch[], grounds: string[]) {
  const islands = new Groups();
  for (const { a, b } of branches) islands.join(a, b);
  const references = new Map<string, string>();
  for (const node of grounds) {
    const island = islands.root(node);
    if (!references.has(island)) references.set(island, node);
  }
  const powered = new Set(references.keys());
  const ids = new Map<string, number>();
  function index(node: string) {
    const island = islands.root(node);
    if (!references.has(island)) references.set(island, node);
    if (references.get(island) === node) return -1;
    if (!ids.has(node)) ids.set(node, ids.size);
    return ids.get(node)!;
  }
  const rows: Map<number, number>[] = [];
  const rhs: number[] = [];
  function add(i: number, j: number, value: number) {
    const row = (rows[i] ??= new Map());
    row.set(j, (row.get(j) ?? 0) + value);
  }
  for (const { a, b, emf, ohms } of branches) {
    if (a === b) continue;
    const i = index(a),
      j = index(b),
      g = 1 / ohms;
    if (i >= 0) {
      add(i, i, g);
      rhs[i] = (rhs[i] ?? 0) + g * emf;
    }
    if (j >= 0) {
      add(j, j, g);
      rhs[j] = (rhs[j] ?? 0) - g * emf;
    }
    if (i >= 0 && j >= 0) add(Math.min(i, j), Math.max(i, j), -g);
  }

  for (const [i, row] of rows.entries()) {
    const diag = row.get(i)!;
    if (!(diag > 0)) throw new Error("Singular circuit");
    row.delete(i);
    for (const [j, g] of row) {
      const factor = g / diag;
      rhs[j] -= factor * rhs[i];
      for (const [k, w] of row) if (k >= j) add(j, k, -factor * w);
    }
    rhs[i] /= diag;
    for (const [j, g] of row) row.set(j, g / diag);
  }
  for (let i = rows.length - 1; i >= 0; i--) {
    for (const [j, g] of rows[i]) rhs[i] -= g * rhs[j];
    if (!Number.isFinite(rhs[i])) throw new Error("Invalid numeric result");
  }
  return {
    voltage(node: string) {
      return ids.has(node) ? rhs[ids.get(node)!] : 0;
    },
    reference(node: string) {
      return references.get(islands.root(node)) ?? node;
    },
    floating(node: string) {
      return !powered.has(islands.root(node));
    },
    connected(a: string, b: string) {
      return islands.root(a) === islands.root(b);
    },
  };
}
