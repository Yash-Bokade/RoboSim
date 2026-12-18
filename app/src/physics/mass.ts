import { Box3, Vector3 } from "three";
import { modelBounds } from "../gallery/assemblyGeometry";
import type { MeshData } from "../mesh";
import type { Item } from "../lab";
import type { V3 } from "../models";

/** Moments for unit mass, measured in local millimetres before instance scaling. */
export interface MassProperties {
  model: "solid" | "surface" | "envelope" | "cylinder";
  center: Vector3;
  bounds: Box3;
  // Symmetric covariance. Order xx, yy, zz, xy, xz, yz.
  covariance: [number, number, number, number, number, number];
}

const cache = new WeakMap<MeshData, MassProperties>();
const pairs = [[0,0], [1,1], [2,2], [0,1], [0,2], [1,2]] as const;

/**
 * Accumulate exact simplex integrals for a uniform solid (signed tetrahedra)
 * and a thin shell (triangle areas). n=4 adds the reference origin to a,b,c.
 * The barycentric means are 1/n and second moments (1+δij)/(n(n+1)).
 */
class Moments {
  weight = 0;
  first = new Vector3();
  second = [0, 0, 0, 0, 0, 0];

  add(a: Vector3, b: Vector3, c: Vector3, n: 3 | 4, weight: number) {
    const sum = a.clone().add(b).add(c);
    this.weight += weight;
    this.first.addScaledVector(sum, weight / n);
    const k = weight / (n * (n+1));
    for (let j = 0; j < pairs.length; j++) {
      const [x,y] = pairs[j];
      this.second[j] += k * (sum.getComponent(x) * sum.getComponent(y)
        + a.getComponent(x) * a.getComponent(y) + b.getComponent(x) * b.getComponent(y)
        + c.getComponent(x) * c.getComponent(y));
    }
  }

  result(bounds: Box3, model: MassProperties["model"]): MassProperties {
    const center = this.first.divideScalar(this.weight);
    const covariance = pairs.map(([x,y],i) =>
      this.second[i] / this.weight - center.getComponent(x) * center.getComponent(y)
    ) as MassProperties["covariance"];
    return { bounds, model, center: center.add(bounds.getCenter(new Vector3())), covariance };
  }
}

function envelope(bounds: Box3): MassProperties {
  const {x,y,z} = bounds.getSize(new Vector3());
  return {
    model: "envelope", bounds, center: bounds.getCenter(new Vector3()),
    covariance: [x*x/12, y*y/12, z*z/12, 0, 0, 0],
  };
}

function integrate(mesh: MeshData): MassProperties {
  const vertices = mesh.vertices.map(v => new Vector3(...v));
  const bounds = new Box3().setFromPoints(vertices);
  const origin = bounds.getCenter(new Vector3());
  // OBJ seams may duplicate positions. Count coincident directed edges together.
  const welded = new Map<string, number>();
  const ids = vertices.map((v) => {
    const key = v.toArray().join(",");
    if (!welded.has(key)) welded.set(key, welded.size);
    v.sub(origin);
    return welded.get(key)!;
  });
  const edges = new Set<number>();
  const solid = new Moments(), surface = new Moments();
  let closed = true;
  for (const face of mesh.faces) {
    for (let i=0; i<face.length; i++) {
      const p = ids[face[i]], q = ids[face[(i+1)%face.length]];
      if (p === q) continue;
      const key = p * vertices.length + q;
      if (edges.has(key)) closed = false;
      edges.add(key);
    }
    const a = vertices[face[0]];
    for (let i=2; i<face.length; i++) {
      const b = vertices[face[i-1]], c = vertices[face[i]];
      const cross = b.clone().sub(a).cross(c.clone().sub(a));
      solid.add(a,b,c,4,a.dot(cross)/6);
      surface.add(a,b,c,3,cross.length()/2);
    }
  }
  for (const key of edges) {
    const reverse = (key % vertices.length) * vertices.length + Math.floor(key / vertices.length);
    if (!edges.has(reverse)) { closed = false; break; }
  }
  if (closed && Math.abs(solid.weight) > 1e-10) {
    const mass = solid.result(bounds, "solid");
    // Reject obviously inconsistent volumes from oppositely wound submeshes.
    if (bounds.containsPoint(mass.center) && mass.covariance.slice(0,3).every(v=>v>=-1e-9))
      return mass;
  }
  if (surface.weight > 1e-10) return surface.result(bounds, "surface");
  return envelope(bounds);
}

// The illustrated catalog parts are not watertight solids. Use their rendered
// local bounding centers and envelope sizes in mm. Wheels use the specified
// cylindrical tire, ignoring the projecting axle bolt and tread detail.
const envelopes: Record<string,[V3,V3]> = {
  uno:[[0,4.92,2.64],[59.1,14.14,82.21]], bread:[[0,4.11,0],[42.07,8.19,90.75]],
  led:[[0,9.19,0],[8.4,19.42,8.4]], resistor:[[0,0,0],[59.9,9.5,9.5]],
  motor:[[-11.06,0,6.49],[62.54,22.55,34.52]], servo:[[8.32,24.09,7.21],[81.96,50.36,41.31]],
  esp:[[0,-1.2,1.03],[30.1,15.6,57.9]], pico:[[0,-1.34,1.03],[30.1,15.32,57.9]],
  sonar:[[0,-1.59,6.93],[59.25,29.29,23.84]], lidar:[[0,12.54,0],[36.9,25.03,36.9]],
  camera:[[0,13.75,6.85],[35.65,27.75,16.17]], battery:[[0,.1,1.58],[34.65,17.45,56.69]],
  chassis:[[0,44.13,1.07],[122.25,44.25,169.11]], wheel:[[0,0,0],[27,66,66]],
  wire:[[19.73,16.57,5.62],[44.24,36,13.95]], ic:[[0,2.85,0],[17.73,4.6,35.5]],
  switch:[[0,2.14,0],[26.9,20.54,21.75]], driver:[[0,1.47,0],[20.33,4.6,20.33]],
  capacitor:[[.01,3.67,0],[8.03,17.34,8]],
};

export function massProperties(item: Item): MassProperties {
  if (item.mesh) {
    const prior = cache.get(item.mesh);
    if (prior) return prior;
    const result = integrate(item.mesh);
    cache.set(item.mesh, result);
    return result;
  }
  const shape = item.modelId && modelBounds(item.modelId);
  const [center,size] = shape ? [shape.center,shape.size] : envelopes[item.kind] ?? [[0,0,0],[20,20,20]];
  const half = new Vector3(...size).multiplyScalar(.5);
  const result = envelope(new Box3().setFromCenterAndSize(new Vector3(...center),new Vector3(...size)));
  if (item.kind === "wheel") {
    result.model = "cylinder";
    // The loose TT wheel is Y-up, while the assembled tires have X axles.
    const radial = item.modelId === "tt-wheel" ? 0 : 1;
    result.covariance[radial] = result.covariance[2] = half.z * half.z / 4;
  }
  return result;
}

/** Return the mean squared perpendicular distance to an axis through the centroid, in mm². */
export function radiusSquared(shape: MassProperties, axis: Vector3) {
  const [a,b,c,d,e,f] = shape.covariance;
  const {x,y,z} = axis;
  return Math.max(0, a+b+c - (a*x*x+b*y*y+c*z*z+2*(d*x*y+e*x*z+f*y*z)));
}
