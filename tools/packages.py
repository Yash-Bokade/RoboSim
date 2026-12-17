"""Generate portable review GLBs from KiCad inventory. No network or CAD runtime."""
import argparse
from functools import lru_cache
from io import BytesIO
import json
from math import cos, sin, tau, hypot
from pathlib import Path
import struct

from PIL import Image, ImageDraw, ImageFont

CATALOG = Path(__file__).resolve().parents[1] / "catalog"
# Illustrative heights in mm. Footprints describe XY lands only.
HEIGHT = dict(DIP=3.45, QFP=1.55, QFN=.85, DFN=.8, SOT=1.15, TSOT=.85,
              MSOP=1.1, SOP=1.65, SOIC=1.65, SSOP=1.55, TSSOP=1.1)
SIDES = {"L": (-1,0), "R": (1,0), "T": (0,1), "B": (0,-1)}
CREDIT = "Adapted KiCad Community 2025 symbol/footprint data. CC BY-SA 4.0 with library exception. https://www.kicad.org/libraries/license/"


def read_rows(filename):
    with (CATALOG/filename).open(encoding="utf-8") as source:
        for row in source:
            yield json.loads(row)


def padded(data, byte=b'\0'):
    return data + byte * (-len(data) % 4)


def gl_axis(point):
    x,y,z = point
    return x,z,-y


class Surface:
    def __init__(self):
        self.positions = []
        self.normals = []
        self.indices = []

    def face(self, points):
        # Each flat polygon receives its own normal. Winding is CCW viewed from outside.
        a,b,c = points[:3]
        x,y,z = [p-q for p,q in zip(b,a)]
        u,v,w = [p-q for p,q in zip(c,a)]
        normal = (y*w-z*v, z*u-x*w, x*v-y*u)
        length = hypot(*normal)
        if length < 1e-10:
            raise ValueError(f"Degenerate face {points}")
        normal = gl_axis([k/length for k in normal])
        start = len(self.positions)
        self.normals.extend([normal]*len(points))
        self.positions.extend(gl_axis([k/1000 for k in p]) for p in points)
        for i in range(1,len(points)-1):
            self.indices.extend((start,start+i,start+i+1))

    def loft(self, rings):
        self.face(rings[0][::-1])
        for lower, upper in zip(rings, rings[1:]):
            for i in range(len(lower)):
                self.face([lower[i-1], lower[i], upper[i], upper[i-1]])
        self.face(rings[-1])

    def box(self, x,y,dx,dy,z0,z1):
        self.loft([[(x+sx*dx/2,y+sy*dy/2,z) for sx,sy in ((-1,-1),(1,-1),(1,1),(-1,1))]
                   for z in (z0,z1)])

    def segment(self, x,y,side, width, thickness, a, b):
        """A ribbon section swept along a radial, bent path across a land."""
        rx,ry = SIDES[side]
        du,dz = b[0]-a[0], b[1]-a[1]
        length = hypot(du,dz)
        hu,hz = -dz/length*thickness/2, du/length*thickness/2
        rings = []
        for u,z in (a,b):
            rings.append([(x+rx*(u+k*hu)-ry*s*width/2, y+ry*(u+k*hu)+rx*s*width/2, z+k*hz)
                          for s,k in ((-1,-1),(1,-1),(1,1),(-1,1))])
        self.loft(rings)


def geometry(package):
    family, (w,h) = package["family"], package["body"]
    z = HEIGHT[family]
    body, metal, ink, marking = (Surface() for _ in range(4))
    leadless = family in ('QFN','DFN')
    bottom = .35 if family == 'DIP' else .04 if leadless else .12
    r = min(.18, min(w,h)*.067, z*.105)

    def outline(at, inset):
        x,y = w/2-inset,h/2-inset
        return [(u,v,at) for u,v in [(-x+r,-y),(x-r,-y),(x,-y+r),(x,y-r),
                                     (x-r,y),(-x+r,y),(-x,y-r),(-x,-y+r)]]

    body.loft([outline(bottom,r),outline(bottom+r,0),outline(z-r,0),outline(z,r)])
    dot = min(.30,min(w,h)*.055)
    ink.face([(-w/2+dot*3.5+dot*cos(tau*i/18),h/2-dot*3.5+dot*sin(tau*i/18),z+.002)
              for i in range(18)])
    # Label the long axis. Its UVs have origin at the upper left.
    width = min(max(w,h)*.76, min(w,h)*2.12)
    for_label = [(s*width/2,t*width/8) for s,t in ((-1,-1),(1,-1),(1,1),(-1,1))]
    marking.face([(v,-u,z+.003) if h>w else (u,v,z+.003) for u,v in for_label])
    for side, (x,y,dx,dy) in zip(package['sides'],package['pads'],strict=True):
        if side == 'C':
            metal.box(x,y,dx*.98,dy*.98,0,.075)
            continue
        horizontal = side in "LR"
        gap = abs(x)-w/2 if horizontal else abs(y)-h/2
        reach, pad_width = (dx,dy) if horizontal else (dy,dx)
        if family == 'DIP':
            metal.box(x,y,.24,.48,-3.1,1)
            metal.box(x,y,.25,1.27,.38,1.86)
            metal.segment(x,y,side,1.27,.235,(-gap-.15,1.77),(.11,1.77))
        elif leadless:
            metal.box(x,y,min(dx*.77,.62),min(dy*.77,.62),0,.115)
        else:
            t = min(.14, reach*.115, pad_width*.42, gap*.46)
            size = min(.6,pad_width*.71)
            shoulder, knee = -gap*.58, -gap*.1
            # Slight overlaps close the three pieces even on the smallest SOT.
            metal.segment(x,y,side,size,t,(-gap-.07,z*.53),(shoulder+t*.4,z*.53))
            metal.segment(x,y,side,size,t,(shoulder,z*.53),(knee,t*.5))
            metal.segment(x,y,side,size,t,(knee-t*.4,t*.5),(reach*.30,t*.5))
    return body,metal,ink,marking


def material(name, rgb, metal=0, rough=.46):
    return dict(name=name, pbrMetallicRoughness=dict(baseColorFactor=[*rgb,1],
                                                   metallicFactor=metal,roughnessFactor=rough))


def template(package):
    blob = bytearray()
    views, accessors, primitives = [], [], []

    def array(data, kind, component=5126):
        values = list(data)
        flat = values if kind == 'SCALAR' else [v for row in values for v in row]
        chunk = struct.pack(f"<{len(flat)}{'f' if component==5126 else 'H'}", *flat)
        views.append(dict(buffer=0, byteOffset=len(blob), byteLength=len(chunk),
                          target=34962 if component==5126 else 34963))
        blob.extend(padded(chunk))
        accessor = dict(bufferView=len(views)-1, componentType=component,
                        count=len(values), type=kind)
        if kind == 'VEC3':
            accessor.update(min=list(map(min, zip(*values))), max=list(map(max, zip(*values))))
        accessors.append(accessor)
        return len(accessors)-1

    for index, surface in enumerate(geometry(package)):
        attrs = dict(POSITION=array(surface.positions,'VEC3'),NORMAL=array(surface.normals,'VEC3'))
        if index == 3:
            attrs["TEXCOORD_0"] = array([(0,1),(1,1),(1,0),(0,0)],'VEC2')
        primitives.append(dict(attributes=attrs,indices=array(surface.indices,'SCALAR',5123),material=index))
    materials = [material('Molding', (.025,.028,.040)), material('Tin',(.55,.58,.65),.77,.33),
                 material('Index',(.68,.72,.77)),material('Reference', (.86,.89,.97))]
    materials[3].update(alphaMode="BLEND")
    materials[3]["pbrMetallicRoughness"]["baseColorTexture"] = dict(index=0)
    doc = dict(asset=dict(version="2.0",generator="RoboSim package review",copyright=CREDIT),
               scene=0,scenes=[dict(nodes=[0])],meshes=[dict(primitives=primitives)],
               materials=materials,accessors=accessors,textures=[dict(source=0)],
               images=[dict(bufferView=len(views),mimeType="image/png")])
    return doc,views,bytes(blob)


@lru_cache(maxsize=96)
def font(size):
    return ImageFont.load_default(size=size)


def legend(name):
    image = Image.new('RGBA',(512,128),(255,255,255,0))
    size = min(76,int(64*480/font(64).getlength(name)))
    ImageDraw.Draw(image).text((256,63),name,font=font(size),anchor="mm",fill="white")
    stream = BytesIO()
    image.save(stream,format="PNG",compress_level=2)
    return stream.getvalue()


def generate(row, package, base):
    if len(row["pins"]) != len(package["pads"]) or row["package"] != package["id"]:
        raise ValueError(f"Invalid footprint for {row['id']}")
    doc,views,mesh = base
    png = legend(row['id'])
    binary = mesh+padded(png)
    extras = dict(stage="draft", units="mm", up="Z", package=package["id"],
                  source=row['datasheet'], heightEstimate=HEIGHT[package['family']],
                  pins=[dict(id=str(n),label=label,kind=kind,position=[x,y,0])
                        for n, ((label,kind),(x,y,_,_)) in enumerate(zip(row["pins"],package["pads"]),1)])
    data = dict(doc,nodes=[dict(name=row["id"],mesh=0,extras=extras)],
                bufferViews=views+[dict(buffer=0,byteOffset=len(mesh),byteLength=len(png))],
                buffers=[dict(byteLength=len(binary))])
    meta = padded(json.dumps(data,allow_nan=False,separators=(',',':')).encode(),b' ')
    return (struct.pack('<4sIIII',b'glTF',2,28+len(meta)+len(binary),len(meta),0x4E4F534A)
            +meta+struct.pack('<II',len(binary),0x004E4942)+binary)


def build(dest, ids=()):
    packages = {p["id"]:p for p in read_rows("packages.jsonl")}
    parts = {r["id"]:r for r in read_rows("candidates.jsonl")}
    if set(ids)-parts.keys():
        raise ValueError(f"Unknown symbol IDs {set(ids)-parts.keys()}")
    bases = {}
    for name in ids or parts:
        if not name or name.startswith('.') or any(c not in '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz_+.-' for c in name):
            raise ValueError("Unsafe id")
        row = parts[name]
        ref = row["package"]
        package = packages[ref]
        if ref not in bases:
            bases[ref] = template(package)
        folder = dest/package["family"]
        folder.mkdir(exist_ok=True,parents=True)
        (folder/(name+'.glb')).write_bytes(generate(row,package,bases[ref]))
    print(f"Exported {len(ids or parts)} draft models from {len(bases)} footprints")


if __name__ == '__main__':
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('--out',type=Path,default=Path('dist/packages'))
    cli.add_argument("symbols",nargs="*")
    args = cli.parse_args()
    build(args.out,args.symbols)
