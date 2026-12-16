# Model authoring

Blender 4.3 Python. Write models/{family}.py using `from kit import *`. Module exposes zero-argument builders via `MODELS = {"slug": build_function, ...}`. No work at import time. Each build calls `part` once then generates objects and pins. Run from a worktree root with `blender -t 1 -b -noaudio --factory-startup --python-exit-code 1 --python /workspace/RoboSim/tools/build.py -- slug`. Main checkout will supply kit.py and build.py. Output is `assets/slug/model.glb` and `assets/slug/part.json`. Don't change the build tools from a model branch.

Coordinates use mm, Z up, right-handed. Origin at center of the part in XY at mounting plane Z=0. Visual mesh locations are centers. Angles in degrees, rotation XYZ. Front camera looks from positive X, negative Y, positive Z. Base these on the physical item. All material arguments can be six-digit hex strings with # or material objects. Public API below, positional OK. Each mesh call returns a Blender object. No other helpers implied. Use bpy directly for extra shapes, assign your own object materials. Use few operators for speed.

```python
part(id, name, category, source, notes="", **extra) # source URL string. Use extra for structured additional metadata. id matches slug.
pin(id, position, kind="signal", **extra) # id unique string, position (x,y,z), contact location. kind free string. extra for grouping, label, etc
mount(id, position, diameter) # thru-hole diameter in mm
mat(name, hex_color, metallic=0.0, roughness=0.44, alpha=1.0, emission=0.0) # name unique per model
box(name, center, size, material, bevel=0, rot=(0,0,0))
cyl(name, center, radius, depth, material, bevel=0, rot=(0,0,0), n=32) # Z axis
ring(name, center, outer, inner, depth, material, rot=(0,0,0), n=32)
sphere(name, center, radii, material, n=24) # radii tuple
wire(name, points, radius, material, smooth=False) # polyline or smooth Bezier
label(text, center, size, material, rot=(0,0,0)) # centered, text height approx 0.7*size, flat facing +Z, default Blender Bfont
```

For a box or extrusion with actual holes, create the object without bevel then call `drill(obj, holes, bevel=0)` with holes a list of (x,y,radius), applied along world Z axis. Use only on simple solids, and once per object. The build script handles mesh conversion, material caching, optional bevels, GLB metric scale and JSON sidecar. All metadata must be JSON serializable. Keep models distinct and avoid counting variants as components. Place reference URLs in part() and document uncertainties in notes. Include colors as configuration instead of alternate models. Use concise names in English.
