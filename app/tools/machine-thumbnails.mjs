// Run from app/ with node tools/machine-thumbnails.mjs. Use the same Three
// geometry as the editors, without a dev server or any network requests.
import { build } from "vite";
import { chromium } from "playwright";
import { existsSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";

const output = "public/examples/machines";
const entry = resolve("tools/machine-models.ts");
const result = await build({
  configFile: false,
  logLevel: "error",
  plugins: [
    {
      name: "machine-models",
      resolveId(id) {
        if (id === entry) return entry;
      },
      load(id) {
        if (id === entry)
          return `
        export * as T from "three";
        export { machines } from "../src/gallery/machines";
        export { meshObject } from "../src/mesh";
        export { buildPart } from "../src/models";
        export { boardLayout } from "../src/design/pcb";
        export { boardMesh } from "../src/design/Preview";
        export { couplersAtRest } from "../src/physics/coupler";
      `;
      },
    },
  ],
  build: { write: false, lib: { entry, name: "Lab", formats: ["iife"] } },
});
const browser = await chromium.launch({
  executablePath:
    process.env.CHROMIUM_PATH || (existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined),
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const page = await browser.newPage();
  page.on("pageerror", (e) => console.error(e.message));
  await page.addScriptTag({
    content: "window.process={env:{NODE_ENV:'production'}};\n" + result[0].output[0].code,
  });
  await page.exposeFunction("save", async (name, data) => {
    if (!/^me-[a-z0-9-]+$/.test(name)) throw Error("Unexpected example id");
    await writeFile(output + "/" + name + ".webp", Buffer.from(data.split(",")[1], "base64"));
  });
  await mkdir(output, { recursive: true });
  await page.evaluate(async () => {
    const { T, machines, boardMesh, boardLayout, meshObject, buildPart, couplersAtRest } = Lab;
    const width = 720,
      height = 450;
    const renderer = new T.WebGLRenderer({ alpha: true, antialias: true });
    renderer.setSize(width * 2, height * 2);
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    for (const example of machines) {
      const doc = example.create();
      const scene = new T.Scene();
      const root = new T.Group();
      scene.add(root);
      if (doc.pcb) {
        const board = boardMesh(boardLayout(doc));
        root.add(board);
      } else {
        for (const item of doc.items) {
          const part = item.mesh ? meshObject(item.mesh) : buildPart(item.id, item.kind);
          part.position.set(...item.pos);
          part.rotation.set(...item.rot.map(T.MathUtils.degToRad));
          part.scale.setScalar(item.scale * 25);
          root.add(part);
        }
        const links = couplersAtRest(doc);
        links.scale.setScalar(25);
        root.add(links);
      }
      scene.add(new T.HemisphereLight(0xdbe8ff, 0x706781, 1.35));
      function light(pos, color, intensity) {
        const source = new T.DirectionalLight(color, intensity);
        source.position.set(...pos);
        scene.add(source);
      }
      light([-4, 7, 5], 0xfff7ef, 2.0);
      light([4, 1, -6], 0xb3d5ff, 1.7);
      const camera = new T.OrthographicCamera(-1, 1, 1, -1, 1, 5000);
      camera.position.set(...(doc.pcb ? [270, 960, 680] : doc.cad ? [385, 775, 710] : [450, 345, 930]));
      camera.lookAt(0, 0, 0);
      camera.updateMatrixWorld();
      root.updateMatrixWorld();
      // Tight fit in camera space even for long, thin profiles and paired rigs.
      const bounds = new T.Box3(),
        point = new T.Vector3(),
        view = new T.Matrix4();
      root.traverse((o) => {
        if (!o.isMesh) return;
        const attr = o.geometry.attributes.position;
        view.multiplyMatrices(camera.matrixWorldInverse, o.matrixWorld);
        for (let i = 0; i < attr.count; i++) {
          bounds.expandByPoint(point.fromBufferAttribute(attr, i).applyMatrix4(view));
        }
      });
      const center = bounds.getCenter(new T.Vector3());
      const size = bounds.getSize(new T.Vector3());
      const scale = Math.max(size.x / width, size.y / height) * 0.555;
      camera.left = center.x - width * scale;
      camera.right = center.x + width * scale;
      camera.bottom = center.y - height * scale;
      camera.top = center.y + height * scale;
      camera.updateProjectionMatrix();
      renderer.render(scene, camera);
      ctx.clearRect(0, 0, width, height);
      ctx.drawImage(renderer.domElement, 0, 0, width, height);
      await save(example.id, canvas.toDataURL("image/webp", 0.93));
      root.traverse((o) => {
        if (!o.isMesh) return;
        o.geometry.dispose();
        for (const m of [o.material].flat()) m.dispose();
      });
    }
    renderer.dispose();
  });
} finally {
  await browser.close();
}
