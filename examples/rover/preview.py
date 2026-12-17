"""Render the exported assembly with the project studio lights."""
from pathlib import Path
import sys

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parents[1] / 'tools'))
from render import load, render, setup

scene, camera = setup(920, 650, 24, dark=True)
scene.cycles.max_bounces = 2
scene.cycles.max_subdivisions = 1
points = load(HERE / 'assembly.glb')
render(scene, camera, points, HERE / 'assembly.png', (.67, -1, .93), fill=.95)
