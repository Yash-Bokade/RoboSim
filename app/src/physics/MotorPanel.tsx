import { Axis3D, Crosshair, Link2Off, RotateCcw } from "lucide-react";
import type { Item, Project } from "../lab";
import type { V3 } from "../models";
import {
  attach, canAttach, clamp, detach, driveOf, driverOf, gravityOf, isMotor, normalizeMechanics,
  radians, type Drive,
} from "./shaft";
import { speedRPM, type Mechanics, type Reading } from "./motion";
import "./motor.css";

type Props = {
  doc: Project;
  item: Item;
  save: (p: Project) => void;
  select: (id: string) => void;
  mechanics: Mechanics;
};

function field(label: string, value: number, update: (value: number) => void,
  min = -10000, max = 10000, step = .1) {
  const display = String(+value.toFixed(4));
  return <input key={display} type="number" aria-label={label} defaultValue={display}
    min={min} max={max} step={step}
    onFocus={e => e.target.select()}
    onKeyDown={e => { if (e.key === "Enter") e.currentTarget.blur(); }}
    onBlur={e => {
      const v = e.target.valueAsNumber;
      if (Number.isFinite(v) && v !== Number(display)) {
        e.target.value = String(clamp(v, min, max));
        update(clamp(v,min,max));
      } else e.target.value = display;
    }} />;
}

function telemetry(r: Reading) {
  const { shaft: s, pose } = r;
  return (
    <div className="shaft-telemetry">
      <dl>
        <div><dt>Speed</dt><dd>{speedRPM(r.omega).toFixed(1)} rpm</dd></div>
        <div><dt>Angle</dt><dd>{(r.angle / radians).toFixed(1)}°</dd></div>
        <div><dt>Drive · mN·m</dt><dd>{(1000 * r.torque).toFixed(2)}</dd></div>
        <div><dt>Gravity · mN·m</dt><dd>{(1000 * r.gravity).toFixed(2)}</dd></div>
      </dl>
      {s.drive.loadId && <>
        <div title="Center of mass in world coordinates (mm)">
          <Crosshair size={13}/> COM {pose.center.toArray().map(v => +v.toFixed(1)).join(", ")} mm
        </div>
        <div title="Total moment of inertia about the shaft, including rotor">
          I = {s.inertia.toPrecision(3)} kg·m²
        </div>
      </>}
    </div>
  );
}

export function MotorPanel({doc, item, save, select, mechanics}: Props) {
  const driver = driverOf(doc,item.id);
  const motor = driver ?? (isMotor(item) ? item : undefined);
  function mount(motorId: string, loadId: string) {
    const base = detach(doc,motorId);
    save(loadId ? attach(base, motorId, loadId) : base);
    select(motorId);
  }
  function addDrive(kind: "motor" | "servo") {
    const id = kind + "_" + crypto.getRandomValues(new Uint32Array(1))[0].toString(16);
    const fresh: Item = {
      id, kind, name: kind === "motor" ? "DC Motor" : "Servo Motor",
      pos: item.pos, rot: [0,0,0], scale: 1,
    };
    const assembled = attach({...doc, items:[...doc.items,fresh]}, id, item.id);
    const load = assembled.items.find(i => i.id === item.id)!;
    const pos = item.pos.map((n,i) => 2*n - load.pos[i]) as V3;
    save(normalizeMechanics({...assembled,items: assembled.items.map(i => i.id === id ? {...i,pos} : i)}));
    select(id);
  }
  if (!motor) {
    const candidates = doc.items.filter(i => isMotor(i) && !i.motor?.loadId && canAttach(doc,i,item));
    return <div className="shaft-ui">
      {candidates.length > 0 &&
        <select aria-label="Attach to motor" value="" onChange={e => mount(e.target.value, item.id)}>
          <option value="" disabled>Choose a free shaft…</option>
          {candidates.map(m => <option value={m.id} key={m.id}>{m.name}</option>)}
        </select>
      }
      <div className="shaft-row">
        <button className="outline" onClick={() => addDrive("motor")}>+ DC motor</button>
        <button className="outline" onClick={() => addDrive("servo")}>+ Servo</button>
      </div>
      <p>Add a motor here or choose one in the scene. Use the motor inspector to set mass, axis and motion.</p>
    </div>;
  }
  const d = driveOf(motor);
  const reading = mechanics.shafts.get(motor.id);
  const load = doc.items.find(i => i.id === d.loadId);
  const candidates = doc.items.filter(i => i === load || canAttach(doc,motor,i));
  const patch = (change: Partial<Drive>) => save(normalizeMechanics({...doc,
    items: doc.items.map(i => i.id === motor.id ? {...i,motor:{...d,...change}} : i),
  }));
  const vector = (label: string, key: "pivot" | "axis" | "offset" | "orientation" | "com", unit: string) =>
    <div className="transform-set">
      <div>{label}<span>{unit}</span></div>
      <div className="coords">
        {["X","Y","Z"].map((name,i) =>
          <label key={name}>
            <span>{name}</span>
            {field(label+" "+name,d[key][i],v => {
              const vec = [...d[key]] as V3;
              vec[i] = v;
              patch({[key]:vec});
            })}
          </label>
        )}
      </div>
    </div>;
  const dc = d.profile === "dc";
  const limit = dc ? 100 : d.profile === "servo" ? 90 : 36000;
  const manual = d.source === "manual";
  const value = dc ? d.power : d.target;
  const change = (v:number) => patch(dc ? {power:v} : {target:v});
  const title = dc ? "Power (%)" : "Target (°)";
  return <div className="shaft-ui">
    {driver ? <button className="outline" onClick={() => select(motor.id)}>
      <Axis3D size={14}/> Mounted on {motor.name}
    </button> :
      <label>Load
        <select aria-label="Attach load" value={d.loadId ?? ""}
          onChange={e => mount(motor.id,e.target.value)}>
          <option value="">Free shaft</option>
          {candidates.map(i => <option key={i.id} value={i.id}>{i.name}</option>)}
        </select>
      </label>}
    {load && <div className="shaft-row">
      <button className="link" onClick={() => select(driver ? motor.id : load.id)}>
        {driver ? "Select drive" : "Inspect load"}
      </button>
      <button className="link" onClick={() => save(detach(doc,motor.id))}>
        <Link2Off size={13}/> Detach
      </button>
    </div>}
    {!load && !candidates.length && <p>Add another part or import an OBJ, STL or GLB as a shaft load.</p>}
    <div className="shaft-row">
      <select aria-label="Motor profile" value={d.profile} onChange={e => {
        const profile = e.target.value as Drive["profile"];
        patch({profile, rpm:profile === "servo" ? 50 : 200, torque:profile === "servo" ? .176 : .12});
      }}>
        <option value="dc">DC</option><option value="servo">Servo</option><option value="stepper">Stepper</option>
      </select>
      <select aria-label="Drive source" value={d.source}
        onChange={e => patch({source:e.target.value as Drive["source"]})}>
        <option value="manual">Manual</option><option value="circuit">Circuit</option>
      </select>
    </div>
    {manual ? <>
      <label>{title} {field(title,value,change,-limit,limit,dc ? 1 : .1)}</label>
      <div className="shaft-row">
        <input aria-label={dc ? "DC throttle" : "Command angle"} type="range"
          min={-Math.min(limit,360)} max={Math.min(limit,360)}
          step={d.profile === "stepper" ? 1.8 : 1} value={value} onChange={e => change(e.target.valueAsNumber)}/>
        <button className="link" onClick={() => change(0)}>{dc ? "Coast" : "Zero"}</button>
      </div>
    </> : <p>
      {(reading?.voltage ?? 0).toFixed(2)} V · {dc ? "±6 V full speed" : "0–5 V sets ±90°, zero releases"}
    </p>}
    {reading && telemetry(reading)}
    {load && <label>Load mass (g) {field("Load mass (g)",d.mass,mass => patch({mass}),.01,100000,1)}</label>}
    <label>Gravity (m/s²) {field("Gravity (m/s²)",gravityOf(doc),gravity => save({...doc,gravity}),0,100,.01)}</label>
    <div className="shaft-row">
      {([["Zero g",0],["Moon",1.62],["Earth",9.81]] as const).map(([name,g]) =>
        <button className="outline" key={name} aria-pressed={gravityOf(doc) === g}
          onClick={() => save({...doc,gravity:g})}>{name}</button>)}
    </div>
    {load && <>
      {vector("Load offset","offset","mm")}
      <p>Move the load off axis to create a gravity moment. The gold marker tracks its center of mass.</p>
    </>}
    <details>
      <summary>Motor &amp; shaft settings</summary>
      <label>Stall torque (N·m) {field("Stall torque (N·m)",d.torque,torque => patch({torque}),0,100,.01)}</label>
      <label>Free speed (rpm) {field("Free speed (rpm)",d.rpm,rpm => patch({rpm}),1,10000,1)}</label>
      <label>Damping (mN·m·s) {field("Damping (mN·m·s)",d.damping,damping => patch({damping}),0,1000,.01)}</label>
      {vector("Shaft pivot","pivot","mm")}
      {vector("Shaft axis","axis","vector")}
      {load && <>
        {vector("Load rotation","orientation","deg")}
        {vector("COM shift","com","mm")}
        <button className="link" onClick={() => patch({com:[0,0,0]})}>
          <RotateCcw size={12}/> Reset centroid
        </button>
        <p>Mass model · {reading?.shaft.massModel}. Offsets use housing axes. COM shift uses local load axes.</p>
      </>}
      <p>Gravity applies to every fixed shaft in this project. The stepper moves in 1.8° increments.</p>
    </details>
  </div>;
}
