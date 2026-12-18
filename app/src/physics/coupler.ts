import * as T from "three";
import type { Project } from "../lab";
import { prepare } from "./motion";
import type { Shaft } from "./shaft";

// The mounting adapter has negligible mass. Its axial spacer and radial arm
// are included in exports at the same rest pose as the attached object's.
const cylinder = new T.CylinderGeometry(1,1,1,24);
const block = new T.BoxGeometry();
const brass = new T.MeshStandardMaterial({color:0xf2b95c, metalness:.35, roughness:.32});
const steel = new T.MeshStandardMaterial({color:0x8696b1, metalness:.4, roughness:.44});
const cap = new T.MeshStandardMaterial({color:0x38445d, metalness:.4, roughness:.44});

export function coupler(s: Shaft) {
  const group = new T.Group();
  group.position.copy(s.pivot).multiplyScalar(.04);
  group.scale.setScalar(.04);
  const axial = s.axis.dot(s.mountArm);
  const radial = s.mountArm.clone().addScaledVector(s.axis,-axial);
  const length = radial.length();
  const hub = s.axis.clone().multiplyScalar(axial);
  const rotation = new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),s.axis);
  function pin(position: T.Vector3, radius: number, height: number, color: T.Material) {
    const part = new T.Mesh(cylinder,color);
    part.position.copy(position);
    part.scale.set(radius,height,radius);
    part.quaternion.copy(rotation);
    part.castShadow = true;
    group.add(part);
  }
  if (Math.abs(axial) > .01)
    pin(hub.clone().multiplyScalar(.5), 1.8, Math.abs(axial), steel);
  if (length > .01) {
    const arm = new T.Mesh(block,steel);
    arm.position.copy(hub).addScaledVector(radial,.5);
    arm.scale.set(length,3.5,8);
    const axis = radial.normalize();
    arm.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(axis,s.axis,axis.clone().cross(s.axis)));
    arm.castShadow = true;
    group.add(arm);
    pin(hub, 5, 5, brass);
    pin(hub, 2.75, 6.5, cap);
    pin(s.mountArm,4,4,steel);
  }
  return group;
}

export function couplersAtRest(doc: Project) {
  const group = new T.Group();
  for (const s of prepare(doc).values()) if (s.drive.loadId) group.add(coupler(s));
  return group;
}
