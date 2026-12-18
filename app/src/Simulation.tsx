import { useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState } from "react";
import { Box, Navigation, ScanLine, Camera, Grid2x2Plus, Download, Trash2 } from "lucide-react";
import type { Project, Player } from "./lab";
import type { SignalFrame, LogFn } from "./live";
import { CameraView, MapView } from "./learning/MapView";
import { TrainingPanel } from "./learning/TrainingPanel";
import {
  barriers,
  settings,
  METRES,
  pathfind,
  starts,
  pickup,
  delivery,
  protectedCells,
  shelves,
  type Settings,
} from "./learning/floor";
import { Trainer } from "./learning/training";
import {
  advance,
  cast, RADIUS,
  createWorld,
  metricsCsv,
  wheelInputs,
  type Drivetrain,
  type Milestone,
  type World,
} from "./learning/warehouse";
import "./learning/navigation.css";

type Props = {
  seconds: number;
  player: Player;
  lab: boolean;
  start: () => void;
  pause: () => void;
  reset: () => void;
  doc: Project;
  save: (doc: Project) => void;
  frame: SignalFrame;
  mechanics?: Drivetrain;
  log: LogFn;
  onProgress: (milestone: Milestone) => void;
  onRange?: (metres: number) => void;
};

const labels: Record<Milestone, string> = {
  pickup: "Package collected",
  delivery: "Package delivered",
  fleet: "Two rovers completed deliveries",
  trained: "Learned policy completed the route",
};

function exportMetrics(world: World) {
  const url = URL.createObjectURL(new Blob([metricsCsv(world)], { type: "text/csv" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = "warehouse-metrics.csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function Simulation({
  seconds,
  player,
  lab,
  start,
  pause,
  reset,
  doc,
  save,
  frame,
  mechanics,
  log,
  onProgress,
  onRange,
}: Props) {
  const [rays, setRays] = useState(true),
    [cam, setCam] = useState(true),
    [path, setPath] = useState(true);
  const [edit, setEdit] = useState(false);
  const [trainingRevision, clearTrainer] = useReducer((n) => n + 1, 0);
  const [trainingFrame, refresh] = useReducer((n) => n + 1, 0);
  const [, draw] = useReducer((n) => n + 1, 0);
  const config = useMemo(() => settings(doc.warehouse), [doc.warehouse]);
  const update = (patch: Partial<Settings>) =>
    save({ ...doc, warehouse: settings({ ...config, ...patch }) });
  const live = player === "running";
  const rangeHandler=useRef(onRange);
  rangeHandler.current=onRange;
  useEffect(()=>()=>{rangeHandler.current?.(0)},[]);
  const editing = edit && !live;
  useEffect(() => {
    if (live) setEdit(false);
  }, [live]);

  // Keep the simulation and training data when unrelated project fields change.
  const mapKey = config.environment + "/" + config.obstacles.join(",");
  const walls = useMemo(() => barriers(config), [mapKey]);
  const possible = useMemo(
    () => !!pathfind(starts[0], pickup, walls).length && !!pathfind(pickup, delivery, walls).length,
    [walls],
  );
  const trainer = useMemo(
    () => new Trainer(walls, config.snapshot),
    [walls, config.snapshot, trainingRevision],
  );
  const result = useMemo(() => trainer.evaluate(), [trainer, trainingFrame]);
  const [test, setTest] = useState<{ walls: Set<number>; route: number[] }>();
  const policy = test?.walls === walls ? test.route : undefined;
  const control = policy ? "policy" : (config.drive ?? "planner");
  const count = control === "planner" && lab ? config.robots : 1;
  const { axles, left, right } = wheelInputs(doc, frame, mechanics);

  // One fixed-step world per course and controller. Guard repeated effects and
  // reset the integrator on a backwards jump of the lab clock.
  const run = useMemo(
    () => ({
      world: createWorld(walls, count, control, policy),
      previous: seconds,
      sent: new Set<Milestone>(),
      range: -1,
    }),
    [walls, count, control, policy],
  );
  useLayoutEffect(() => {
    const dt = seconds - run.previous;
    run.previous = seconds;
    if (dt < 0 || (player === "ready" && run.world.tick > 0)) {
      run.world = createWorld(walls, count, control, policy);
      run.sent.clear();
      draw();
    } else if (dt > 0 && !run.world.complete && !editing) {
      const events = advance(run.world, dt, left, right);
      for (const event of events) {
        if (run.sent.has(event)) continue;
        run.sent.add(event);
        onProgress(event);
        log(labels[event], "ok");
      }
      if (events.has("trained") && live) pause();
      draw();
    }
    const rover = run.world.robots[0];
    const metres = Math.max(0,cast(run.world, rover, rover.yaw).range-RADIUS) * METRES;
    if (run.range !== metres) {
      run.range = metres;
      onRange?.(metres);
    }
  }, [
    run,
    seconds,
    player,
    editing,
    left,
    right,
    walls,
    count,
    control,
    policy,
    live,
    onProgress,
    log,
    pause,
    onRange,
  ]);

  function toggle(cell: number) {
    if (protectedCells.has(cell) || (config.environment === "Warehouse" && shelves.has(cell))) return;
    const cells = config.obstacles;
    setTest(undefined);
    update({
      obstacles: cells.includes(cell) ? cells.filter((c) => c !== cell) : [...cells, cell],
      snapshot: undefined,
    });
  }
  function evaluate(route: number[]) {
    reset();
    setEdit(false);
    setTest({ walls, route: [...route] });
    setPath(true);
  }
  const world = run.world,
    rover = world.robots[0];
  const delivered = world.robots.reduce((n, r) => n + r.delivered, 0);
  const range = Math.max(0,cast(world, rover, rover.yaw).range-RADIUS) * METRES;
  const motorStatus = !axles.length
    ? "Add a motor in Build. Use one for a shared axle or two for steering."
    : axles
        .map(({ name, source, volts, rpm }, index) => {
          const axle = axles.length === 1 ? "Shared axle" : index ? "Right" : "Left";
          return `${axle} · ${name} · ${source === "manual" ? "manual" : volts.toFixed(2) + " V"} · ${rpm.toFixed(0)} rpm`;
        })
        .join("    ");
  const status = editing
    ? "Select a cell to add or remove a barrier. Blue dots mark protected starts. Course edits reset training."
    : world.complete
      ? "Policy delivered the parcel. Reset to replay."
      : control === "motors"
        ? motorStatus
        : control === "policy"
          ? live
            ? "Testing the learned route"
            : "Learned route loaded. Press Run to test."
          : world.robots.every((r) => r.waiting)
            ? "No route available. Check the barriers and fleet size."
            : !possible
              ? "Rover 1 cannot reach both stations. Edit the course to open a route."
              : `${count === 1 ? "1 rover" : count + " rovers"} · Collect the amber box and deliver it to the green station.`;
  const metrics = [
    ["Speed", rover.speed.toFixed(2) + " m/s"],
    ["Distance", rover.travelled.toFixed(2) + " m"],
    ["Front range", range.toFixed(2) + " m"],
    ["Contacts", String(rover.collisions)],
    ["Payload", rover.carrying ? "1 box" : "Empty"],
    [count === 1 ? "Delivered" : "Fleet delivered", String(delivered)],
  ];
  return (
    <div className="sim-mode navigation-lab">
      <div className="sim-main">
        <div className="work-title">
          <Box />
          <select
            aria-label="Environment"
            value={config.environment}
            onChange={(e) => {
              setTest(undefined);
              update({
                environment: e.target.value as Settings["environment"],
                obstacles: [],
                snapshot: undefined,
              });
            }}
          >
            <option>Warehouse</option>
            <option>Open floor</option>
          </select>
          <select
            aria-label="Rover controller"
            value={control}
            onChange={(e) => {
              if (e.target.value === "policy") {
                if (result) evaluate(result);
              } else {
                setTest(undefined);
                update({ drive: e.target.value as Settings["drive"] });
              }
            }}
          >
            <option value="planner">{lab ? "A* fleet" : "A* navigation"}</option>
            <option value="motors">Motor drive</option>
            {(result || policy) && <option value="policy">Learned policy</option>}
          </select>
          <div className="spacer" />
          <button
            className={"outline" + (editing ? " editing" : "")}
            aria-pressed={editing}
            aria-label="Edit obstacles"
            onClick={() => {
              if (live) pause();
              setEdit(!editing);
            }}
          >
            <Grid2x2Plus size={15} />
            {editing ? "Done" : "Obstacles"}
          </button>
          {(
            [
              [rays, setRays, ScanLine, "LiDAR"],
              [path, setPath, Navigation, "Pathfinding"],
              [cam, setCam, Camera, "Onboard camera"],
            ] as const
          ).map(([on, set, Icon, title]) => (
            <button
              key={title}
              className={"icon " + (on ? "accent" : "")}
              aria-label={title}
              title={title}
              aria-pressed={on}
              onClick={() => set(!on)}
            >
              <Icon />
            </button>
          ))}
        </div>
        <div className="course-note">
          <span>{status}</span>
          {editing && !!config.obstacles.length && (
            <button
              className="link"
              onClick={() => {
                setTest(undefined);
                update({ obstacles: [], snapshot: undefined });
              }}
            >
              <Trash2 size={14} /> Clear
            </button>
          )}
          {!editing && !live && !world.complete && (
            <button className="link" onClick={start}>
              {player === "ready" ? "Run" : "Resume"}
            </button>
          )}
        </div>
        <div className="warehouse">
          <MapView
            world={world}
            config={config}
            edit={editing}
            rays={rays && !editing}
            paths={path}
            toggle={toggle}
          />
          {cam && !editing && <CameraView world={world} live={live} />}
        </div>
        <div className="metrics">
          {metrics.map(([k, v]) => (
            <div key={k}>
              {k}
              <strong>{v}</strong>
            </div>
          ))}
          <button
            className="icon"
            aria-label="Download rover metrics"
            title="Download rover metrics as CSV"
            onClick={() => exportMetrics(world)}
          >
            <Download size={16} />
          </button>
        </div>
      </div>
      {lab && (
        <TrainingPanel
          config={config}
          update={update}
          trainer={trainer}
          result={result}
          evaluate={evaluate}
          clear={() => {
            setTest(undefined);
            if (config.snapshot) update({ snapshot: undefined });
            clearTrainer();
          }}
          pause={pause}
          live={live}
          possible={possible}
          refresh={refresh}
        />
      )}
    </div>
  );
}
