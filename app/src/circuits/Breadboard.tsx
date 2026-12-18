import { useState } from "react";
import { X } from "lucide-react";
import type { Item, Link } from "../lab";
import type { SignalFrame } from "../live";
import { breadRowPins, breadRows, breadStrip } from "./nets";
import { voltageLabel } from "./MeterControls";

export function Breadboard({
  boards,
  links,
  frame,
  first,
  pick,
  close,
}: {
  boards: Item[];
  links: Link[];
  frame: SignalFrame;
  first: string;
  pick: (pin: string) => void;
  close: () => void;
}) {
  const [chosen, setChosen] = useState(first);
  const [hover, setHover] = useState("");
  const id = boards.find((b) => b.id === chosen)?.id ?? boards[0].id;
  const colors = new Map<string, string>(),
    wired = new Map<string, string>();
  for (const link of links)
    for (const pin of [link.from, link.to]) {
      if (!pin.startsWith(id + ".")) continue;
      const name = pin.split(".")[1];
      colors.set(name.toUpperCase(), link.color);
      wired.set(breadStrip(name)!, pin);
    }
  function describe(name: string) {
    const connected = wired.get(breadStrip(name)!);
    return name + " · " + (connected ? voltageLabel(frame, connected) : "Floating");
  }
  return (
    <div className="bread-picker scroll" role="region" aria-label="Breadboard contacts">
      <header>
        <select
          aria-label="Choose breadboard"
          value={id}
          onChange={(e) => setChosen(e.target.value)}
        >
          {boards.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </select>
        <span>{hover ? describe(hover) : "400 contacts"}</span>
        <button className="icon" title="Close contacts" onClick={close}>
          <X size={15} />
        </button>
      </header>
      <div className="bread-grid">
        <div>
          <b />
          {breadRowPins("A").map((name) => (
            <i key={name}>{name.slice(1)}</i>
          ))}
        </div>
        {breadRows.map((row) => (
          <div
            key={row}
            className={row.length > 1 ? (row.endsWith("+") ? "positive" : "negative") : ""}
          >
            <b>{row.length > 1 ? row[0].toUpperCase() + row.slice(-1) : row}</b>
            {breadRowPins(row).map((name, i) => (
              <button
                key={name}
                style={{
                  gridColumn: row.length === 1 ? i + 2 : i + 2 + Math.floor(i / 5),
                  backgroundColor: colors.get(name.toUpperCase()),
                }}
                className={breadStrip(hover) === breadStrip(name) ? "strip-highlight" : ""}
                aria-label={"Contact " + name}
                title={describe(name)}
                onFocus={() => setHover(name)}
                onPointerEnter={() => setHover(name)}
                onClick={() => pick(id + "." + name)}
              />
            ))}
          </div>
        ))}
      </div>
      <p>
        Choose a contact. Each column connects A–E and F–J separately. The four long rails carry
        power.
      </p>
    </div>
  );
}
