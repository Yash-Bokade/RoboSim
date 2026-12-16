"""Build every registered part, or just the requested slugs, from the current checkout."""
import json
import re
import runpy
import sys
from pathlib import Path

import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
sys.path.insert(1, str(Path("models").resolve()))
import kit


def registry():
    builds = {}
    for module in sorted(Path("models").glob("*.py")):
        if module.name.startswith("_"):
            continue
        for slug, callback in runpy.run_path(str(module))["MODELS"].items():
            if slug in builds or not re.fullmatch(r"[a-z0-9]+(-[a-z0-9]+)*", slug):
                raise ValueError(f"Duplicate or unsafe model id {slug!r}")
            builds[slug] = callback
    return builds


def bake(slug):
    """Bake modifiers before converting lengths. Preserve separately articulated groups."""
    bpy.context.view_layer.update()
    dg = bpy.context.evaluated_depsgraph_get()
    originals = list(bpy.context.scene.objects)
    if not originals:
        raise ValueError("No model geometry")
    groups = {}
    for src in originals:
        if src.type not in {'MESH', 'CURVE', 'FONT', 'SURFACE'} or src.hide_render:
            continue
        obj = src.evaluated_get(dg)
        mesh = bpy.data.meshes.new_from_object(obj, depsgraph=dg)
        if not mesh.polygons:
            continue
        matrix = Matrix.Scale(.001, 4) @ obj.matrix_world
        mesh.transform(matrix)
        if matrix.determinant() < 0:
            mesh.flip_normals()
        key = src.get("group", src.parent.name if src.parent else slug)
        groups.setdefault(key, []).append(mesh)
    for src in originals:
        bpy.data.objects.remove(src, do_unlink=True)

    bounds = []
    triangles = 0
    for key, meshes in groups.items():
        for mesh in meshes:
            new = bpy.data.objects.new(key, mesh)
            bpy.context.collection.objects.link(new)
            new.select_set(True)
            bpy.context.view_layer.objects.active = new
        if len(meshes) > 1:
            bpy.ops.object.join()
        obj = bpy.context.view_layer.objects.active
        obj.name = key
        obj.data.name = key
        obj.data.update()
        triangles += len(obj.data.loop_triangles)
        bounds.extend(tuple(round(v*1000, 5) for v in p) for p in obj.bound_box)
        obj.select_set(False)
    if not triangles:
        raise ValueError("No mesh triangles")
    return [list(map(f, zip(*bounds))) for f in (min, max)], triangles


def build(slug, callback):
    kit.reset()
    callback()
    info = kit.record
    if info.get("id") != slug:
        raise ValueError(f"Missing or mismatched part id for {slug}")
    bounds, triangles = bake(slug)
    info.update(schema=1, units="mm", up="Z", bounds=bounds, triangles=triangles, stage="review")
    for field in ("pins", "mounts"):
        if len(set(item["id"] for item in info[field])) != len(info[field]):
            raise ValueError(f"Duplicate {field} in {slug}")
    target = Path("assets", slug)
    target.mkdir(parents=True, exist_ok=True)
    result = bpy.ops.export_scene.gltf(
        filepath=str((target/"model.glb").resolve()), export_format="GLB", export_yup=True,
        export_animations=False, export_cameras=False, export_lights=False, export_extras=True,
        export_texcoords=False, export_attributes=False)
    if 'FINISHED' not in result:
        raise RuntimeError(f"Failed GLB export for {slug}")
    (target/"part.json").write_text(json.dumps(info, ensure_ascii=False, indent=2,
                                              allow_nan=False) + "\n", encoding="utf-8")
    print(f"{slug} | {len(info['pins'])} pins | {triangles} triangles | {bounds}", flush=True)


if __name__ == "__main__":
    models = registry()
    targets = sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else []
    for target in targets or sorted(models):
        build(target, models[target])
