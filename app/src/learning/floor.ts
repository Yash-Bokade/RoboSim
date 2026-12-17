import type { Snapshot } from "./training";

/** Unit squares in the navigation map, with +Y down as in the SVG plan. */
export const COLS = 20,
  ROWS = 12,
  AREA = COLS * ROWS,
  METRES = 0.25;
export const id = (x: number, y: number) => y * COLS + x;
export const col = (cell: number) => cell % COLS;
export const row = (cell: number) => Math.floor(cell / COLS);
export const pickup = id(9, 1),
  delivery = id(17, 10);
export const starts = [id(2, 10), id(1, 7), id(4, 10), id(1, 3), id(6, 10), id(4, 1)];
export const protectedCells = new Set([pickup, delivery, ...starts]);
export const racks = [4, 12].flatMap((x) => [3, 7].map((y) => ({ x, y, w: 4, h: 2 })));
export const shelves = new Set(
  racks.flatMap(({ x, y, w, h }) =>
    Array.from({ length: w * h }, (_, i) => id(x + (i % w), y + Math.floor(i / w))),
  ),
);

export type Settings = {
  environment: "Warehouse" | "Open floor";
  obstacles: number[];
  robots: number;
  rate: number;
  speed: number;
  drive?: "motors" | "planner";
  snapshot?: Snapshot;
};

export function settings(data?: Partial<Settings>): Settings {
  return {
    environment: data?.environment === "Open floor" ? "Open floor" : "Warehouse",
    obstacles: Array.isArray(data?.obstacles)
      ? [
          ...new Set(
            data.obstacles.filter(
              (c) => Number.isInteger(c) && c >= 0 && c < AREA && !protectedCells.has(c),
            ),
          ),
        ]
      : [],
    robots: Number.isInteger(data?.robots) ? Math.min(6, Math.max(1, data!.robots!)) : 3,
    rate: Number.isFinite(data?.rate) ? Math.max(0.05, Math.min(1, data!.rate!)) : 0.35,
    drive: data?.drive === "motors" ? "motors" : "planner",
    snapshot: data?.snapshot,
    speed: [1, 2, 4, 8].includes(data?.speed ?? 0) ? data!.speed! : 1,
  };
}

export function barriers(config: Settings) {
  return new Set(
    config.environment === "Warehouse" ? [...shelves, ...config.obstacles] : config.obstacles,
  );
}

const actions = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
];
/** -1 denotes an attempted move across a wall or occupied cell. */
export function neighbor(cell: number, action: number, blocked: Set<number>) {
  const x = col(cell) + actions[action][0],
    y = row(cell) + actions[action][1];
  return x < 0 || x >= COLS || y < 0 || y >= ROWS || blocked.has(id(x, y)) ? -1 : id(x, y);
}
export const distance = (a: number, b: number) => Math.abs(col(a) - col(b)) + Math.abs(row(a) - row(b));

/** Four-neighbour A* with unit costs and an admissible Manhattan heuristic. */
export function pathfind(start: number, goal: number, blocked: Set<number>): number[] {
  if (blocked.has(goal) || blocked.has(start)) return [];
  const open = new Set([start]);
  const prev = new Int16Array(AREA).fill(-1),
    cost = new Int16Array(AREA).fill(32767);
  cost[start] = 0;
  while (open.size) {
    let current = -1,
      best = Infinity;
    for (const n of open) {
      const score = cost[n] + distance(n, goal);
      if (score < best || (score === best && cost[n] > cost[current])) {
        current = n;
        best = score;
      }
    }
    if (current === goal) {
      const path = [];
      for (let c = goal; c !== -1; c = prev[c]) path.push(c);
      return path.reverse();
    }
    open.delete(current);
    for (let action = 0; action < 4; action++) {
      const next = neighbor(current, action, blocked);
      if (next !== -1 && cost[current] + 1 < cost[next]) {
        prev[next] = current;
        cost[next] = cost[current] + 1;
        open.add(next);
      }
    }
  }
  return [];
}
