import { useEffect, useRef } from "react";
import * as T from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { meshObject, type MeshData } from "../mesh";
import softwareView from "../softwareView";
import type { Layout } from "./pcb";

// The same pad positions, copper widths, layer sides and drills used for Gerber export.
export function boardMesh({ board, pads, segments, errors }: Layout) {
  const stage = new T.Group(),
    { width: w, height: h } = board;
  const contour = new T.Shape();
  contour.moveTo(0, 0);
  contour.lineTo(w, 0);
  contour.lineTo(w, h);
  contour.lineTo(0, h);
  contour.closePath();
  // Intersecting holes cannot be triangulated. In a failed layout show a dark
  // drill marker so both misplaced pads remain visible for correction.
  const drilled = !errors.some((e) => e.includes("Pad clearance") || e.includes("Edge clearance"));
  const paint = (color: string) => new T.MeshStandardMaterial({ color, side: T.DoubleSide });
  const gold = paint("#edb660"),
    dark = paint("#081222");
  for (const p of pads.values()) {
    if (drilled) {
      const path = new T.Path();
      path.absarc(p.x, p.y, p.drill / 2, 0, Math.PI * 2, true);
      contour.holes.push(path);
    }
    const ring = new T.RingGeometry(p.drill / 2, p.diameter / 2, 24);
    for (const side of [1, -1]) {
      const pad = new T.Mesh(ring, gold);
      pad.position.set(p.x, side * 0.88, p.y);
      pad.rotation.x = (-side * Math.PI) / 2;
      stage.add(pad);
      if (!drilled) {
        const marker = new T.Mesh(new T.CircleGeometry(p.drill / 2, 24), dark);
        marker.position.copy(pad.position);
        marker.rotation.copy(pad.rotation);
        stage.add(marker);
      }
    }
    const sleeve = new T.Mesh(new T.CylinderGeometry(p.drill / 2, p.drill / 2, 1.76, 24, 1, true), gold);
    sleeve.geometry.scale(-1, 1, 1);
    sleeve.position.set(p.x, 0, p.y);
    stage.add(sleeve);
  }
  const substrate = new T.Mesh(
    new T.ExtrudeGeometry(contour, {
      depth: 1.6,
      bevelEnabled: false,
      curveSegments: 8,
    }),
    paint("#176458"),
  );
  substrate.rotation.x = Math.PI / 2;
  substrate.position.y = 0.8;
  stage.add(substrate);
  const layers = { top: paint("#f58f5c"), bottom: paint("#6ba9fb") };
  for (const { a, b, width, layer } of segments) {
    const side = layer === "top" ? 1 : -1;
    const track = new T.Mesh(
      new T.BoxGeometry(Math.hypot(b.x - a.x, b.y - a.y), 0.04, width),
      layers[layer],
    );
    track.position.set((a.x + b.x) / 2, side * 0.83, (a.y + b.y) / 2);
    track.rotation.y = -Math.atan2(b.y - a.y, b.x - a.x);
    stage.add(track);
    // Round caps at track bends.
    for (const end of [a, b]) {
      const cap = new T.Mesh(new T.CylinderGeometry(width / 2, width / 2, 0.04, 12), layers[layer]);
      cap.position.set(end.x, side * 0.83, end.y);
      stage.add(cap);
    }
  }
  stage.position.set(-w / 2, 0, -h / 2);
  return stage;
}
type Model = Layout | MeshData;
export function Preview({ data }: { data: Model }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const view = useRef<(data: Model) => void>(() => {});
  useEffect(() => {
    const surface = canvas.current!,
      ctx = surface.getContext("2d")!;
    const scene = new T.Scene();
    const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.01, 10000);
    camera.position.set(490, 840, 620);
    const controls = new OrbitControls(camera, surface);
    controls.enablePan = false;
    controls.minZoom = 0.25;
    controls.maxZoom = 12;
    const render = softwareView();
    let radius = 1,
      frame = 0;
    const redraw = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        const w = surface.clientWidth,
          h = surface.clientHeight;
        if (!w || !h) return;
        const aspect = w / h;
        camera.right = radius * Math.max(1, aspect);
        camera.left = -camera.right;
        camera.top = radius * Math.max(1, 1 / aspect);
        camera.bottom = -camera.top;
        camera.updateProjectionMatrix();
        camera.updateMatrixWorld();
        surface.width = w;
        surface.height = h;
        render(ctx, scene, camera, w, h);
      });
    };
    function clear() {
      scene.traverse((o) => {
        if (o instanceof T.Mesh) {
          o.geometry.dispose();
          o.material.dispose();
        }
      });
      scene.clear();
    }
    view.current = (data) => {
      clear();
      const board = "board" in data;
      const model = board ? boardMesh(data) : meshObject(data);
      if (!board) model.scale.setScalar(25);
      const box = new T.Box3().setFromObject(model);
      model.position.sub(box.getCenter(new T.Vector3()));
      radius = box.getSize(new T.Vector3()).length() * 0.55;
      scene.add(model);
      redraw();
    };
    const box = new ResizeObserver(redraw);
    box.observe(surface);
    controls.addEventListener("change", redraw);
    return () => {
      box.disconnect();
      controls.removeEventListener("change", redraw);
      controls.dispose();
      cancelAnimationFrame(frame);
      clear();
    };
  }, []);
  useEffect(() => view.current(data), [data]);
  return <canvas ref={canvas} aria-label="3D design preview" className="design-preview" />;
}
