import { getHardware, hardwareKind } from "./gallery/hardware";
import { assemblyKinds } from "./gallery/assemblies";
import { validDraft } from "./gallery/drafts";
import { validateProject as envelope } from "../server/validate.mjs";
import { catalog, component, type Project } from "./lab";
import { isBreadPin } from "./circuits";
import { isMesh } from "./mesh";
import { assertDesign } from "./design/validate";
import { assertWarehouse } from "./learning/warehouse";
import { isMotor, normalizeMechanics } from "./physics/shaft";

export const maxProjectBytes = 8 * 1024 * 1024;
/** A file, local cache and a remote snapshot all cross the same boundary. */
export function validateProject(value: unknown): Project {
  envelope(value);
  const doc = value as Project;
  const ids = new Map(doc.items.map((i) => [i.id, i.kind]));
  for (const i of doc.items) {
    if (
      !Object.hasOwn(catalog, i.kind) ||
      (i.sku !== undefined && (typeof i.sku !== "string" || component(i.sku)?.kind !== i.kind))
    )
      throw Error("Unknown component or part number.");
    if (i.modelId !== undefined) {
      const key = i.modelId;
      const expected = getHardware(key) ? hardwareKind(key)
        : Object.hasOwn(assemblyKinds,key) ? assemblyKinds[key]
        : key.startsWith("draft:") && validDraft(key.slice(6)) ? "hardware" : undefined;
      if (expected !== i.kind) throw Error("Unknown or mismatched 3D model.");
    }
    if (i.mesh && !isMesh(i.mesh)) throw Error("Invalid mesh data.");
    if (i.motor !== undefined && (!i.motor || typeof i.motor !== "object" || !isMotor(i)))
      throw Error("Invalid motor settings.");
    if (
      [i.resistance, i.seriesResistance, i.capacitance, i.supply].some(
        (n) => n !== undefined && (!Number.isFinite(n) || n < 0),
      ) ||
      (i.closed !== undefined && typeof i.closed !== "boolean")
    )
      throw Error("Invalid component value.");
  }
  function validEndpoint(endpoint: string) {
    const [id, pin, ...extra] = endpoint.split(".");
    const kind = ids.get(id)!;
    return !extra.length && (catalog[kind].pins.includes(pin) || (kind === "bread" && isBreadPin(pin)));
  }
  if (doc.links.some((l) => l.from === l.to || !validEndpoint(l.from) || !validEndpoint(l.to)))
    throw Error("Connection refers to an unknown pin.");
  if (doc.firmware !== undefined) {
    const f = doc.firmware;
    if (
      !f ||
      !["uf2", "hex"].includes(f.format) ||
      typeof f.name !== "string" ||
      typeof f.data !== "string" ||
      f.data.length % 4 ||
      !/^[a-z0-9+/]+=*$/i.test(f.data)
    )
      throw Error("Invalid firmware attachment.");
  }
  if (doc.gravity !== undefined && !Number.isFinite(doc.gravity)) throw Error("Invalid gravity.");
  assertDesign(doc);
  assertWarehouse(doc);
  return normalizeMechanics(doc);
}
