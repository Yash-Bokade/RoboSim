import p0 from "../../../assets/atmega328p-pu/part.json";
import p1 from "../../../assets/breadboard-400/part.json";
import p2 from "../../../assets/button-b3f/part.json";
import p3 from "../../../assets/camera-v2/part.json";
import p4 from "../../../assets/capacitor-330uf/part.json";
import p5 from "../../../assets/hc-sr04/part.json";
import p6 from "../../../assets/jumper-ff/part.json";
import p7 from "../../../assets/jumper-mf/part.json";
import p8 from "../../../assets/jumper-mm/part.json";
import p9 from "../../../assets/l293d/part.json";
import p10 from "../../../assets/led-5mm-red/part.json";
import p11 from "../../../assets/led-5mm-rgb/part.json";
import p12 from "../../../assets/lm358p/part.json";
import p13 from "../../../assets/lm7805/part.json";
import p14 from "../../../assets/ne555p/part.json";
import p15 from "../../../assets/pico-rp2040/part.json";
import p16 from "../../../assets/resistor-330r/part.json";
import p17 from "../../../assets/rplidar-a1/part.json";
import p18 from "../../../assets/sg90/part.json";
import p19 from "../../../assets/slide-spdt/part.json";
import p20 from "../../../assets/sn74hc00n/part.json";
import p21 from "../../../assets/sn74hc595n/part.json";
import p22 from "../../../assets/tb6612fng/part.json";
import p23 from "../../../assets/tt-motor/part.json";
import p24 from "../../../assets/tt-wheel/part.json";
import p25 from "../../../assets/uno-r3/part.json";
export const hardware: Hardware[]=[p0,p1,p2,p3,p4,p5,p6,p7,p8,p9,p10,p11,p12,p13,p14,p15,p16,p17,p18,p19,p20,p21,p22,p23,p24,p25];
import type {V3} from "../models";
import type {Item} from "../lab";
import {defaultDrive} from "../physics/defaultDrive";
export interface Hardware {
  id:string;name:string;category:string;bounds:number[][];notes:string;source:string;
  pins:{id:string;position:number[];label?:string;net?:string;kind:string;group?:string}[];
  mounts:unknown[];triangles:number; joint?:{pivot:number[];axis:number[]};
}
const lookup=new Map(hardware.map(p=>[p.id,p]));
export const getHardware=(slug:string|undefined)=>lookup.get(slug??"");
const kinds:Record<string,string>={
  "uno-r3":"uno","pico-rp2040":"pico","hc-sr04":"sonar","rplidar-a1":"lidar","camera-v2":"camera",
  "tt-motor":"motor","tt-wheel":"wheel",sg90:"servo", "breadboard-400":"bread", "resistor-330r":"resistor",
  "capacitor-330uf":"capacitor","button-b3f":"switch","led-5mm-red":"led",ne555p:"ic",tb6612fng:"driver",
  "jumper-ff":"wire","jumper-mm":"wire","jumper-mf":"wire"
};
export function hardwareKind(slug:string){return Object.hasOwn(kinds,slug)?kinds[slug]:"hardware"}
const pinKeys:Record<string,Record<string,string>>={
  "tt-motor":{"M+":"A","M-":"B"},sg90:{"PWM":"SIG","5V":"VCC"},
  "led-5mm-red":{Anode:"A",Cathode:"K"}, "breadboard-400":{"+":"north+:1","-":"north-:1"},
  "rplidar-a1":{"5V":"CORE-VCC_5",GND:"CORE-GND",TX:"CORE-TX",RX:"CORE-RX"},
  "button-b3f":{A:"1",B:"3"},tb6612fng:{GND:"GND1"},
  ne555p:{RST:"RESET",CTRL:"CONT",THR:"THRES",DIS:"DISCH"}
};
export const yUp=([x,y,z]:number[]):V3=>[x,z,-y];
export function hardwarePin(modelId:string,pin:string):V3|undefined{
  const part=getHardware(modelId);
  if(!part)return;
  const key=pinKeys[modelId]?.[pin]??(modelId==="breadboard-400"?pin.toLowerCase():pin);
  const match=part.pins.find(p=>p.id===key)??part.pins.find(p=>p.label===key||p.net===key);
  if(match)return yUp(match.position);
}
export function hardwareBounds(modelId:string):{center:V3,size:V3}|undefined{
  const part=getHardware(modelId);
  if(!part)return;
  const [a,b]=part.bounds.map(yUp);
  return {center:a.map((v,i)=>(v+b[i])/2) as V3,size:a.map((v,i)=>Math.abs(b[i]-v)) as V3};
}
export function hardwareItem(part:Hardware,id:string,pos?:V3):Item{
  const slug=part.id,kind=hardwareKind(slug);
  const item:Item={id,kind,name:part.name,pos:pos??[0,-part.bounds[0][2],0],rot:[0,0,0],scale:1,modelId:slug};
  if(kind==="motor"||kind==="servo"){
    const d=defaultDrive(item);
    if(part.joint){
      d.pivot=yUp(part.joint.pivot);
      d.axis=yUp(part.joint.axis);
    }
    if(slug==="tt-motor")d.pivot=[18.9,20.1,0];
    item.motor=d;
  }
  if(kind==="resistor")item.resistance=330;
  if(kind==="capacitor")item.capacitance=330;
  return item;
}
export const hardwareGroups=["Controllers","Robotics","Sensors","ICs","Electronics","Prototyping"];
export function hardwareGroup(part:Hardware){
  const kind=hardwareKind(part.id);
  if(["uno","pico"].includes(kind))return "Controllers";
  if(["motor","servo","wheel","driver"].includes(kind))return "Robotics";
  if(["sonar","lidar","camera"].includes(kind))return "Sensors";
  if(["bread","wire"].includes(kind))return "Prototyping";
  return part.category==="Integrated circuits"?"ICs":"Electronics";
}
export function modelImage(id:string){
  const componentImage:Record<string,string>={"scout:uno":"uno-r3","scout:left":"tt-motor","scout:right":"tt-motor","scout:sonar":"hc-sr04","scout:leftWheel":"tt-wheel","scout:rightWheel":"tt-wheel","bench:U1":"uno-r3","bench:L1":"led-5mm-red","bench:B1":"breadboard-400","bench:R1":"resistor-330r","bench:W1":"jumper-mm","bench:W2":"jumper-mm"};
  if(Object.hasOwn(componentImage,id))return "/hardware/"+componentImage[id]+".webp";
  if(id.startsWith("scout:"))return "/hardware/scout.webp";
  if(id.startsWith("bench:"))return "/hardware/bench.webp";
  return "/hardware/"+(getHardware(id)?.id??"DIP")+".webp";
}

const order=["uno-r3","pico-rp2040","tt-motor","tt-wheel","hc-sr04","sg90","breadboard-400","led-5mm-red","rplidar-a1","camera-v2","tb6612fng"];
export const featuredHardware=[...order.map(id=>lookup.get(id)!),...hardware.filter(p=>!order.includes(p.id))];
export const hardwareMatches=(part:Hardware,q:string)=>[part.id,part.name,hardwareGroup(part),part.category,hardwareKind(part.id)].join(" ").toLowerCase().replace(/[^a-z0-9]+/g,"").includes(q.toLowerCase().replace(/[^a-z0-9]+/g,""));
