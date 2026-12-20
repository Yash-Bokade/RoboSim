import type { SignalFrame } from "./live";
import { disposeModel, modelObject } from "./gallery/assets";
import type { Mechanics } from "./physics/motion";
import { angles as shaftAngles, driverOf, gravityOf } from "./physics/shaft";
import { coupler } from "./physics/coupler";
import { useEffect, useRef, useState } from "react";
import * as T from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { TransformControls } from "three/examples/jsm/controls/TransformControls.js";
import {
  ChevronDown,
  Box,
  Cpu,
  Tag,
  Grid3X3,
  Magnet,
  Minus,
  Move3d,
  MousePointer2,
  Plus,
  Rotate3D,
  Ruler,
  Scaling,
  Scan,
  Maximize,
  Minimize,
} from "lucide-react";
import { assembly, buildPart, homeCenter, homeEye, homeWidth, type V3 } from "./models";
import { initialItems, partImage, type Item, type Project } from "./lab";
import { connections, stockHarness } from "./connections";
import softwareView from "./softwareView";
import { disposeMesh, meshObject, meshGeometry, offsetPoints, resize, type Modeling } from "./mesh";

const tools = [
  ["Select", MousePointer2, "V"],
  ["Move", Move3d, "G"],
  ["Rotate", Rotate3D, "R"],
  ["Scale", Scaling, "S"],
  ["Measure", Ruler, "M"],
] as const;
const angles: Record<string, V3> = {
  Perspective: homeEye,
  Top: [0, 15, 0.001],
  Front: [0, 0, 15],
  Right: [15, 0, 0],
  Back: [0, 0, -15],
  Left: [-15, 0, 0],
};
const toV = (pos: V3) => new T.Vector3(...pos);
const equal = (item: Item) => {
  const initial = initialItems.find((i) => i.id === item.id);
  return (
    initial &&
    item.scale === 1 &&
    item.rot.every((n) => n === 0) &&
    item.pos.every((v, i) => v === initial.pos[i])
  );
};
interface Props {
  doc: Project;
  selected: string;
  select: (id: string) => void;
  update: (item: Item) => void;
  add: (kind: string, pos?: V3) => void;
  focus: boolean;
  toggleFocus: () => void;
  snap: number;
  setSnap: (v: number) => void;
  grid: boolean;
  toggleGrid: () => void;
  playing: boolean;
  mechanics?: Mechanics;
  frame?: SignalFrame;
  seconds: number;
  preview?: boolean;
  modeling?: Modeling;
}
const imageCache = new Map<string, HTMLImageElement>();
function load(key: string, done: () => void) {
  if (!imageCache.has(key)) {
    const image = new Image();
    image.src = partImage(key);
    imageCache.set(key, image);
  }
  const img = imageCache.get(key)!;
  if (!img.complete) img.onload = done;
  return img;
}
type ModelState = "loading" | "ready" | "error";
function setup(
  host: HTMLDivElement,
  get: () => Props & { tool: string; labels: boolean },
  onZoom: (n: number) => void,
  onView: (s: string) => void,
  onDistance: (s: string) => void,
  onModels: (s: ModelState) => void,
) {
  const canvas = host.querySelector("canvas")!,
    ctx = canvas.getContext("2d")!;
  const scene = new T.Scene(),
    camera = new T.OrthographicCamera(-6, 6, 5, -5, 0.01, 180),
    ray = new T.Raycaster();
  const controls = new OrbitControls(camera, host);
  controls.minZoom = 0.36;
  controls.maxZoom = 4;
  controls.enableDamping = false;
  controls.zoomSpeed = 0.82;
  controls.maxPolarAngle = Math.PI * (get().modeling ? 0.999 : 0.496);
  controls.mouseButtons.MIDDLE = T.MOUSE.PAN;
  const center = toV(homeCenter);
  center.y -= 0.456;
  if (get().modeling)
    center.set(...(get().doc.items[0]?.pos || ([0, 25, 0] as V3))).multiplyScalar(0.04);
  const stage = new T.Group();
  scene.add(stage);
  const mounts = new Map<string, T.Group>();
  const loading = new Set<T.Group>(), errors = new Set<T.Group>();
  let detailed = false;
  const objs = new Map<string, T.Group>(),
    bounds = new Map<string, T.Box3>();
  let leads = new T.Group(),
    software: ReturnType<typeof softwareView> | undefined;
  let w = 0,
    h = 0,
    frame = 0,
    alive = true,
    gl: T.WebGLRenderer | null = null,
    failed = false,
    start = [0, 0],
    first: T.Vector3 | null = null,
    last: T.Vector3 | null = null,
    dragging = false;
  let gizmo: TransformControls | undefined,
    view = "Perspective";
  const sun = new T.DirectionalLight(0xfff4ef, 2.45);
  sun.position.set(-4, 10, 6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1536, 1536);
  Object.assign(sun.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6 });
  sun.shadow.bias = -0.00026;
  sun.shadow.normalBias = 0.009;
  const rim = new T.DirectionalLight(0xb3ceff, 2.1);
  rim.position.set(4, 4, -7);
  scene.add(sun, rim, new T.HemisphereLight(0xf2f5ff, 0x8793b6, 1.79));
  const request = () => {
    if (alive && !frame) frame = requestAnimationFrame(draw);
  };
  let editDrag:
    | {
        id: string;
        index: number;
        item: Item;
        obj: T.Group;
        initial: T.Vector3;
        plane: T.Plane;
        pointer: number;
        result?: Item;
      }
    | undefined;
  function renderer() {
    if (!gl && !failed) {
      try {
        const el = document.createElement("canvas"),
          context = el.getContext("webgl2", { antialias: true, alpha: true });
        if (!context) throw new Error("No WebGL");
        gl = new T.WebGLRenderer({ canvas: el, context, antialias: true, alpha: true });
        gl.shadowMap.enabled = true;
        gl.shadowMap.type = T.PCFShadowMap;
        gl.setPixelRatio(Math.min(2, devicePixelRatio));
        gl.setSize(w, h, false);
      } catch {
        failed = true;
      }
    }
    return gl;
  }
  function project(v: T.Vector3) {
    const p = v.clone().project(camera);
    return [((1 + p.x) * w) / 2, ((1 - p.y) * h) / 2];
  }
  const line = (a: number[], b: number[], color: string, size = 1) => {
    ctx.beginPath();
    ctx.moveTo(a[0], a[1]);
    ctx.lineTo(b[0], b[1]);
    ctx.lineWidth = size;
    ctx.strokeStyle = color;
    ctx.stroke();
  };
  function shadow(c: T.Vector3, rx: number, ry: number, max: number) {
    const [x, y] = project(c);
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(rx, ry);
    const grad = ctx.createRadialGradient(0, 0, 0.07, 0, 0, 1);
    grad.addColorStop(0, `rgba(1,3,12,${max})`);
    grad.addColorStop(0.65, `rgba(1,4,13,${max * 0.52})`);
    grad.addColorStop(1, "rgba(2,3,10,0)");
    ctx.fillStyle = grad;
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();
  }
  const px = () => (w / (camera.right - camera.left)) * camera.zoom;
  function grid() {
    const vec = new T.Vector3();
    const s = px();
    const offset = project(vec);
    const angle = controls.getAzimuthalAngle(),
      elevation = Math.cos(controls.getPolarAngle());
    const sin = Math.sin(angle),
      cos = Math.cos(angle);
    const pt = (x: number, z: number) => {
      const q = z * cos + x * sin,
        scale = s / (1 - q / 54);
      return [offset[0] + (x * cos - z * sin) * scale, offset[1] + q * elevation * scale];
    };
    for (let i = -50; i <= 50; i++) {
      const v = i * 0.65;
      const color = i % 5 === 0 ? "#7789bc48" : "#7a8ebd27";
      line(pt(-19, v), pt(19, v), i === 0 ? "#eb768469" : color, i === 0 ? 1.2 : 0.8);
      line(pt(v, -19), pt(v, 19), i === 0 ? "#698eff8a" : color, i === 0 ? 1.2 : 0.8);
    }
  }
  // Anchor the name to the projected selection, not to the default camera angle.
  function labelSelection(points: number[][]) {
    const label = host.parentElement?.querySelector<HTMLElement>(".selection-label");
    if (!label) return;
    const right = points.reduce((sum, p) => sum + p[0], 0) / points.length >= w / 2;
    const sign = right ? 1 : -1;
    const [x, y] = points.reduce((a, b) =>
      sign * (b[0] - a[0]) > 0 || (b[0] === a[0] && b[1] < a[1]) ? b : a,
    );
    const space = (right ? w - x : x) - label.offsetWidth - 22;
    const run = Math.min(92, space);
    const rise = Math.min(110, run * 1.32, y - 115);
    const edge = x + sign * run;
    const visible = w > 510 && h > 345 && run > 38 && rise > 28 && y < h - 12 && !editDrag;
    label.style.visibility = visible ? "visible" : "hidden";
    if (!visible) return;
    label.style.transform = `translate(${right ? edge : edge - label.offsetWidth}px,${y - rise - label.offsetHeight / 2}px)`;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(edge - sign * 18, y - rise);
    ctx.lineTo(edge, y - rise);
    ctx.strokeStyle = "#75b5ff";
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x, y, 4, 0, 2 * Math.PI);
    ctx.fillStyle = "#529cff";
    ctx.fill();
    ctx.strokeStyle = "#e1f2ff";
    ctx.stroke();
  }
  function selection(id: string) {
    const o = objs.get(id),
      bb = bounds.get(id);
    if (!o || !bb || bb.isEmpty() || get().tool !== "Select" || get().preview) return;
    const modeling = get().modeling,
      mesh = editDrag?.result?.mesh ?? o.userData.data;
    if (modeling && mesh) {
      const data: NonNullable<Item["mesh"]> = mesh;
      const points = data.vertices.map((v) => project(o.localToWorld(toV(v).multiplyScalar(0.04))));
      const visible = new Set<number>();
      ctx.save();
      data.faces.forEach((face, i) => {
        const [a, b, c] = face.map((j) => points[j]);
        if (
          data.faces.length > 1 &&
          (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]) > 0
        )
          return;
        ctx.beginPath();
        for (const j of face) {
          ctx.lineTo(points[j][0], points[j][1]);
          visible.add(j);
        }
        ctx.closePath();
        const active = modeling.mode === "Face" && i === modeling.index;
        if (active) {
          ctx.fillStyle = "#ffb95e96";
          ctx.fill();
        }
        ctx.strokeStyle = active
          ? "#ffe2ac"
          : modeling.mode === "Object"
            ? "#c7d6ff87"
            : "#252d4dd9";
        ctx.lineWidth = active ? 2 : 1;
        ctx.stroke();
      });
      if (modeling.mode === "Vertex")
        for (const j of visible) {
          const [x, y] = points[j];
          ctx.fillStyle = j === modeling.index ? "#ffcc77" : "#f2f4ff";
          ctx.strokeStyle = "#212543";
          ctx.beginPath();
          ctx.arc(x, y, j === modeling.index ? 6 : 3.5, 0, 7);
          ctx.fill();
          ctx.stroke();
        }
      ctx.restore();
      return;
    }
    const { min, max } = bb;
    const y = id === "uno" && !o.userData.modelId ? 0.064 : max.y;
    let pts = [
      [min.x - 0.048, min.z - 0.048],
      [max.x + 0.048, min.z - 0.048],
      [max.x + 0.048, max.z + 0.048],
      [min.x - 0.048, max.z + 0.048],
    ].map(([x, z]) => project(o.localToWorld(new T.Vector3(x, y, z))));
    if (
      !["uno", "bread", "chassis", "esp", "pico"].includes(
        get().doc.items.find((i) => i.id === id)!.kind,
      ) ||
      Math.cos(controls.getPolarAngle()) < 0.15
    ) {
      const corners = [];
      for (const x of [min.x, max.x])
        for (const yy of [min.y, max.y])
          for (const z of [min.z, max.z])
            corners.push(project(o.localToWorld(new T.Vector3(x, yy, z))));
      const xx = corners.map((p) => p[0]),
        yy = corners.map((p) => p[1]);
      const l = Math.min(...xx) - 4,
        r = Math.max(...xx) + 4,
        t = Math.min(...yy) - 4,
        b = Math.max(...yy) + 4;
      pts = [
        [l, t],
        [r, t],
        [r, b],
        [l, b],
      ];
    }
    ctx.save();
    ctx.shadowColor = "#2688ff";
    ctx.shadowBlur = 2;
    ctx.beginPath();
    for (const [x, y] of pts) ctx.lineTo(x, y);
    ctx.closePath();
    ctx.strokeStyle = "#5ba5ff";
    ctx.lineWidth = 1.8;
    ctx.stroke();
    ctx.shadowBlur = 0;
    for (const [x, y] of pts) {
      ctx.fillStyle = "#8dc9ff";
      ctx.strokeStyle = "#2776ee";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(x, y, 3, 0, 7);
      ctx.fill();
      ctx.stroke();
    }
    if (get().labels) labelSelection(pts);
    ctx.restore();
  }
  function resetLeads(doc: Project) {
    scene.remove(leads);
    leads.children.forEach(child => (child as T.Mesh).geometry.dispose());
    leads = connections(doc);
    scene.add(leads);
  }
  function livePoses(doc: Project, mechanics: Mechanics) {
    const moving = new Map<string, Item>();
    for (const [id, {angle, pose, shaft}] of mechanics.shafts) {
      const motor = objs.get(id);
      if (!motor) continue;
      const horn = motor.getObjectByName("rotorHorn");
      const axle = motor.getObjectByName("rotorShaft");
      const modelX = motor.getObjectByName("modelAxleX");
      const modelY = motor.getObjectByName("modelAxleY");
      if (modelX) modelX.rotation.x = angle;
      if (modelY) modelY.rotation.y = angle;
      if (horn) horn.rotation.y = .44 + angle;
      if (axle) axle.rotation.z = angle;
      const mount = mounts.get(id);
      mount?.quaternion.setFromAxisAngle(shaft.axis,angle);
      const loadId = shaft.drive.loadId;
      if (!loadId) continue;
      const load = objs.get(loadId);
      if (!load) continue;
      load.position.copy(pose.position).multiplyScalar(.04);
      load.quaternion.copy(pose.quaternion);
      if (doc.links.some(l => l.from.startsWith(loadId+".") || l.to.startsWith(loadId+"."))) {
        const it = doc.items.find(i => i.id === loadId);
        if (it) moving.set(loadId, {...it,pos:pose.position.toArray(),rot:shaftAngles(pose.quaternion)});
      }
    }
    if (moving.size) resetLeads({...doc,items:doc.items.map(i => moving.get(i.id) ?? i)});
  }
  function shaftGuide(id: string, mechanics: Mechanics) {
    for (const [driver, {shaft, pose}] of mechanics.shafts) {
      if (!shaft.drive.loadId || (driver !== id && shaft.drive.loadId !== id)) continue;
      const point = (v: T.Vector3) => project(v.clone().multiplyScalar(.04));
      const pivot = point(shaft.pivot);
      const axis = point(shaft.pivot.clone().addScaledVector(shaft.axis, 24));
      const center = point(pose.center);
      ctx.save();
      ctx.shadowColor = "#10131f";
      ctx.shadowBlur = 4;
      ctx.setLineDash([4,3]);
      line(pivot, axis, "#97ceff", 1.5);
      line(pivot, center, "#ffcb76", 1.5);
      ctx.setLineDash([]);
      for (const [xy,color] of [[pivot,"#97ceff"],[center,"#ffcb76"]] as const) {
        ctx.beginPath();
        ctx.arc(xy[0],xy[1],5,0,Math.PI*2);
        ctx.strokeStyle = color;
        ctx.lineWidth = 2;
        ctx.stroke();
        line([xy[0]-8,xy[1]],[xy[0]+8,xy[1]],color,1);
        line([xy[0],xy[1]-8],[xy[0],xy[1]+8],color,1);
      }
      if (gravityOf(get().doc) > 0 && Math.cos(controls.getPolarAngle()) < .96) {
        const [x,y] = center;
        line([x,y+8],[x,y+29],"#ffcb76",2);
        for (const side of [-1,1])
          line([x+side*4,y+23],[x,y+29],"#ffcb76",2);
      }
      ctx.restore();
    }
  }
  // The home-angle artwork has three illuminated lamps baked into it. Cover
  // just their resin bodies and flanges, back to front, when power falls.
  function dimLens(id: string, scale: number, brightness: number) {
    if (brightness >= 1) return;
    const obj = objs.get(id);
    if (!obj) return;
    const [x, y] = project(obj.localToWorld(new T.Vector3(0, 0.56, 0)));
    const hue = id === "led2" ? 38 : id === "led3" ? 157 : 350;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    ctx.globalAlpha = 1 - brightness;
    const resin = ctx.createLinearGradient(-.16, 0, .16, 0);
    resin.addColorStop(0, `hsl(${hue} 70% 24%)`);
    resin.addColorStop(.32, `hsl(${hue} 75% 47%)`);
    resin.addColorStop(.72, `hsl(${hue} 75% 30%)`);
    resin.addColorStop(1, `hsl(${hue} 80% 16%)`);
    ctx.fillStyle = resin;
    ctx.beginPath();
    ctx.arc(0, -.034, .151, Math.PI, 2 * Math.PI);
    ctx.lineTo(.151, .14);
    ctx.lineTo(.17, .16);
    ctx.ellipse(0, .23, .17, .075, 0, 0, Math.PI);
    ctx.lineTo(-.17, .16);
    ctx.lineTo(-.151, .14);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(0, .16, .165, .064, 0, 0, Math.PI);
    ctx.strokeStyle = "#ffffff55";
    ctx.lineWidth = .014;
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(-.06, -.094, .052, .022, -.7, 0, 2 * Math.PI);
    ctx.fillStyle = "#ffffff66";
    ctx.fill();
    ctx.restore();
  }
  function draw() {
    frame = 0;
    const { doc, selected, tool, preview, mechanics, frame: signal } = get();
    if (!w || !h) return;
    camera.updateMatrixWorld();
    if (mechanics && !preview) livePoses(doc,mechanics);
    if (signal && !preview) {
      for (const item of doc.items) {
        if (item.kind === "uno" && item.modelId) {
          objs.get(item.id)?.traverse(node => {
            if (!(node instanceof T.Mesh)) return;
            const m = node.material;
            if (m.name !== "L lens" && m.name !== "ON lens") return;
            m.emissive.copy(m.color);
            m.emissiveIntensity = m.name === "ON lens"
              ? Number(get().playing) : Number(signal.pins[item.id + ".D13"] > 2);
          });
        }
        if (item.kind !== "led") continue;
        const emitted = signal.leds[item.id] ?? 0;
        objs.get(item.id)?.traverse(node => {
          if (node instanceof T.Mesh && node.material.name === "Epoxy lens")
            node.material.emissive.set(0xff142e);
          if (node instanceof T.Mesh && node.material.emissive?.getHex()) {
            node.material.emissiveIntensity = emitted * (node.material.transparent ? .9 : 2);
          }
        });
      }
    }
    ctx.clearRect(0, 0, w, h);
    if (get().grid) grid();
    if (get().modeling)
      for (const it of doc.items) {
        const obj = objs.get(it.id);
        if (obj)
          shadow(obj.position.clone().setY(0), px() * 2 * it.scale, px() * 0.96 * it.scale, 0.46);
      }
    const s = px(),
      rover = !detailed && objs.has("chassis") && !preview;
    if (rover) {
      shadow(new T.Vector3(), s * 5.18, s * 3.09, 0.94);
      doc.items
        .filter((i) => i.kind === "wheel")
        .forEach((i) =>
          shadow(
            (objs.get(i.id)?.position.clone() ?? toV(i.pos).multiplyScalar(.04)).setY(0),
            s * 1.36,
            s * 0.66,
            0.88,
          ),
        );
    }
    const home =
      toV(homeEye).normalize().dot(camera.position.clone().sub(controls.target).normalize()) >
      0.9999999;
    const pristine =
      rover &&
      stockHarness(doc) &&
      home &&
      !editDrag?.result &&
      !doc.items.some((i) => i.mesh || i.motor?.loadId) &&
      initialItems.every((i) => {
        const match = doc.items.find((v) => v.id === i.id);
        return match && equal(match);
      }) &&
      !gizmo?.object;
    const art = pristine ? load("rover", request) : undefined;
    // The unchanged home angle can reuse the antialiased render of this model.
    const cached = art && art.complete && art.naturalWidth > 0;
    if (cached) {
      const [x, y] = project(toV(homeCenter)),
        width = homeWidth * s;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(art, x - width / 2, y - (width * 5) / 12, width, (width * 5) / 6);
      for (const id of ["led3", "led2", "led"]) dimLens(id, s, signal?.leds[id] ?? 0);
    }
    if (!cached || doc.items.length !== initialItems.length || leads.children.length) {
      if (art && !art.complete) {
        ctx.fillStyle = "#9da6c4";
        ctx.textAlign = "center";
        ctx.fillText("Loading assembly…", w / 2, h / 2);
        return;
      }
      const r = renderer();
      for (const [id, obj] of objs)
        obj.visible = (!cached || !assembly[id]) && (id !== "wire" || stockHarness(doc));
      if (r) {
        r.shadowMap.enabled = !detailed;
        r.render(scene, camera);
        ctx.drawImage(r.domElement, 0, 0, w, h);
      } else {
        software ??= softwareView();
        software(ctx, scene, camera, w, h);
      }
      for (const obj of objs.values()) obj.visible = true;
    }
    if (signal && !preview) {
      for (const item of doc.items) {
        if (item.kind !== "led") continue;
        const obj = objs.get(item.id);
        if (!obj) continue;
        const emitted = T.MathUtils.clamp(signal.leds[item.id] ?? 0,0,1);
        if (emitted <= 0) continue;
        const [x, y] = project(obj.localToWorld(new T.Vector3(0, item.modelId ? .24 : .56, 0)));
        const col = item.id === "led2" ? "255,193,29" : item.id === "led3" ? "0,255,97" : "255,24,57";
        const radius = s * item.scale * (item.modelId ? .24 : .59);
        const glow = ctx.createRadialGradient(x, y, 0, x, y, radius);
        glow.addColorStop(0, "white");
        glow.addColorStop(.29, `rgba(${col},.95)`);
        glow.addColorStop(1, `rgba(${col},0)`);
        ctx.save();
        ctx.globalAlpha = Math.sqrt(emitted);
        ctx.fillStyle = glow;
        ctx.fillRect(x-radius, y-radius, 2*radius, 2*radius);
        ctx.restore();
      }
    }
    if (mechanics && selected && !preview) shaftGuide(selected,mechanics);
    if (selected) selection(selected);
    if (tool === "Measure" && first && last) {
      line(project(first), project(last), "#ffca87", 2);
      for (const pt of [first, last]) {
        const [x, y] = project(pt);
        ctx.fillStyle = "#ffd095";
        ctx.fillRect(x - 3, y - 3, 6, 6);
      }
    }
    const cube = host.parentElement?.querySelector<HTMLElement>(".cube");
    if (cube)
      cube.style.transform = `rotateX(${-90 + (controls.getPolarAngle() * 180) / Math.PI}deg) rotateY(${(-controls.getAzimuthalAngle() * 180) / Math.PI}deg)`;
    onZoom(Math.round(camera.zoom * 100));
  }
  function modelStatus() {
    onModels(loading.size ? "loading" : errors.size ? "error" : "ready");
  }
  async function populate(id: string, modelId: string, obj: T.Group) {
    loading.add(obj);
    try {
      const model = await modelObject(modelId);
      // A user can close a preview, delete a part or undo while decoding.
      if (!alive || objs.get(id) !== obj) {
        disposeModel(model);
        return;
      }
      bounds.set(id, new T.Box3().setFromObject(model));
      obj.add(model);
    } catch (error) {
      if (!alive || objs.get(id) !== obj) return;
      console.warn("Could not load model", modelId, error);
      errors.add(obj);
    }
    loading.delete(obj);
    modelStatus();
    if (!loading.size) orient(view);
    request();
  }
  function remove(id: string, obj: T.Group) {
    loading.delete(obj);
    errors.delete(obj);
    if (obj.userData.modelId) disposeModel(obj);
    else disposeMesh(obj);
    stage.remove(obj);
    objs.delete(id);
    bounds.delete(id);
  }
  function sync() {
    const { doc, selected, tool, snap, preview } = get();
    detailed = doc.items.some(i => !!i.modelId);
    controls.minZoom = detailed ? .04 : .36;
    controls.maxZoom = detailed ? 300 : 4;
    controls.maxPolarAngle = Math.PI * (get().modeling || detailed ? .999 : .496);
    resetLeads(doc);
    for (const obj of mounts.values()) scene.remove(obj);
    mounts.clear();
    if (!preview) get().mechanics?.shafts.forEach(({shaft},id) => {
      if (shaft.drive.loadId) {
        const adapter = coupler(shaft);
        scene.add(adapter);
        mounts.set(id,adapter);
      }
    });
    for (const [id, g] of objs)
      if (!doc.items.some(i => i.id === id && g.name === i.kind &&
        i.modelId === g.userData.modelId && (i.modelId || i.mesh === g.userData.data)))
        remove(id, g);
    for (const item of doc.items) {
      let g = objs.get(item.id);
      if (!g) {
        g = item.modelId ? new T.Group()
          : item.mesh ? meshObject(item.mesh) : buildPart(item.id, item.kind, !!preview);
        if (item.modelId) {
          g.userData.modelId = item.modelId;
          void populate(item.id, item.modelId, g);
        }
        g.name = item.kind;
        objs.set(item.id, g);
        bounds.set(item.id, new T.Box3().setFromObject(g));
        stage.add(g);
      }
      g.position.copy(toV(item.pos).multiplyScalar(1 / 25));
      g.rotation.set(...(item.rot.map((n) => T.MathUtils.degToRad(n)) as V3));
      g.scale.setScalar(item.scale);
      if (preview && !detailed) {
        const b = bounds.get(item.id)!;
        g.position.copy(b.getCenter(new T.Vector3()).multiplyScalar(-1)).add(center);
        g.position
          .sub(center)
          .multiplyScalar(6.6 / b.getSize(new T.Vector3()).length())
          .add(center);
        g.scale.setScalar(6.6 / b.getSize(new T.Vector3()).length());
      }
    }
    modelStatus();
    stage.updateMatrixWorld(true);
    const action = ({ Move: "translate", Rotate: "rotate", Scale: "scale" } as const)[
      tool as "Move" | "Rotate" | "Scale"
    ];
    if (action && objs.has(selected) && (!get().mechanics || !driverOf(doc,selected)) && (!get().modeling || get().modeling?.mode === "Object")) {
      if (!gizmo) {
        gizmo = new TransformControls(camera, host);
        scene.add(gizmo.getHelper());
        gizmo.setSize(0.78);
        gizmo.addEventListener("change", request);
        gizmo.addEventListener("dragging-changed", (e) => {
          controls.enabled = !e.value;
          dragging = !!e.value;
        });
        gizmo.addEventListener("mouseUp", () => {
          const p = get(),
            it = p.doc.items.find((i) => i.id === p.selected),
            o = gizmo?.object;
          if (!o || !it) return;
          if (it.mesh && gizmo?.mode === "scale") {
            const scales = o.scale.toArray();
            let next = it;
            scales.forEach((v, i) => {
              next = resize(next, i, Math.max(0.02, v / it.scale));
            });
            p.update(next);
            return;
          }
          const scale = o.scale.toArray().find((v) => Math.abs(v - it.scale) > 0.001) ?? it.scale;
          p.update({
            ...it,
            pos: o.position.toArray().map((v) => +(v * 25).toFixed(2)) as V3,
            rot: [o.rotation.x, o.rotation.y, o.rotation.z].map((v) =>
              Math.round(T.MathUtils.radToDeg(v)),
            ) as V3,
            scale: Math.min(5, Math.max(0.15, +scale.toFixed(2))),
          });
        });
      }
      gizmo.attach(objs.get(selected)!);
      gizmo.setMode(action);
      gizmo.setTranslationSnap(snap ? snap / 25 : null);
      gizmo.setRotationSnap(snap ? Math.PI / 12 : null);
    } else gizmo?.detach();
    if (tool !== "Measure") {
      first = last = null;
      onDistance("");
    }
    request();
  }
  function pick(e: PointerEvent) {
    if (
      dragging ||
      get().preview ||
      Math.hypot(start[0] - e.clientX, start[1] - e.clientY) > 4 ||
      e.button !== 0
    )
      return;
    const b = host.getBoundingClientRect();
    ray.setFromCamera(
      new T.Vector2(((e.clientX - b.left) * 2) / w - 1, 1 - ((e.clientY - b.top) * 2) / h),
      camera,
    );
    const hit = ray.intersectObjects(visibleParts(), true)[0];
    if (get().tool === "Measure") {
      const point =
        hit?.point ||
        ray.ray.intersectPlane(new T.Plane(new T.Vector3(0, 1, 0), 0), new T.Vector3());
      if (!point) return;
      if (!first || last) {
        first = point;
        last = null;
        onDistance("Pick a second point");
      } else {
        last = point;
        onDistance(`${(first.distanceTo(last) * 25).toFixed(1)} mm`);
      }
      request();
      return;
    }
    if (gizmo?.axis) return;
    let o = hit?.object;
    while (o && o.parent !== stage) o = o.parent!;
    const id = [...objs].find(([, v]) => v === o)?.[0] || "";
    if (get().modeling) {
      if (id) get().modeling!.pick(id, 0);
    } else get().select(id);
  }
  function visibleParts() {
    return stockHarness(get().doc)
      ? stage.children
      : stage.children.filter((g) => g !== objs.get("wire"));
  }
  // Edits follow a camera-facing plane. Empty space stays available for orbit.
  function startEdit(e: PointerEvent) {
    const { modeling, tool, selected, doc } = get();
    if (get().preview || tool !== "Select" || e.button !== 0 || editDrag) return;
    const rect = host.getBoundingClientRect(),
      x = e.clientX - rect.left,
      y = e.clientY - rect.top;
    ray.setFromCamera(new T.Vector2((x * 2) / w - 1, 1 - (y * 2) / h), camera);
    const hit = ray.intersectObjects(visibleParts(), true)[0];
    let root = hit?.object;
    while (root && root.parent !== stage) root = root.parent!;
    let id = [...objs].find(([, v]) => v === root)?.[0];
    if (!modeling && (id !== selected || !!driverOf(doc,selected))) return;
    let index = 0;
    if (modeling?.mode === "Vertex") {
      const item = doc.items.find((i) => i.id === selected);
      let distance = 13,
        depth = Infinity;
      item?.mesh?.vertices.forEach((v, j) => {
        const p = objs.get(selected)!.localToWorld(toV(v).multiplyScalar(0.04));
        const [u, t] = project(p),
          d = Math.hypot(x - u, y - t),
          z = p.distanceTo(camera.position);
        if (d < distance - 0.1 || (d <= distance && z < depth)) {
          index = j;
          id = selected;
          distance = d;
          depth = z;
        }
      });
      if (distance === 13) {
        if (id && id !== selected) modeling.pick(id, 0);
        return;
      }
    }
    if (!id) return;
    const obj = objs.get(id)!,
      item = doc.items.find((i) => i.id === id)!;
    if (modeling && !item.mesh) return;
    if (modeling?.mode === "Face")
      index = (hit.object as T.Mesh).geometry.userData.polygons[hit.faceIndex ?? 0];
    const plane = new T.Plane().setFromNormalAndCoplanarPoint(
      camera.getWorldDirection(new T.Vector3()),
      obj.position,
    );
    const initial = ray.ray.intersectPlane(plane, new T.Vector3())!;
    editDrag = { id, index, item, obj, plane, initial, pointer: e.pointerId };
    controls.enabled = false;
    host.setPointerCapture(e.pointerId);
    e.stopImmediatePropagation();
    modeling?.pick(id, index);
  }
  function edit(e: PointerEvent) {
    const d = editDrag,
      { modeling, snap } = get();
    if (!d || d.pointer !== e.pointerId) return;
    const mode = modeling?.mode ?? "Object";
    const rect = host.getBoundingClientRect();
    ray.setFromCamera(
      new T.Vector2(((e.clientX - rect.left) * 2) / w - 1, 1 - ((e.clientY - rect.top) * 2) / h),
      camera,
    );
    const point = ray.ray.intersectPlane(d.plane, new T.Vector3());
    if (!point) return;
    const delta = point.sub(d.initial).multiplyScalar(25);
    if (mode !== "Object")
      delta.applyQuaternion(d.obj.quaternion.clone().invert()).divideScalar(d.item.scale);
    const shift = delta
      .toArray()
      .map((n) => (snap && !e.shiftKey ? Math.round(n / snap) * snap : +n.toFixed(2))) as V3;
    if (!d.result && shift.every((n) => n === 0)) return;
    if (mode === "Object") {
      const pos = toV(d.item.pos).add(toV(shift)).toArray();
      d.obj.position.copy(toV(pos).multiplyScalar(0.04));
      d.result = { ...d.item, pos };
    } else {
      const mesh = d.item.mesh!;
      const data = offsetPoints(mesh, mode === "Face" ? mesh.faces[d.index] : [d.index], shift);
      const solid = d.obj.children[0] as T.Mesh;
      solid.geometry.dispose();
      solid.geometry = meshGeometry(data);
      d.result = { ...d.item, mesh: data };
    }
    request();
  }
  function endEdit(e: PointerEvent) {
    if (!editDrag || editDrag.pointer !== e.pointerId) return;
    const d = editDrag;
    editDrag = undefined;
    controls.enabled = true;
    e.stopImmediatePropagation();
    if (d.result) {
      if (e.type === "pointercancel") {
        if (d.item.mesh) d.obj.userData.data = {};
        sync();
      } else get().update(d.result);
    }
    request();
  }
  function orient(name: string) {
    view = name;
    onView(name);
    const box = new T.Box3();
    if (get().modeling || detailed) {
      box.setFromObject(stage);
      if (!box.isEmpty()) box.getCenter(center);
    }
    controls.target.copy(center);
    camera.position.copy(center).add(toV(angles[name]));
    camera.zoom = get().modeling
      ? T.MathUtils.clamp(
          5.75 / Math.max(1, new T.Box3().setFromObject(stage).getSize(new T.Vector3()).length()),
          0.36,
          3,
        )
      : 1;
    controls.update();
    if (detailed && !box.isEmpty()) {
      // Fit against the actual orthographic viewport, from packages only a
      // few millimetres across to an entire assembly, at any aspect ratio.
      camera.updateMatrixWorld();
      const size = box.applyMatrix4(camera.matrixWorldInverse).getSize(new T.Vector3());
      const zoom = Math.min((camera.right - camera.left) / size.x, (camera.top - camera.bottom) / size.y);
      camera.zoom = T.MathUtils.clamp(zoom * (get().preview ? .85 : .75), controls.minZoom, controls.maxZoom);
    }
    camera.updateProjectionMatrix();
    request();
  }
  function size() {
    w = host.clientWidth;
    h = host.clientHeight;
    if (!w || !h) return;
    const d = Math.min(devicePixelRatio, 2);
    canvas.width = w * d;
    canvas.height = h * d;
    ctx.setTransform(d, 0, 0, d, 0, 0);
    const width = Math.max(homeWidth, (w / h) * 8.85);
    camera.left = -width / 2;
    camera.right = width / 2;
    camera.top = (width * h) / w / 2;
    camera.bottom = -camera.top;
    camera.updateProjectionMatrix();
    gl?.setSize(w, h, false);
    if (detailed && get().preview) orient(view);
    request();
  }
  const observer = new ResizeObserver(size);
  observer.observe(host);
  size();
  sync();
  orient(view);
  controls.addEventListener("change", request);
  const down = (e: PointerEvent) => {
    start = [e.clientX, e.clientY];
  };
  host.addEventListener("pointerdown", down);
  host.addEventListener("pointerup", pick);
  host.addEventListener("pointerdown", startEdit, true);
  host.addEventListener("pointermove", edit);
  host.addEventListener("pointerup", endEdit, true);
  host.addEventListener("pointercancel", endEdit, true);
  return {
    sync,
    request,
    orient,
    retry() {
      for (const [id, g] of objs) if (errors.has(g)) remove(id, g);
      sync();
    },
    drop(x: number, y: number) {
      const rect = host.getBoundingClientRect();
      ray.setFromCamera(
        new T.Vector2(((x - rect.left) * 2) / w - 1, 1 - ((y - rect.top) * 2) / h),
        camera,
      );
      const hit = ray.intersectObjects(visibleParts(), true)[0];
      const location =
        hit?.point ??
        ray.ray.intersectPlane(new T.Plane(new T.Vector3(0, 1, 0), 0), new T.Vector3());
      if (!location) return;
      const step = get().snap || 0.1;
      return location
        .toArray()
        .map((v, i) => (i === 1 ? +(25 * v).toFixed(2) : Math.round((25 * v) / step) * step)) as V3;
    },
    zoom(factor: number) {
      camera.zoom = T.MathUtils.clamp(camera.zoom * factor, controls.minZoom, controls.maxZoom);
      camera.updateProjectionMatrix();
      request();
    },
    destroy() {
      alive = false;
      cancelAnimationFrame(frame);
      observer.disconnect();
      host.removeEventListener("pointerdown", down);
      host.removeEventListener("pointerup", pick);
      host.removeEventListener("pointerdown", startEdit, true);
      host.removeEventListener("pointermove", edit);
      host.removeEventListener("pointerup", endEdit, true);
      host.removeEventListener("pointercancel", endEdit, true);
      objs.forEach((g, id) => remove(id, g));
      leads.children.forEach(child => (child as T.Mesh).geometry.dispose());
      controls.dispose();
      gizmo?.dispose();
      gl?.dispose();
    },
  };
}
export default function Scene(props: Props) {
  const host = useRef<HTMLDivElement>(null),
    world = useRef<ReturnType<typeof setup> | null>(null);
  const [tool, setTool] = useState("Select"),
    [models, setModels] = useState<ModelState>("loading"),
    [zoom, setZoom] = useState(100),
    [view, setView] = useState("Perspective"),
    [labels, setLabels] = useState(true),
    [distance, setDistance] = useState(""),
    [menu, setMenu] = useState("");
  const current = useRef({ ...props, tool, labels });
  current.current = { ...props, tool, labels };
  const selectedPart = props.doc.items.find((i) => i.id === props.selected);
  useEffect(() => {
    world.current = setup(host.current!, () => current.current, setZoom, setView, setDistance, setModels);
    return () => world.current?.destroy();
  }, []);
  useEffect(
    () => world.current?.sync(),
    [
      props.doc.items,
      props.doc.links,
      props.selected,
      tool,
      props.snap,
      props.grid,
      props.modeling?.mode,
      props.modeling?.index,
    ],
  );
  useEffect(() => {
    if (props.modeling) setTool("Select");
  }, [props.modeling?.mode]);
  useEffect(() => world.current?.request(), [props.playing, props.seconds, props.frame, props.mechanics, labels]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLSelectElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.metaKey ||
        e.ctrlKey ||
        props.preview ||
        document.querySelector("dialog")
      )
        return;
      const t = tools.find((t) => t[2] === e.key.toUpperCase());
      if (t && (!props.modeling || props.modeling.mode === "Object")) setTool(t[0]);
      if (e.key === "Escape") {
        setTool("Select");
        setMenu("");
      }
      if (e.key.toLowerCase() === "f") world.current?.orient("Perspective");
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [props.preview, props.modeling?.mode]);
  return (
    <div
      className={"scene " + (props.preview ? "preview" : "")}
      data-model-state={models}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        props.add(e.dataTransfer.getData("text/plain"), world.current?.drop(e.clientX, e.clientY));
      }}
    >
      <div className="stage" ref={host} onPointerDown={() => setMenu("")}>
        <canvas aria-label="3D robotics workbench. Drag the selected part to move, drag the background to orbit, scroll to zoom, right-drag to pan." />
      </div>
      {models === "loading" && <div role="status" className="hint">Loading 3D models…</div>}
      {models === "error" && (
        <button className="hint" style={{pointerEvents:"auto"}} onClick={() => world.current?.retry()}>
          Model unavailable · Retry
        </button>
      )}
      {!props.preview && (
        <>
          {!props.modeling && selectedPart && tool === "Select" && labels && (
            <div className="selection-label" aria-hidden="true">
              {["uno", "pico", "esp", "ic"].includes(selectedPart.kind) ? (
                <Cpu size={14} />
              ) : (
                <Box size={14} />
              )}
              <span>{selectedPart.name}</span>
            </div>
          )}
          <div className="view-menu">
            <button
              className="text-btn"
              aria-expanded={menu === "view"}
              onClick={() => setMenu(menu === "view" ? "" : "view")}
            >
              <Box size={15} />
              {view}
              <ChevronDown size={13} />
            </button>
            {menu === "view" && (
              <div className="pop">
                {Object.keys(angles).map((a) => (
                  <button
                    key={a}
                    onClick={() => {
                      world.current?.orient(a);
                      setMenu("");
                    }}
                  >
                    {a}
                  </button>
                ))}
              </div>
            )}
          </div>
          <div className="scene-tools floating">
            {tools
              .filter(
                ([name]) =>
                  !props.modeling || props.modeling.mode === "Object" || name === "Select",
              )
              .map(([name, Icon, key]) => (
                <button
                  key={name}
                  data-tip={`${name} (${key})`}
                  aria-label={name}
                  aria-pressed={tool === name}
                  className={tool === name ? "chosen" : ""}
                  onClick={() => setTool(name)}
                >
                  <Icon size={18} fill={name === "Select" ? "currentColor" : "none"} />
                </button>
              ))}
            <i />
            <button
              aria-label="Snap to grid"
              aria-pressed={!!props.snap}
              data-tip="Snap to grid"
              className={props.snap ? "accent" : ""}
              onClick={() => props.setSnap(props.snap ? 0 : 5)}
            >
              <Magnet size={18} />
            </button>
            <button
              aria-label="Snap distance"
              className="narrow"
              onClick={() => setMenu(menu === "snap" ? "" : "snap")}
            >
              <ChevronDown size={13} />
            </button>
            <button
              data-tip="Toggle grid"
              aria-label="Toggle grid"
              aria-pressed={props.grid}
              className={props.grid ? "accent" : ""}
              onClick={props.toggleGrid}
            >
              <Grid3X3 size={16} />
            </button>
            {!props.modeling && (
              <button
                aria-pressed={labels}
                aria-label="Selection label"
                data-tip="Selection label"
                className={labels ? "accent" : ""}
                onClick={() => setLabels((v) => !v)}
              >
                <Tag size={16} />
              </button>
            )}
            {menu === "snap" && (
              <div className="pop snap-menu">
                {[0, 1, 5, 10, 25].map((n) => (
                  <button
                    key={n}
                    className={props.snap === n ? "accent" : ""}
                    onClick={() => {
                      props.setSnap(n);
                      setMenu("");
                    }}
                  >
                    {n ? `${n} mm` : "Snap off"}
                  </button>
                ))}
              </div>
            )}
          </div>
          <div className="cube-space">
            <div className="cube">
              {["Front", "Top", "Right", "Left", "Back"].map((face) => (
                <button
                  key={face}
                  aria-label={face + " view"}
                  onClick={() => world.current?.orient(face)}
                >
                  {face}
                </button>
              ))}
            </div>
          </div>
          <svg className="axes" viewBox="0 0 74 70" aria-label="XYZ axes">
            <g strokeWidth="2" strokeLinecap="round">
              <path stroke="#74e6ac" d="M35 41 V16" />
              <path stroke="#f27d99" d="M35 41 l24 11" />
              <path stroke="#72adff" d="M35 41 L14 55" />
            </g>
            <circle fill="#c9d4e6" cx={35} cy={41} r={3} />
            <text fill="#74e6ac" x="31" y="12">
              Y
            </text>
            <text fill="#ff839d" x="62" y="57">
              X
            </text>
            <text fill="#72adff" x="4" y="62">
              Z
            </text>
          </svg>
          <div className="zoom">
            <div className="floating">
              <button aria-label="Zoom out" onClick={() => world.current?.zoom(0.8)}>
                <Minus />
              </button>
              <span>{zoom}%</span>
              <button aria-label="Zoom in" onClick={() => world.current?.zoom(1.25)}>
                <Plus />
              </button>
              <i />
              <button
                aria-label="Fit to view"
                title="Fit to view (F)"
                onClick={() => world.current?.orient("Perspective")}
              >
                <Scan size={16} />
              </button>
            </div>
            <div className="floating">
              <button
                aria-label="Toggle focus mode"
                title={props.focus ? "Exit focus mode" : "Focus mode"}
                aria-pressed={props.focus}
                onClick={props.toggleFocus}
              >
                {props.focus ? <Minimize /> : <Maximize />}
              </button>
            </div>
          </div>
          {tool === "Measure" && (
            <div className="hint">{distance || "Choose two points to measure"} · Esc to exit</div>
          )}
          {!props.doc.items.length && (
            <div className="hint">Add a component from the library to start building</div>
          )}
        </>
      )}
    </div>
  );
}
