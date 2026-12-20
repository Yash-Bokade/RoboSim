import { makeProject } from "../templates";
import type { Project } from "../lab";
import { assemblies } from "./assemblies";
import { electronics } from "./electronics";
import { machines } from "./machines";
import { navigation } from "./navigation";
import type { Example } from "./types";

const lab:Example[]=[
  {id:"warehouse",title:"Warehouse Rover",category:"Robotics",mode:"Build",image:"/parts/rover.webp",summary:"Inspect a complete chassis with a breadboard and range sensor.",goal:"Open Simulate, press Run and follow the planner from the pickup to the loading bay.",create:()=>makeProject(0)},
  {id:"pendulum",title:"Motor pendulum",category:"Mechanics",mode:"Build",focus:"motor",image:"/parts/motor.webp",summary:"Measure the swing of an eccentric weight on an unpowered shaft.",goal:"Press Run and watch gravity move the weight. Compare the oscillation period at lower gravity.",create:()=>makeProject(3)},
  {id:"drive",title:"Wired drive",category:"Circuits",mode:"Build",focus:"motor",image:"/hardware/tb6612fng.webp",summary:"Trace a pulsed motor enable signal from D13 to a dual H-bridge.",goal:"Run the sketch, then change the delays in Code and watch the wheel coast between pulses.",create:()=>makeProject(4)},
  {id:"stop",title:"Obstacle stop",category:"Robotics",mode:"Simulate",image:"/hardware/hc-sr04.webp",summary:"Program a differential drive to slow down near an obstacle.",goal:"Press Run and measure the stopping distance. Change the 20 cm threshold in Code and test it again.",create:()=>makeProject(5)},
];

// Mix disciplines on the first screen. Filtering preserves each series' teaching order.
export const subjects=["Robotics","Circuits","Mechanics","Navigation","CAD","PCB","Programming"] as const;
const library=[...assemblies,...electronics,...machines,...navigation,...lab];
const series=subjects.map(s=>library.filter(e=>e.category===s));
export const examples:Example[]=Array.from({length:Math.max(...series.map(s=>s.length))},(_,n)=>series.flatMap(s=>s.slice(n,n+1))).flat();
export const exampleById=new Map(examples.map(e=>[e.id,e]));
export function exampleProject(example:Example):Project {
  return {...example.create(),title:example.title,exampleId:example.id,folder:example.category};
}
export const scout=exampleById.get("scout")!;
export const bench=exampleById.get("bench")!;
export function initialSelection(p:Project){
  const focus=exampleById.get(p.exampleId??"")?.focus;
  return p.items.find(i=>i.id===focus)?.id??p.items.find(i=>i.kind==="uno")?.id??p.items[0]?.id??"";
}
