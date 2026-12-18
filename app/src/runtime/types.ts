export type Firmware = { name: string; format: "hex" | "uf2"; data: string };

declare module "../lab" {
  interface Project {
    firmware?: Firmware;
  }
}

export type Inputs = Record<string, number>;
export type Tick = { ms: number; inputs: Inputs };
export type Frame = { outputs: Inputs; serial: string[] };
export type Program = { language: number; code: string; prefix: "D" | "GP" | "GPIO"; firmware?: Firmware };
export type Engine = { advance(tick: Tick): Frame; close?(): void };
export type Reply = { type: "ready" } | { type: "error"; message: string } | ({ type: "frame" } & Frame);
export type Handlers = {
  ready?: () => void;
  frame?: () => void;
  pin(pin: string, volts: number): void;
  release?(pin: string): void;
  serial(text: string): void;
  error(text: string): void;
};
