export class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const text = (value, max) => typeof value === 'string' && value.length <= max;
const xyz = value => Array.isArray(value) && value.length === 3 &&
  value.every(coord => Number.isFinite(coord) && Math.abs(coord) <= 1e8);
const point = value => value === undefined || !!value &&
  Number.isFinite(value.x) && Number.isFinite(value.y);
const name = id => text(id, 128) && /^[a-zA-Z0-9_-]+$/.test(id) &&
  !Object.hasOwn(Object.prototype, id) && id !== 'prototype';
const mesh = shape => shape && text(shape.color,7) && /^#[0-9a-f]{6}$/i.test(shape.color) &&
  Array.isArray(shape.vertices) && shape.vertices.length > 2 && shape.vertices.length <= 120000 &&
  shape.vertices.every(xyz) && Array.isArray(shape.faces) && shape.faces.length > 0 &&
  shape.faces.length <= 120000 && shape.faces.every(face =>
    Array.isArray(face) && face.length >= 3 && face.length <= 64 &&
    face.every(index => Number.isInteger(index) && index >= 0 && index < shape.vertices.length));

// Keep extension fields for CAD, robotics and exercises, but never accept local credentials.
function inspect(value, depth = 0) {
  if (depth > 32 || (typeof value === 'number' && !Number.isFinite(value)))
    throw new ApiError(422, 'Invalid project values.');
  if (!value || typeof value !== 'object') return;
  if (Array.isArray(value)) {
    for (const child of value) inspect(child, depth + 1);
    return;
  }
  for (const key of Object.keys(value)) {
    if (/^(?:__proto__|constructor|prototype|password|secret|api[_-]?key|(?:openai|gemini|anthropic)key|token|authorization|chatHistory|messages|credentials)$/i.test(key))
      throw new ApiError(422, 'Remove credentials, chat history and private settings before saving.');
    inspect(value[key], depth + 1);
  }
}

// Client-side validation still checks the catalog and all feature-specific fields on open.
export function validateProject(doc) {
  const invalid = () => { throw new ApiError(422, 'Invalid RoboSim project. Check its parts, links and code.'); };
  if (!text(doc?.title, 120) || !doc.title.trim() || !text(doc.folder, 120) ||
      !Array.isArray(doc.items) || doc.items.length > 500 ||
      !Array.isArray(doc.links) || doc.links.length > 4000 ||
      !Array.isArray(doc.programs) || doc.programs.length !== 4 ||
      !doc.programs.every(code => text(code, 1024 * 1024)) ||
      !Number.isInteger(doc.language) || doc.language < 0 || doc.language > 3) invalid();
  if (doc.exampleId !== undefined && !name(doc.exampleId)) invalid();
  const ids = new Set();
  for (const item of doc.items) {
    if (!name(item?.id) || !name(item.kind) || ids.has(item.id) || !text(item.name, 256) ||
        !xyz(item.pos) || !xyz(item.rot) || !Number.isFinite(item.scale) || item.scale <= 0 ||
        item.scale > 10000 || !point(item.schematic) ||
        (item.kind === 'custom' ? !mesh(item.mesh) : item.mesh !== undefined)) invalid();
    if ((item.modelId !== undefined && (!text(item.modelId, 256) || !item.modelId || item.mesh || item.sku !== undefined)) ||
        (item.kind === 'hardware' && item.modelId === undefined)) invalid();
    ids.add(item.id);
  }
  const endpoint = s => text(s, 256) && s.indexOf('.') > 0 && !s.endsWith('.') && ids.has(s.split('.')[0]);
  if (!doc.links.every(l => endpoint(l?.from) && endpoint(l.to) && point(l.bend) &&
      text(l.color, 7) && /^#[0-9a-f]{6}$/i.test(l.color))) invalid();
  inspect(doc);
  const json = JSON.stringify(doc);
  if (new TextEncoder().encode(json).byteLength > 8 * 1024 * 1024)
    throw new ApiError(413, 'Project exceeds 8 MiB. Simplify imported geometry or split the assembly.');
  return json;
}
