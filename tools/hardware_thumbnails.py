"""Rebuild the gallery's transparent hardware cutouts from real glTF geometry.

Run from repo root with Blender 4.3 and Pillow installed for the package generator.

    python3 tools/packages.py AD7171 L293 AD5290 RP2040 W5500 AD725 HX711 BAS19 AD9850 AD8603 AD5253
    blender -b -t 1 --factory-startup --python-exit-code 1 -P tools/hardware_thumbnails.py

Append -- followed by names such as "scout bench DIP uno-r3" for a partial build.
The draft models and family thumbnails derive from the KiCad library. See
catalog/LICENSE.txt. The original board credits apply to the assembly renders.
"""
import argparse
from pathlib import Path
import sys

import bpy
from mathutils import Vector, Matrix
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
from render import load, look, setup

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "app/public/hardware"
PACKAGES = {
    "DFN": "AD7171", "DIP": "L293", "MSOP": "AD5290", "QFN": "RP2040",
    "QFP": "W5500", "SOIC": "AD725", "SOP": "HX711", "SOT": "BAS19",
    "SSOP": "AD9850", "TSOT": "AD8603", "TSSOP": "AD5253",
}
ASSEMBLIES = {"scout": "rover", "bench": "bench"}

# Eye direction in Blender's Z-up frame, yaw of the model, optional roll of the camera.
VIEWS = {
    "scout": ((.81, -1, .87), 0),
    "bench": ((.29, -1, 1.73), 0),
    "uno-r3": ((-.4, -1, 1.93), 0),
    "pico-rp2040": ((-.49, -1, 1.75), 90),
    "camera-v2": ((.4, -1, 2), 0),
    "hc-sr04": ((.38, -1, 1.56), 0),
    "tt-wheel": ((.7, -1, 1.39), 0),
    "rplidar-a1": ((.52, -1, 1), 0),
    "tt-motor": ((.6, -1, .99), 0),
    "sg90": ((.44, -1, .77), 0),
    "breadboard-400": ((-.33, -1, 1.9), 0),
    "tb6612fng": ((.47, -1, 1.7), 0),
    "button-b3f": ((.65, -1, .76), 0),
    "slide-spdt": ((.61, -1, .55), 0),
    "resistor-330r": ((.4, -1, .5), 0),
    "led-5mm-red": ((.3, -1, .38), 0, -.52),
    "led-5mm-rgb": ((.3, -1, .38), 0, -.52),
    "capacitor-330uf": ((.4, -1, .45), 0, -.48),
    "lm7805": ((.4, -1, .34), 0, -.45),
    "jumper-ff": ((.21, -1, -.42), 0),
    "jumper-mf": ((.21, -1, -.42), 0),
    "jumper-mm": ((.21, -1, -.42), 0),
}


def render_cutout(slug, path):
    hero = slug in ASSEMBLIES
    w, h, samples = (800, 520, 12) if hero else (322, 242, 8)
    scene, cam = setup(w, h, samples)
    scene.cycles.max_bounces = 2
    scene.cycles.max_subdivisions = 1
    scene.render.film_transparent = True
    scene.render.image_settings.file_format = "WEBP"
    scene.render.image_settings.color_mode = "RGBA"
    scene.render.image_settings.quality = 94
    for obj in scene.objects:
        if obj.type == "MESH":
            obj.hide_render = True
    if slug in PACKAGES:
        square = slug in ("DFN", "MSOP", "QFP", "QFN")
        defaults = ((.52, -1, 1.07), 0 if square else 90)
    else:
        defaults = ((.36, -1, 1.26), 0)
    direction, yaw, *roll = VIEWS.get(slug, defaults)
    load(path, yaw=yaw)
    bpy.context.view_layer.update()
    cam.location = Vector(direction).normalized() * 400
    look(cam, (0, 0, 0))
    axes = cam.rotation_euler.to_matrix()
    if roll:
        axes = axes @ Matrix.Rotation(roll[0], 3, 'Z')
        cam.rotation_euler = axes.to_euler()
    # Use the projected silhouette instead of empty corners of a bounding cuboid.
    low, high = np.full(3, np.inf), np.full(3, -np.inf)
    for obj in scene.objects:
        if obj.type != 'MESH' or obj.hide_render:
            continue
        vertices = np.empty(len(obj.data.vertices) * 3, dtype=np.float32)
        obj.data.vertices.foreach_get("co", vertices)
        m = np.asarray(axes.transposed().to_4x4() @ obj.matrix_world)
        points = vertices.reshape((-1, 3)) @ m[:3, :3].T + m[:3, 3]
        low = np.minimum(low, points.min(axis=0))
        high = np.maximum(high, points.max(axis=0))
    cam.location += axes @ Vector((low + high) / 2)
    size = high - low
    cam.data.ortho_scale = max(size[0], size[1] * w / h) / .925
    scene.render.filepath = str(OUT / (slug + ".webp"))
    bpy.ops.render.render(write_still=True)


def main():
    args = argparse.ArgumentParser()
    args.add_argument('names', nargs='*')
    args.add_argument('--packages', type=Path, default=ROOT / 'dist/packages')
    opts = args.parse_args(sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else [])
    files = {slug: ROOT / 'examples' / folder / 'assembly.glb' for slug, folder in ASSEMBLIES.items()}
    files.update((p.parent.name, p) for p in sorted((ROOT / 'assets').glob('*/model.glb')))
    files.update((family, opts.packages / family / f'{name}.glb') for family, name in PACKAGES.items())
    OUT.mkdir(exist_ok=True, parents=True)
    for slug in opts.names or files:
        render_cutout(slug, files[slug])


if __name__ == "__main__":
    main()
