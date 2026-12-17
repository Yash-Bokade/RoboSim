"""Render the starter hardware at common scale from the actual shipped GLBs."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from render import setup, load, render

layout = [
    ("uno-r3", -36, 17, -7),
    ("breadboard-400", 53, 18, -7),
    ("pico-rp2040", -90, 12, 5),
    ("hc-sr04", 72, -33, 3),
    ("atmega328p-pu", -45, -29, 0),
    ("sn74hc595n", -56, -43, 0),
    ("ne555p", -35, -43, 0),
    ("led-5mm-red", -83, -35, -30),
    ("led-5mm-rgb", -73, -35, -30),
    ("capacitor-330uf", -18, -40, -10),
    ("button-b3f", -18, -26, -10),
    ("sg90", 4, -34, 11),
]

args = sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else []
w, samples = (map(int,args) if args else (1620,24))
scene, cam = setup(w, int(w*.64), samples, True)
points = []
for slug, x, y, yaw in layout:
    points += load(Path("assets", slug, "model.glb"), x, y, yaw)
render(scene, cam, points, Path("renders/hardware.png"), (.06,-.52,1.20), .90)
