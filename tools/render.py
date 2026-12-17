"""Inspect the exported glTFs in Blender, independent of their authoring code."""
import argparse
import math
import sys
from pathlib import Path

import bpy
from mathutils import Vector, Matrix


def look(obj, at):
    obj.rotation_euler = (Vector(at) - obj.location).to_track_quat('-Z', 'Y').to_euler()


def setup(width, height, samples, dark=False):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = samples
    scene.cycles.use_denoising = False
    scene.cycles.max_bounces = 4
    scene.cycles.transparent_max_bounces = 12
    scene.render.resolution_x = width
    scene.render.resolution_y = height
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = 'PNG'
    scene.render.image_settings.color_mode = 'RGB'
    scene.view_settings.view_transform = 'AgX'
    scene.view_settings.look = 'AgX - Medium High Contrast'
    scene.world = bpy.data.worlds.new("Studio")
    scene.world.color = (.39, .43, .56)
    bpy.ops.object.camera_add()
    cam = scene.camera = bpy.context.object
    cam.data.type = 'ORTHO'
    cam.data.clip_start = .01
    cam.data.clip_end = 2000
    bpy.ops.mesh.primitive_plane_add(size=1800)
    floor = bpy.context.object
    surface = bpy.data.materials.new("Workbench")
    surface.diffuse_color = (.037,.042,.083,1) if dark else (.43,.48,.63,1)
    floor.data.materials.append(surface)
    for loc, power, size, color in (
        ((-62,-62,105), 141000, 80, (1, .93, .86)),
        ((60,-15,48), 40500, 58, (.7, .86, 1)),
        ((8,70,56), 103000, 65, (.84, .86, 1)),
    ):
        bpy.ops.object.light_add(type='AREA', location=loc)
        obj = bpy.context.object
        obj.data.energy = power
        obj.data.color = color
        obj.data.shape = 'DISK'
        obj.data.size = size
        look(obj, (0,0,0))
    return scene, cam


def load(path, x=0, y=0, yaw=0, roll=0, flip=False):
    bpy.ops.object.select_all(action='DESELECT')
    bpy.ops.import_scene.gltf(filepath=str(path.resolve()))
    meshes = [obj for obj in bpy.context.selected_objects if obj.type == 'MESH']
    transform = (Matrix.Rotation(math.radians(yaw),4,'Z') @ Matrix.Rotation(math.radians(roll),4,'X')
                 @ Matrix.Rotation(math.pi if flip else 0,4,'Y') @ Matrix.Scale(1000,4))
    for obj in meshes:
        m = transform @ obj.matrix_world
        obj.parent = None
        obj.matrix_world = m
    bpy.context.view_layer.update()
    points = [obj.matrix_world @ Vector(corner) for obj in meshes for corner in obj.bound_box]
    offset = Vector((x,y,.003-min(p.z for p in points)))
    for obj in meshes:
        obj.location += offset
    return [p+offset for p in points]


def render(scene, cam, pts, output, direction, fill=.86):
    cam.location = Vector(direction).normalized() * 400
    look(cam, (0,0,0))
    axes = cam.rotation_euler.to_matrix()
    view = [axes.transposed() @ p for p in pts]
    mins, maxs = (Vector(list(map(f, zip(*view)))) for f in (min,max))
    cam.location += axes @ ((mins+maxs)/2)
    size = max(maxs.x-mins.x, (maxs.y-mins.y) * scene.render.resolution_x / scene.render.resolution_y)
    cam.data.ortho_scale = size/fill
    scene.render.filepath = str(output.resolve())
    bpy.ops.render.render(write_still=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("slugs", nargs="*")
    parser.add_argument("--width", type=int, default=640)
    parser.add_argument("--samples", type=int, default=12)
    parser.add_argument("--dark", action='store_true')
    parser.add_argument("--flip", action='store_true')
    parser.add_argument("--out", default="renders")
    args = parser.parse_args(sys.argv[sys.argv.index("--")+1:])
    for slug in args.slugs or sorted(p.name for p in Path('assets').iterdir() if p.is_dir()):
        scene, cam = setup(args.width, int(.75*args.width), args.samples, args.dark)
        path = Path(slug) if slug.endswith(".glb") else Path("assets",slug,"model.glb")
        pts = load(path, flip=args.flip)
        out = Path(args.out, (path.stem if slug.endswith(".glb") else slug)+".png")
        render(scene, cam, pts, out, (.55,-1,1.32))
