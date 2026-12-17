"""RoboSim Blender primitives. Model in right-handed Z-up millimetres."""
import math

import bpy
from mathutils import Matrix, Vector

__all__ = ["part", "pin", "mount", "mat", "box", "cyl", "ring", "sphere", "wire", "label", "drill"]
record = {}
_colors = {}


def reset():
    record.clear()
    _colors.clear()
    bpy.ops.wm.read_factory_settings(use_empty=True)


def part(id, name, category, source, notes="", **extra):
    if record:
        raise ValueError("Use one part() per model")
    record.update(id=id, name=name, category=category, source=source, notes=notes,
                  pins=[], mounts=[], **extra)


def pin(id, position, kind="signal", **extra):
    record["pins"].append(dict(id=str(id), position=position, kind=kind, **extra))


def mount(id, position, diameter):
    record["mounts"].append(dict(id=str(id), position=position, diameter=diameter))


def _linear(v):
    v /= 255
    return v / 12.92 if v <= .04045 else ((v + .055) / 1.055) ** 2.4


def mat(name, hex_color, metallic=0.0, roughness=0.44, alpha=1.0, emission=0.0):
    key = (name, hex_color, metallic, roughness, alpha, emission)
    if key in _colors:
        return _colors[key]
    color = tuple(_linear(v) for v in bytes.fromhex(hex_color.lstrip("#"))) + (alpha,)
    m = bpy.data.materials.new(name)
    m.diffuse_color = color
    m.use_nodes = True
    bsdf = m.node_tree.nodes["Principled BSDF"].inputs
    bsdf["Base Color"].default_value = color
    bsdf["Roughness"].default_value = roughness
    bsdf["Metallic"].default_value = metallic
    bsdf["Alpha"].default_value = alpha
    if alpha < 1:
        m.surface_render_method = 'BLENDED'
    if emission:
        bsdf["Emission Color"].default_value = color
        bsdf["Emission Strength"].default_value = emission
    _colors[key] = m
    return m


def _bevel(obj, width):
    if width:
        mod = obj.modifiers.new("Edge break", 'BEVEL')
        mod.width = width
        mod.segments = 3
        mod.limit_method = 'ANGLE'
        mod.angle_limit = math.radians(35)
        mod.harden_normals = True
        obj.modifiers.new("Face normals", 'WEIGHTED_NORMAL').keep_sharp = True
    return obj


def _object(name, data, center, material, rot):
    obj = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(obj)
    obj.location = center
    obj.rotation_euler = tuple(map(math.radians, rot))
    if material is not None:
        data.materials.append(mat(material, material) if isinstance(material, str) else material)
    return obj


def _mesh(name, verts, faces, center, material, rot, bevel=0):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    obj = _object(name, mesh, center, material, rot)
    return _bevel(obj, bevel)


def box(name, center, size, material, bevel=0, rot=(0, 0, 0)):
    x, y, z = (d/2 for d in size)
    verts = [(a, b, c) for c in (-z, z) for a, b in ((-x,-y), (x,-y), (x,y), (-x,y))]
    faces = [(3,2,1,0), (4,5,6,7), (0,1,5,4), (1,2,6,5), (2,3,7,6), (3,0,4,7)]
    return _mesh(name, verts, faces, center, material, rot, bevel)


def _circle(r, z, n):
    return [(r*math.cos(math.tau*i/n), r*math.sin(math.tau*i/n), z) for i in range(n)]


def _strip(a, b, n):
    return [(a+i, a+(i+1)%n, b+(i+1)%n, b+i) for i in range(n)]


def cyl(name, center, radius, depth, material, bevel=0, rot=(0, 0, 0), n=32):
    verts = _circle(radius, -depth/2, n) + _circle(radius, depth/2, n)
    faces = _strip(0, n, n) + [tuple(reversed(range(n))), tuple(range(n, 2*n))]
    obj = _mesh(name, verts, faces, center, material, rot, bevel)
    for poly in obj.data.polygons[:n]:
        poly.use_smooth = True
    return obj


def ring(name, center, outer, inner, depth, material, rot=(0, 0, 0), n=32):
    if not 0 < inner < outer:
        raise ValueError(f"Bad ring radii for {name}")
    verts = []
    faces = []
    for i, (r, z) in enumerate(((outer,-depth/2), (outer,depth/2), (inner,depth/2), (inner,-depth/2))):
        verts += _circle(r, z, n)
        faces += _strip(i*n, ((i+1)%4)*n, n)
    obj = _mesh(name, verts, faces, center, material, rot)
    for poly in obj.data.polygons:
        poly.use_smooth = poly.index // n in (0, 2)
    return obj


def sphere(name, center, radii, material, n=24, rot=(0, 0, 0)):
    x, y, z = radii
    steps = n // 2
    verts, faces = [], []
    for i in range(1, steps):
        a = math.pi*i/steps
        verts.extend((x*p, y*q, h) for p, q, h in _circle(math.sin(a), -z*math.cos(a), n))
        if i > 1:
            faces.extend(_strip((i-2)*n, (i-1)*n, n))
    lo = len(verts)
    verts += [(0,0,-z), (0,0,z)]
    for i in range(n):
        j = (i+1)%n
        faces.extend(((lo,j,i), (lo+1,lo-n+i,lo-n+j)))
    obj = _mesh(name, verts, faces, center, material, rot)
    for poly in obj.data.polygons:
        poly.use_smooth = True
    return obj


def wire(name, points, radius, material, smooth=False):
    c = bpy.data.curves.new(name, 'CURVE')
    c.dimensions = '3D'
    c.bevel_depth = radius
    c.bevel_resolution = 2
    c.resolution_u = 8
    c.use_fill_caps = True
    s = c.splines.new('BEZIER' if smooth else 'POLY')
    data = s.bezier_points if smooth else s.points
    data.add(len(points)-1)
    for p, co in zip(data, points):
        if smooth:
            p.co = co
            p.handle_left_type = p.handle_right_type = 'AUTO'
        else:
            p.co = (*co, 1)
    return _object(name, c, (0,0,0), material, (0,0,0))


def label(text, center, size, material, rot=(0, 0, 0)):
    c = bpy.data.curves.new(str(text), 'FONT')
    c.body = str(text)
    c.align_x = 'CENTER'
    c.align_y = 'CENTER'
    c.fill_mode = 'BOTH'
    c.size = size
    c.resolution_u = 3
    return _object("Ink " + c.body, c, center, material, rot)


def drill(obj, holes, bevel=0):
    """Subtract one joined cutter, in the same world coordinates as the PCB."""
    verts, faces = [], []
    bpy.context.view_layer.update()
    z = [(obj.matrix_world @ Vector(v)).z for v in obj.bound_box]
    n = 24
    for x, y, r in holes:
        k = len(verts)
        for h in (min(z)-1, max(z)+1):
            verts.extend((x+a,y+b,c) for a,b,c in _circle(r,h,n))
        faces.extend(_strip(k, k+n, n))
        faces.extend((tuple(reversed(range(k,k+n))), tuple(range(k+n,k+2*n))))
    if verts:
        tool = _mesh("Temporary holes", verts, faces, (0,0,0), None, (0,0,0))
        mod = obj.modifiers.new("Bores", 'BOOLEAN')
        mod.operation = 'DIFFERENCE'
        mod.solver = 'EXACT'
        mod.object = tool
        bpy.context.view_layer.objects.active = obj
        bpy.ops.object.modifier_apply(modifier=mod.name)
        bpy.data.objects.remove(tool, do_unlink=True)
    return _bevel(obj, bevel)
