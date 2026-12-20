import type {Project,Mode} from "../lab";
export interface Example {
  id:string;
  title:string;
  category:"Robotics"|"Circuits"|"Programming"|"Mechanics"|"CAD"|"PCB"|"Navigation";
  summary:string;
  goal:string;
  mode:Mode;
  image?:string;
  focus?:string;
  create:()=>Project;
}
declare module "../lab" {
  interface Item { modelId?:string }
  interface Project { exampleId?:string }
}
