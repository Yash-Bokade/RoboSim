import { AREA, delivery, distance, neighbor, pickup, starts } from "./floor";

export type Snapshot = {
  q: number[];
  rewards: number[];
  episodes: number;
  wins: number;
  seed: number;
};

export function validSnapshot(value: Snapshot) {
  const series = (v: number[]) =>
    Array.isArray(v) && v.every((n) => Number.isFinite(n) && Math.abs(n) <= 1000);
  return (
    !!value &&
    series(value.q) &&
    value.q.length === 2 * AREA * 4 &&
    Number.isSafeInteger(value.episodes) &&
    value.episodes >= 0 &&
    value.episodes <= 1e9 &&
    Number.isSafeInteger(value.wins) &&
    value.wins >= 0 &&
    value.wins <= value.episodes &&
    series(value.rewards) &&
    value.rewards.length === Math.min(120, value.episodes) &&
    Number.isInteger(value.seed) &&
    value.seed >= 0 &&
    value.seed <= 0xffffffff
  );
}

/** Q(state, action). The upper half of states represents a rover carrying a parcel. */
export class Trainer {
  readonly q = new Float64Array(2 * AREA * 4);
  readonly rewards: number[] = [];
  episodes = 0;
  wins = 0;
  private seed = 7341;
  private moves = new Int16Array(AREA * 4);
  constructor(blocked: Set<number>, snapshot?: Snapshot) {
    if (snapshot && validSnapshot(snapshot)) {
      this.q.set(snapshot.q);
      this.rewards.push(...snapshot.rewards);
      this.episodes = snapshot.episodes;
      this.wins = snapshot.wins;
      this.seed = snapshot.seed;
    }
    for (let cell = 0; cell < AREA; cell++)
      for (let a = 0; a < 4; a++) this.moves[cell * 4 + a] = neighbor(cell, a, blocked);
  }
  snapshot(): Snapshot {
    const { episodes, wins, seed } = this;
    return { episodes, wins, seed, q: [...this.q], rewards: [...this.rewards] };
  }

  private random() {
    this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0;
    return this.seed / 4294967296;
  }
  private best(state: number) {
    let action = 0;
    for (let a = 1; a < 4; a++) if (this.q[state * 4 + a] > this.q[state * 4 + action]) action = a;
    return action;
  }

  train(count: number, rate: number) {
    for (let ep = 0; ep < count; ep++) {
      let cell = starts[0],
        carrying = false,
        total = 0;
      const epsilon = Math.max(0.06, 0.85 * Math.exp(-this.episodes / 180));
      for (let tick = 0; tick < 180; tick++) {
        const state = cell + (carrying ? AREA : 0);
        const action = this.random() < epsilon ? Math.floor(this.random() * 4) : this.best(state);
        const destination = this.moves[cell * 4 + action];
        const next = destination < 0 ? cell : destination;
        const target = carrying ? delivery : pickup;
        const done = carrying && next === delivery;
        let reward =
          destination < 0 ? -1 : -0.05 + 0.15 * (distance(cell, target) - distance(next, target));
        if (!carrying && next === pickup) {
          carrying = true;
          reward += 8;
        }
        if (done) reward += 18;
        const future = next + (carrying ? AREA : 0);
        const td = reward + (done ? 0 : 0.97 * this.q[future * 4 + this.best(future)]);
        const index = state * 4 + action;
        this.q[index] += rate * (td - this.q[index]);
        total += reward;
        cell = next;
        if (done) {
          this.wins++;
          break;
        }
      }
      this.episodes++;
      this.rewards.push(total);
      if (this.rewards.length > 120) this.rewards.shift();
    }
  }

  /** Evaluate greedily, with neither exploration nor a pathfinder fallback. */
  evaluate(): number[] | null {
    const route = [starts[0]],
      seen = new Set<number>();
    let carrying = false;
    for (let tick = 0; tick < 180; tick++) {
      const cell = route[route.length - 1],
        state = cell + (carrying ? AREA : 0);
      if (seen.has(state)) return null;
      seen.add(state);
      const next = this.moves[cell * 4 + this.best(state)];
      if (next < 0) return null;
      route.push(next);
      if (next === pickup) carrying = true;
      if (carrying && next === delivery) return route;
    }
    return null;
  }
}
