"""Render the interactive catalog's extra thumbnails with Blender."""
import sys
from pathlib import Path
import bpy

sys.path.insert(0, str(Path(__file__).resolve().parent))
from render import setup, load, render

for slug, icon, view in [
    ("capacitor-330uf", "capacitor", (.42, -1, .52)),
    ("tb6612fng", "driver", (.43, -1, 1.35)),
]:
    scene, cam = setup(232, 178, 8)
    scene.render.film_transparent = True
    scene.render.image_settings.file_format = "WEBP"
    scene.render.image_settings.color_mode = "RGBA"
    scene.render.image_settings.quality = 94
    for obj in scene.objects:
        if obj.type == "MESH":
            obj.hide_render = True
    points = load(Path("assets", slug, "model.glb"))
    render(scene, cam, points, Path("app/public/parts", icon + ".webp"), view, .92)
