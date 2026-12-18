import * as T from "three";
import { isMesh, type MeshData } from "./mesh";
import type { V3 } from "./models";

const LIMIT = 120000;
const maxBytes = 16 * 1024 * 1024;
/** Flatten nested transforms and weld shared coordinates for mass and volume integration. */
function extract(root: T.Object3D, units: number): MeshData {
  const vertices: V3[] = [],
    faces: number[][] = [],
    index = new Map<string, number>();
  root.updateMatrixWorld(true);
  const p = new T.Vector3();
  const faceColors: string[] = [];
  root.traverse((o) => {
    if (!(o instanceof T.Mesh)) return;
    const attr = o.geometry.getAttribute("position"),
      indices = o.geometry.index;
    if (!attr || attr.itemSize !== 3) throw Error("Expected XYZ positions");
    const count = indices?.count ?? attr.count;
    if (count % 3 !== 0 || count / 3 + faces.length > LIMIT)
      throw Error("Mesh exceeds the 120,000 triangle limit.");
    const color =
      o.material.color && o.material.color.getHex() !== 0xffffff
        ? "#" + o.material.color.getHexString()
        : "#91a9fc";
    const mirrored = o.matrixWorld.determinant() < 0;
    for (let i = 0; i < count; i += 3) {
      const f: number[] = [];
      for (let j = 0; j < 3; j++) {
        const k = indices ? indices.getX(i + j) : i + j;
        p.fromBufferAttribute(attr, k).applyMatrix4(o.matrixWorld).multiplyScalar(units);
        const v = p.toArray().map((x) => Math.round(x * 1e5) / 1e5) as V3;
        if (v.some((x) => !Number.isFinite(x) || Math.abs(x) > 1e6))
          throw Error("Invalid coordinates. Check mesh units.");
        const key = v.join(",");
        let n = index.get(key);
        if (n === undefined) {
          n = vertices.push(v) - 1;
          index.set(key, n);
        }
        f.push(n);
      }
      if (new Set(f).size === 3) {
        faces.push(mirrored ? f.reverse() : f);
        faceColors.push(color);
      }
    }
  });
  const data = {
    vertices,
    faces,
    color: faceColors[0],
    faceColors: new Set(faceColors).size > 1 ? faceColors : undefined,
  };
  if (!isMesh(data)) throw Error("Choose a triangle mesh with up to 120,000 vertices and faces.");
  const bounds = new T.Box3().setFromPoints(vertices.map((v) => new T.Vector3(...v)));
  const center = bounds.getCenter(new T.Vector3());
  for (const v of vertices)
    v.splice(
      0,
      3,
      ...p
        .set(...v)
        .sub(center)
        .toArray()
        .map((x) => Math.round(x * 1e5) / 1e5),
    );
  return data;
}

export async function readGeometry(file: File, mmPerUnit?: number): Promise<MeshData> {
  if (file.size > maxBytes) throw Error("Choose a 3D file under 16 MiB.");
  const ext = file.name.toLowerCase().split(".").pop();
  if (ext === "obj") {
    const { OBJLoader } = await import("three/examples/jsm/loaders/OBJLoader.js");
    const text = await file.text();
    if (text.split(/\s+/).length > 2000000) throw Error("Too many OBJ elements.");
    return extract(new OBJLoader().parse(text), mmPerUnit ?? 1);
  }
  const bytes = await file.arrayBuffer();
  if (ext === "stl") {
    const { STLLoader } = await import("three/examples/jsm/loaders/STLLoader.js");
    return extract(new T.Mesh(new STLLoader().parse(bytes)), mmPerUnit ?? 1);
  }
  if (ext === "glb") {
    const header = new DataView(bytes);
    if (
      header.getUint32(0, true) !== 0x46546c67 ||
      header.getUint32(4, true) !== 2 ||
      header.getUint32(8, true) !== bytes.byteLength
    )
      throw Error("Expected GLB version 2.");
    const meta = JSON.parse(
      new TextDecoder().decode(new Uint8Array(bytes, 20, header.getUint32(12, true))),
    );
    if (
      meta.buffers?.length !== 1 ||
      meta.buffers[0].uri ||
      meta.images?.some((i: { uri?: string }) => i.uri) ||
      meta.accessors?.some((i: { count: number }) => i.count > LIMIT * 3) ||
      meta.nodes?.length > 2000
    )
      throw Error("Embed geometry in a single GLB with no external files.");
    const { GLTFLoader } = await import("three/examples/jsm/loaders/GLTFLoader.js");
    const manager = new T.LoadingManager();
    manager.setURLModifier((url) => {
      if (!url.startsWith("blob:")) throw Error("External assets disabled.");
      return url;
    });
    const gltf = await new GLTFLoader(manager).parseAsync(bytes, "");
    return extract(gltf.scene, mmPerUnit ?? 1000);
  }
  throw Error("Use OBJ, STL or binary glTF (.glb).");
}
