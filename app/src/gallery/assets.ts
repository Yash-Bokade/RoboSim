import * as T from "three";
import { assemblyGroups } from "./assemblyGroups";
import scout from "../../../examples/rover/assembly.glb?url";
import bench from "../../../examples/bench/assembly.glb?url";

// Vite resolves these to hashed URLs. No geometry is requested until a part
// enters the viewport or the user exports it.
const parts = import.meta.glob<string>("../../../assets/*/model.glb", {
  eager: true, query: "?url", import: "default",
});
const sources = new Map<string, Promise<T.Group>>();

async function decode(key: string) {
  const { GLTFLoader } = await import("three/examples/jsm/loaders/GLTFLoader.js");
  const loader = new GLTFLoader();
  if (key.startsWith("draft:")) {
    const { draftBytes } = await import("./drafts");
    const bytes = await draftBytes(key.slice(6));
    return (await loader.parseAsync(bytes, "")).scene;
  }
  return (await loader.loadAsync(key)).scene;
}

function source(key: string) {
  let job = sources.get(key);
  if (job) sources.delete(key);
  else {
    job = decode(key);
    job.catch(() => { if (sources.get(key) === job) sources.delete(key); });
  }
  sources.set(key, job);
  // Bound decoded meshes, especially when browsing thousands of IC packages.
  if (sources.size > 12) sources.delete(sources.keys().next().value!);
  return job;
}

/** A fresh local item, with an identity root ready for project transforms.
 * GLBs are Y-up in metres. Item origins are specified in millimetres.
 * Keep the vertex buffers shared and the poses and materials independent. */
export async function modelObject(modelId: string): Promise<T.Group> {
  const group = Object.hasOwn(assemblyGroups, modelId) ? assemblyGroups[modelId] : undefined;
  const key = group ? (modelId.startsWith("scout:") ? scout : bench)
    : modelId.startsWith("draft:") ? modelId : parts[`../../../assets/${modelId}/model.glb`];
  if (!key) throw new Error(`Unknown 3D model: ${modelId}`);
  const glb = await source(key);
  const root = new T.Group(), local = new T.Group();
  root.add(local);
  local.scale.setScalar(40);
  if (group) local.position.set(...group.origin).multiplyScalar(-0.04);
  for (const src of glb.children) {
    // Three sanitizes node.name, e.g. it removes periods in "U1.uno-r3".
    const name = src.userData.name ?? src.name;
    if (group && !group.names.includes(name)) continue;
    const node = src.clone();
    local.add(node);
    if (name === "tt-output" || name === "sg90-horn" || name.endsWith("-tt-output")) {
      // A pivot parent preserves the authored shaft quaternion on both
      // mirrored motors. The standalone parts instead have baked vertices.
      const pivot = new T.Group();
      pivot.name = name.endsWith("-tt-output") ? "modelAxleX" : "modelAxleY";
      if (name === "tt-output") pivot.position.set(0.0189, 0.0093, 0);
      else if (name === "sg90-horn") pivot.position.set(0.00525, 0.0133, 0);
      else pivot.position.copy(node.position);
      local.add(pivot);
      pivot.add(node);
      node.position.sub(pivot.position);
    }
  }
  if (!local.children.length || (group && group.names.length !== local.children.length))
    throw new Error(`Incomplete 3D model: ${modelId}`);
  root.traverse(node => {
    if (!(node instanceof T.Mesh)) return;
    node.material = Array.isArray(node.material)
      ? node.material.map(m => m.clone()) : node.material.clone();
  });
  return root;
}

// dispose() releases GPU resources, preserving cached CPU data. Three will
// upload shared buffers again on demand if another instance is still live.
export function disposeModel(root: T.Group) {
  root.traverse(node => {
    if (!(node instanceof T.Mesh)) return;
    node.geometry.dispose();
    for (const m of [node.material].flat()) {
      m.map?.dispose();
      m.dispose();
    }
  });
}

export async function downloadModel(id:string){
  const anchor=document.createElement("a");
  const draft=id.startsWith("draft:");
  if(draft){
    const {draftBytes}=await import("./drafts");
    anchor.href=URL.createObjectURL(new Blob([await draftBytes(id.slice(6))],{type:"model/gltf-binary"}));
  } else {
    const path=parts[`../../../assets/${id}/model.glb`];
    if(!path) throw Error("Missing model");
    anchor.href=path;
  }
  anchor.download=(draft?id.slice(6):id)+".glb";
  anchor.click();
  if(draft)setTimeout(()=>URL.revokeObjectURL(anchor.href),10000);
}
