import type { Example } from "./types";
import { id, settings } from "../learning/floor";
import { makeProject } from "../templates";

type Block = [x:number,y:number,width:number,height:number];
function cells([x,y,w,h]:Block){
  return Array.from({length:w*h},(_,n)=>id(x+n%w,y+Math.floor(n/w)));
}
function course(slug:string,title:string,summary:string,goal:string,robots:number,layout:Block[],warehouse=false,train=false):Example {
  return {
    id:"nav-"+slug,title,category:"Navigation",summary,goal,
    mode:robots>1||train?"Robotics Lab":"Simulate",
    create(){
      const p=makeProject(0,title,"Navigation");
      p.warehouse=settings({environment:warehouse?"Warehouse":"Open floor",obstacles:layout.flatMap(cells),robots,speed:2,drive:"planner"});
      return p;
    }
  }
}
export const navigation:Example[]=[
  course("baseline","Measure a delivery","Establish the shortest two-leg trip around a central storage island.","Run to the first delivery. Multiply the number of cells travelled by 0.25 m and compare with telemetry.",1,[[7,4,6,4]]),
  course("gate","One-cell gate","Reach the loading bay through a single gap in the partition.","Find the only open cell in the wall. Open a second gap and see where the route crosses.",1,[[6,0,1,4],[6,5,1,7]]),
  course("hairpin","Hairpin turn","Double back around a long partition before reaching the dock.","Predict which end of the wall the rover must round, then watch the return leg.",1,[[11,1,1,11],[13,0,1,10]]),
  course("serpentine","Serpentine aisles","Navigate alternating dead ends in a narrow picking hall.","Run once, then remove a tile from the middle partition. Measure how many metres you save.",1,[[5,0,1,9],[8,3,1,9],[11,0,1,9],[14,3,1,9]]),
  course("detour","Closed loading lane","A fallen pallet blocks the warehouse’s central cross aisle.","Trace the path around the blocked aisle. Clear the pallet and compare delivery times.",1,[[7,5,6,2],[8,7,2,2]],true),
  course("dock","Recessed dock","Find the side entrance to a three-sided receiving area.","Look at the last three turns. Shift the dock opening to the top edge and rerun.",1,[[14,8,6,1],[14,11,6,1],[19,9,1,2]]),
  course("blind","Blind alley","A promising shortcut terminates one cell short of the pickup.","Follow the route past the cul-de-sac. Open its far end and test your shortcut.",1,[[3,3,1,7],[4,3,4,1],[7,4,1,5]]),
  course("switchback","Mountain switchbacks","Climb a winding series of horizontal ramps on a flat floor plan.","Count direction changes on the trip to pickup. Remove one wall to reduce turning.",1,[[0,8,15,1],[5,5,15,1],[0,2,14,1]]),
  course("sonar","LiDAR comb","Pass regularly spaced posts and compare their range signatures.","Watch the side beams while passing the posts. Estimate their spacing from the grid.",1,[[3,2,1,2],[3,5,1,2],[3,8,1,2],[12,2,1,2],[15,2,1,2],[18,2,1,2]]),
  course("islands","Island hopping","Compare routes around a staggered field of square obstacles.","Before Run, predict the gap the rover uses. Block that gap and inspect the new route.",1,[[2,4,3,2],[6,2,2,3],[5,7,3,2],[9,5,2,2],[12,1,2,3],[12,8,2,2],[16,4,3,3]]),
  course("lifts","Two lift shafts","Route a pair of carriers around two tall lift enclosures.","Run both robots to delivery. Identify where their approach paths first overlap.",2,[[4,3,4,6],[12,3,4,6]]),
  course("bridge","Passing bay","Study right of way through a narrow bridge with a central turnout.","Run until both rovers deliver. Watch how reservations keep them out of occupied cells.",2,[[10,0,2,5],[10,7,2,5],[13,0,2,5],[13,7,2,5]]),
  course("split","Split dispatch","Two teams converge from opposite sides of a divider.","Check which start reaches pickup first. Move the opening and repeat.",2,[[0,8,8,1],[8,5,1,4],[10,2,3,2],[14,6,3,2]]),
  course("cross","Cross-dock junction","Three carriers share a central junction and four storage zones.","Compare the distance travelled by each carrier at first delivery. Look for waiting at the junction.",3,[[3,2,5,3],[3,7,5,3],[11,2,6,3],[11,7,6,3]]),
  course("pallets","Overflow stock","Temporary pallet stacks encroach on the normal warehouse routes.","Find a stack you can remove to help the fleet. Compare total deliveries over 30 simulated seconds.",3,[[2,2,2,4],[7,9,5,1],[12,1,4,2],[16,6,2,3]],true),
  course("perimeter","Perimeter traffic","Move a fleet around a single oversized work cell.","Notice where the three routes diverge. Add a corridor across the island to redistribute traffic.",3,[[4,2,12,8]]),
  course("fork","Forklift depot","Staggered parking bays create multiple paths to the sorting station.","Count robots waiting to collect a parcel. Widen an approach lane and run again.",4,[[2,4,5,1],[4,7,5,1],[6,2,2,1],[11,4,5,1],[13,7,5,1],[10,9,2,2]]),
  course("packing","Packing line","Four carriers collect at a single station surrounded by packing tables.","Compare each rover’s distance at the first fleet delivery. Which one travels farthest?",4,[[4,2,3,2],[8,3,3,1],[12,2,3,2],[7,6,6,2],[14,9,2,2]]),
  course("columns","Column grid","Dispatch five robots between the support columns of a freight terminal.","Watch how routes adapt to moving robots. Compare waiting times with only two carriers.",5,[3,6,9,12,15,18].flatMap(x=>[3,6,9].map(y=>[x,y,1,1] as Block))),
  course("rush","Six-robot rush hour","Stress the default loading bays with six simultaneous departures.","Run for 60 simulated seconds. Export the metrics and compare deliveries per robot.",6,[[8,4,1,1],[11,7,1,1]],true),
  course("bypass","Express bypass","A diagonal chain of barriers funnels the fleet onto two express lanes.","Check which side of the diagonal the fleet uses. Open a crossing and compare throughput.",4,[[3,2,2,2],[5,4,2,2],[7,6,2,2],[9,8,2,2],[11,10,2,2]]),
  course("learn","Learn a shortcut","Train a policy to find the opening in a low partition.","Train a policy in Robotics Lab. Compare its route length with the A* baseline.",1,[[5,6,4,1],[10,6,5,1]],false,true),
  course("explore","Exploration around a U","A U-shaped enclosure rewards exploring away from the goal.","Train a policy and watch for convergence. Adjust the learning rate and compare training runs.",1,[[7,0,1,4],[7,3,5,1],[11,1,1,3]],false,true),
  course("retrain","Retrain after a closure","Learn the path around a pair of closed warehouse lanes.","Train on this floor, edit an obstacle, then retrain and compare the learned paths.",1,[[4,5,2,2],[14,5,2,2]],true,true),
];
