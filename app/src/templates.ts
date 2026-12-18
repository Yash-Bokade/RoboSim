import {project,colors,catalog,type Item,type Project} from "./lab";
import {attach,normalizeMechanics} from "./physics/shaft";
import {primitive} from "./mesh";
export const templates=["Warehouse Rover","LED Starter","Blank project","Motor pendulum","Wired drive"];
export function makeProject(index:number,title=templates[index],folder="Robotics"):Project {
  if(index<3) return project(title,["rover","starter","empty"][index],folder);
  let doc=project(title,"empty",folder);
  function place(kind:string,pos:Item["pos"],id=kind):Item {
    const part:Item={kind,id,name:catalog[kind].name,pos,rot:[0,0,0],scale:1};
    doc.items.push(part);
    return part;
  }
  place("motor",index===3 ? [-22,80,0]:[68,38,-24]);
  if(index===3){
    const weight=place("custom",[0,0,0],"weight");
    weight.name="Offset mass";
    weight.mesh=primitive("Cube","#f7ad62");
    weight.scale=.41;
    doc=attach(doc,"motor","weight");
    const drive=doc.items[0].motor!;
    drive.offset=[42,0,14];drive.power=0;drive.mass=85;drive.damping=.45;
    return normalizeMechanics({...doc,gravity:9.81});
  }
  place("wheel",[0,0,0]);
  place("uno",[-56,6,26]);
  place("battery",[-55,6,-43]).supply=6;
  place("driver",[4,9,9]);
  doc=attach(doc,"motor","wheel");
  doc.items[0].motor!.source="circuit";
  doc.links=["battery.+ VM","battery.- GND","uno.GND GND","uno.5V VCC","uno.5V STBY","uno.D13 PWMA",
    "uno.5V AIN1","uno.GND AIN2","motor.M+ AO1","motor.M- AO2"].map((s,i)=>{
      const [from,pin]=s.split(" ");
      return {from,to:"driver."+pin,color:colors[i%colors.length]};
    });
  doc.programs[0]=doc.programs[0].replace("Rover online","Drive powered").replace("status light","motor enable");
  return doc;
}
