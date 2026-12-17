import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';

const $ = id => document.getElementById(id);
const {models:kit,drafts} = JSON.parse($('models').textContent);
let models = kit;
let archive;
let results = [];
const pageSize = 100;
let currentPage = 0;

const groups = {
  microcontrollers: 'Controllers', microcontroller: 'Controllers',
  prototyping: 'Prototyping', LEDs: 'Electronics', Resistors: 'Electronics',
  Capacitors: 'Electronics', Switches: 'Electronics', 'Voltage regulators': 'Electronics',
  actuator: 'Robotics', mechanical: 'Robotics', sensor: 'Robotics', 'motor-drivers': 'Robotics',
};
const group = model => groups[model.category] || model.category;
const order = [...new Set([...Object.values(groups), 'Integrated circuits', 'Assemblies', ...models.map(group)])];
models.sort((a,b) => order.indexOf(group(a)) - order.indexOf(group(b)) || a.name.localeCompare(b.name));
const gl = $('gl');
const overlay = $('overlay');
const ink = overlay.getContext('2d');
const scene = new THREE.Scene();
const camera = new THREE.OrthographicCamera(-1,1,1,-1,0.01,10000);
const loader = new GLTFLoader();
let renderer, controls, object, box, source, selected;
let width = 1, height = 1, angle = 'iso', showPins = false;
let screenPins = [], hovered, framePending = false;

function initViewport() {
  renderer = new THREE.WebGLRenderer({canvas: gl, alpha: true, antialias: true});
  const studio = new RoomEnvironment();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(studio, 0, .1, 100, {size:128}).texture;
  scene.environmentIntensity = 0.53;
  pmrem.dispose();
  studio.dispose();
  scene.add(new THREE.HemisphereLight(0xfffaff,0xa2a6e4,.8));
  const key = new THREE.DirectionalLight(0xfff3eb,1.25);
  key.position.set(-2,4,3);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0xb9d3ff,1.15);
  rim.position.set(2,1,-2);
  scene.add(rim);
  controls = new OrbitControls(camera, gl);
  controls.minZoom = .15;
  controls.maxZoom = 60;
  controls.zoomToCursor = true;
  controls.addEventListener('change', draw);
  controls.addEventListener('start', () => { hovered = null; markAngle(''); draw(); });
  new ResizeObserver(resize).observe($('view'));
  resize();
}

function resize() {
  width = Math.max(1, gl.clientWidth);
  height = Math.max(1, gl.clientHeight);
  const ratio = Math.min(window.devicePixelRatio, 2);
  renderer.setPixelRatio(ratio);
  renderer.setSize(width, height, false);
  overlay.width = width * ratio;
  overlay.height = height * ratio;
  ink.setTransform(ratio,0,0,ratio,0,0);
  if (object) frame(angle);
}

const angles = { iso: [.48,.98,.87], front: [0,0,1], top: [0,1,0.00001], bottom: [0,-1,0.00001] };
function markAngle(value) {
  for (const button of document.querySelectorAll('[data-angle]')) {
    button.setAttribute('aria-pressed', button.dataset.angle === value);
  }
}

function frame(preset) {
  if (!object) return;
  angle = preset;
  markAngle(angle);
  hovered = null;
  const center = box.getCenter(new THREE.Vector3());
  const extent = box.getSize(new THREE.Vector3());
  controls.target.copy(center);
  camera.position.set(...angles[angle]).normalize().multiplyScalar(extent.length()*2).add(center);
  camera.lookAt(center);
  camera.zoom = 1;
  controls.update();
  camera.updateMatrixWorld();
  // Project the box onto the camera axes for stable framing of long, thin parts.
  const span = axis => {
    const v = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, axis);
    return Math.abs(v.x)*extent.x + Math.abs(v.y)*extent.y + Math.abs(v.z)*extent.z;
  };
  const scale = Math.max(span(0)/(width * .80), span(1)/(height * .85));
  camera.right = scale * width/2;
  camera.left = -camera.right;
  camera.top = scale * height/2;
  camera.bottom = -camera.top;
  camera.updateProjectionMatrix();
  draw();
}

function draw() {
  if (framePending || !renderer) return;
  framePending = true;
  requestAnimationFrame(() => {
    framePending = false;
    renderer.render(scene,camera);
    drawPins();
  });
}

function drawPins() {
  ink.clearRect(0,0,width,height);
  $('tip').hidden = true;
  screenPins = [];
  if (!object || !showPins) return;
  const point = new THREE.Vector3();
  for (const pin of selected.pins) {
    // Blender authoring coordinates are Z up in millimetres, glTF is Y up.
    const [x,y,z] = pin.position;
    point.set(x,z,-y).project(camera);
    if (Math.abs(point.x)>1 || Math.abs(point.y)>1 || Math.abs(point.z)>1) continue;
    const u = (point.x+1)*width/2;
    const v = (1-point.y)*height/2;
    const active = hovered === pin;
    screenPins.push({u,v,pin});
    ink.beginPath();
    ink.arc(u,v,active ? 6 : selected.pins.length>100 ? 2.7 : 4,0,Math.PI*2);
    ink.fillStyle = active ? '#fff' : '#78f3de';
    ink.strokeStyle = '#152c37';
    ink.lineWidth = 1.4;
    ink.fill();
    ink.stroke();
    if (active) {
      const tip = $('tip');
      tip.textContent = [pin.id, pin.label, pin.kind, pin.group].filter(Boolean).join(' · ') +
        '\n' + pin.position.map(n=>+n.toFixed(3)).join(', ') + ' mm';
      tip.hidden = false;
      tip.style.left = Math.max(2,Math.min(u+12,width-tip.offsetWidth-2))+'px';
      tip.style.top = Math.max(2,v-tip.offsetHeight-8)+'px';
    }
  }
}

function highlight(event) {
  let radius = 14, next = null;
  for (const {u,v,pin} of screenPins) {
    const d = Math.hypot(event.offsetX-u,event.offsetY-v);
    if (d < radius) {radius=d; next=pin;}
  }
  if (next !== hovered) {hovered = next; drawPins();}
}
gl.addEventListener('pointermove', highlight);
gl.addEventListener('pointerdown', highlight);
gl.addEventListener('pointerleave', () => { hovered=null; drawPins(); });

function release(root) {
  if (!root) return;
  scene.remove(root);
  root.traverse(node => {
    if (!node.isMesh) return;
    node.geometry.dispose();
    for (const material of [node.material].flat()) {
      for (const value of Object.values(material)) if (value?.isTexture) value.dispose();
      material.dispose();
    }
  });
}

function setStatus(text) {
  $('message').textContent = text;
  $('message').hidden = !text;
}

function notes(open) {
  $('notes').hidden = !open;
  $('info').setAttribute('aria-expanded', open);
}

async function readModel(model) {
  const chunk = model.zip
    ? archive.slice(model.zip[0], model.zip[0]+model.zip[1])
    : new Blob([Uint8Array.from(atob(model.glb), ch => ch.charCodeAt(0))]);
  const stream = chunk.stream().pipeThrough(new DecompressionStream(model.zip ? 'deflate-raw' : 'gzip'));
  const bytes = await new Response(stream).arrayBuffer();
  if (model.zip) {
    const size = new DataView(bytes).getUint32(12,true);
    const doc = JSON.parse(new TextDecoder().decode(new Uint8Array(bytes,20,size)));
    const {extras,name} = doc.nodes[0];
    if (name !== model.name || extras.stage !== 'draft') throw Error('Unexpected archive entry');
    model.pins = extras.pins;
    model.source = extras.source;
    model.notes = extras.package + '. Height and leads are estimates. Check the datasheet before use.';
    model.attribution = doc.asset.copyright;
  }
  return bytes;
}

function showLibrary() {
  const useDrafts = models === kit;
  models = useDrafts ? drafts.rows.map(([name,family,start,count])=>({
    id:name, name, category:family, zip:[start,count], pins:[]
  })).sort((a,b)=>a.category.localeCompare(b.category) || a.name.localeCompare(b.name)) : kit;
  $('section').textContent = useDrafts ? 'Package drafts' : 'Components';
  $('switch').textContent = useDrafts ? 'Back to starter kit' : 'Browse package drafts';
  $('query').value = '';
  list();
  select(useDrafts ? models[0] : kit.find(m=>m.id==='uno-r3') || kit[0]);
}

if (drafts?.rows.length) {
  $('switcher').hidden = false;
  $('switch').textContent = 'Load draft ZIP';
  $('switch').onclick = () => archive ? showLibrary() : $('archive').click();
  $('archive').onchange = async event => {
    const file = event.target.files[0];
    if (!file) return;
    event.target.value = '';
    $('switch').disabled = true;
    $('problem').textContent = 'Checking archive…';
    try {
      // Only accept the exact local archive shipped alongside this viewer.
      if (file.size !== drafts.size) throw Error('Incorrect file size');
      const digest = await crypto.subtle.digest('SHA-256', await file.arrayBuffer());
      const hash = Array.from(new Uint8Array(digest), b=>b.toString(16).padStart(2,'0')).join('');
      if (hash !== drafts.sha256) throw Error('Unknown archive');
      archive = file;
      $('problem').textContent = '';
      showLibrary();
    } catch {
      $('problem').textContent = 'Choose robosim-drafts.zip from the same release.';
    } finally { $('switch').disabled = false; }
  };
}

let generation = 0;
async function select(model) {
  const current = ++generation;
  selected = model;
  document.body.classList.remove('open');
  notes(false);
  $('title').textContent = model.name;
  $('type').textContent = model.zip ? model.category+' · Unverified draft' : 'Model review';
  $('number').textContent = (models.indexOf(model)+1)+' / '+models.length;
  $('note').textContent = [model.notes, model.attribution, model.license].filter(Boolean).join(' ');
  $('source').textContent = model.source || '';
  $('total').textContent = model.pins.length || '—';
  $('dims').textContent = $('faces').textContent = '—';
  $('download').disabled = $('pins').disabled = true;
  $('pins').setAttribute('aria-pressed', false);
  showPins = false;
  hovered = null;
  release(object);
  object = null;
  draw();
  for (const button of $('catalog').querySelectorAll('button')) {
    if (button.dataset.id === model.id) {
      button.setAttribute('aria-current','true');
      button.scrollIntoView({block:'nearest'});
    } else button.removeAttribute('aria-current');
  }
  setStatus('Loading geometry…');
  try {
    const bytes = await readModel(model);
    if (current !== generation) return;
    if (model.zip) {
      $('total').textContent = model.pins.length;
      $('source').textContent = model.source;
      $('note').textContent = model.notes + ' ' + model.attribution;
    }
    source = bytes;
    $('download').disabled = false;
    if (!renderer) {
      setStatus('WebGL 2 is unavailable. You can still export this GLB.');
      return;
    }
    const {scene:root} = await loader.parseAsync(bytes, '');
    if (current !== generation) {release(root); return;}
    object = root;
    object.scale.multiplyScalar(1000);
    scene.add(object);
    box = new THREE.Box3().setFromObject(object,true);
    const size = box.getSize(new THREE.Vector3());
    $('dims').textContent = [size.x,size.z,size.y].map(n=>+n.toFixed(2)).join(' × ')+' mm';
    let faces = 0;
    object.traverse(node => {
      if (node.isMesh) faces += (node.geometry.index || node.geometry.attributes.position).count/3;
    });
    $('faces').textContent = faces.toLocaleString('en-US');
    $('pins').disabled = !model.pins.length;
    frame('iso');
    setStatus('');
  } catch (error) {
    if (current === generation) setStatus('Unable to load this model. Open the file in a current WebGL 2 browser.');
    console.error(error);
  }
}

function list(page=0) {
  currentPage = page;
  const words = $('query').value.toLowerCase().trim().split(/\s+/);
  results = models.filter(m => {
    const index = [m.name,m.id,m.mpn,m.category,group(m),m.manufacturer,m.function,m.processor].join(' ').toLowerCase();
    return words.every(word => index.includes(word));
  });
  $('count').textContent = results.length;
  const matches = results.slice(page*pageSize,(page+1)*pageSize);
  $('catalog').scrollTop = 0;
  $('catalog').replaceChildren();
  let heading;
  for (const m of matches) {
    if (heading !== group(m)) {
      heading = group(m);
      const h = document.createElement('h3');
      h.textContent = heading;
      $('catalog').append(h);
    }
    const button = document.createElement('button');
    button.textContent = m.name;
    button.dataset.id = m.id;
    if (m === selected) button.setAttribute('aria-current','true');
    button.onclick = () => select(m);
    $('catalog').append(button);
  }
  if (results.length > pageSize) {
    const bar = document.createElement('div');
    bar.className = 'pager';
    for (const [text,offset] of [['Previous',-1],['Next',1]]) {
      const btn = document.createElement('button');
      btn.textContent = text;
      btn.disabled = page+offset<0 || (page+offset)*pageSize>=results.length;
      btn.onclick = () => list(page+offset);
      bar.append(btn);
    }
    $('catalog').append(bar);
  }
  if (!matches.length) {
    const p = document.createElement('p');
    p.textContent = 'No matching models';
    $('catalog').append(p);
  }
}

function step(by) {
  if (!results.length) return;
  const i = results.indexOf(selected);
  const index = i<0 ? 0 : (i+by+results.length)%results.length;
  const page = Math.floor(index/pageSize);
  if (page !== currentPage) list(page);
  select(results[index]);
}
function zoom(factor) {
  if (!controls || !object) return;
  camera.zoom = THREE.MathUtils.clamp(camera.zoom*factor, controls.minZoom, controls.maxZoom);
  camera.updateProjectionMatrix();
  draw();
}
$('prev').onclick = () => step(-1);
$('next').onclick = () => step(1);
$('info').onclick = () => notes($('notes').hidden);
$('query').oninput = () => list();
$('menu').onclick = () => document.body.classList.add('open');
$('dismiss').onclick = () => document.body.classList.remove('open');
$('in').onclick = () => zoom(1.3);
$('out').onclick = () => zoom(1/1.3);
$('fit').onclick = () => frame('iso');
$('pins').onclick = () => {
  showPins = !showPins;
  $('pins').setAttribute('aria-pressed',showPins);
  drawPins();
};
$('download').onclick = () => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([source], {type: 'model/gltf-binary'}));
  a.download = selected.id+'.glb';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
};
for (const button of document.querySelectorAll('[data-angle]')) button.onclick = () => frame(button.dataset.angle);
document.addEventListener('keydown', event => {
  if (event.ctrlKey || event.metaKey || event.altKey) return;
  if (event.key === 'Escape') {
    notes(false);
    document.body.classList.remove('open');
    $('query').blur();
  }
  if (event.target === $('query')) {
    if (event.key === 'Enter') $('catalog').querySelector('button')?.click();
    return;
  }
  if (event.key === '/') {
    event.preventDefault();
    if (matchMedia('(max-width:760px)').matches) document.body.classList.add('open');
    $('query').focus();
  }
  if (event.key.toLowerCase() === 'f') frame('iso');
  if (event.key === 'ArrowLeft') step(-1);
  if (event.key === 'ArrowRight') step(1);
});

try { initViewport(); }
catch (error) { renderer = null; console.error(error); }
list();
select(models.find(m=>m.id === 'uno-r3') || models[0]);
