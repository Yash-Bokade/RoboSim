"""Build the catalog's first assembled circuit. Run in Blender from the repo root."""
import json
import math
import sys
from pathlib import Path

import bpy
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

ROOT = Path(__file__).resolve().parents[2]
sys.path[:0] = [str(ROOT / "tools"), str(ROOT / "models")]
import build as pipeline
import kit
import prototyping

HERE = Path(__file__).resolve().parent
ASSETS = ROOT / "assets"
SLUGS = {"U1": "uno-r3", "B1": "breadboard-400", "R1": "resistor-330r", "L1": "led-5mm-red"}
PARTS = {k: json.loads((ASSETS / v / "part.json").read_text()) for k, v in SLUGS.items()}
PINS = {k: {p["id"]: p for p in part["pins"]} for k, part in PARTS.items()}
ORIGINS = {"U1": Matrix.Translation((-39.5, -8, 3.5)), "B1": Matrix.Translation((42, 8, 0))}
JUMPERS = {}
SEATS = {}


def contact(ref, pin):
    return ORIGINS.get(ref, Matrix.Identity(4)) @ Vector(PINS[ref][pin]["position"])


def seat(ref, first, second, turn=0):
    """Rigidly mate the component's anchors to two contacts without scaling it."""
    (p, a), (q, b) = first, second
    SEATS[ref] = dict([first, second])
    yaw = Matrix.Rotation(math.radians(turn), 4, "Z")
    ORIGINS[ref] = Matrix.Translation(contact("B1", a) - yaw @ contact(ref, p)) @ yaw
    assert (contact(ref, q) - contact("B1", b)).length < 0.001, f"{ref} lead pitch mismatch"


def load(ref):
    path = (ASSETS / SLUGS[ref] / "model.glb").resolve()
    bpy.ops.object.select_all(action="DESELECT")
    bpy.ops.import_scene.gltf(filepath=str(path))
    for obj in bpy.context.selected_objects:
        assert obj.type == "MESH"
        obj.matrix_world = ORIGINS[ref] @ Matrix.Scale(1000, 4) @ obj.matrix_world
        obj["group"] = ref + "." + obj.name


def patch(ref, socket, hole, color, length, bend):
    """Generate the same jumper geometry as the library with tips below the deck."""
    kit.record.clear()
    start, end = contact("U1", socket), contact("B1", hole)
    insertion = Vector((0, 0, prototyping.PIN_HEIGHT))
    old = set(bpy.context.scene.objects)
    prototyping.jumper("mm", color=color, start=start-insertion, end=end-insertion,
                       length_mm=length, bend=bend)
    for obj in set(bpy.context.scene.objects) - old:
        obj["group"] = ref + "." + obj["group"]
    for pin, surface in zip(kit.record["pins"], (start, end)):
        point = Vector(pin["position"]) + Vector((0, 0, pin["insertion_mm"]))
        assert (point-surface).length < 0.001
    JUMPERS[ref] = dict(part="jumper-mm", endpoints=[f"U1.{socket}", f"B1.{hole}"],
                        color=color, lengthMm=length, bendMm=bend)


def standoffs():
    brass = kit.mat("Satin brass", "#ebb65a", .65, .32)
    screw = kit.mat("Fastener", "#b8cbde", .71, .27)
    height = ORIGINS["U1"].translation.z
    top = height + PARTS["U1"]["boardMm"][2]
    for item in PARTS["U1"]["mounts"]:
        x, y, _ = ORIGINS["U1"] @ Vector(item["position"])
        assert item["diameter"] >= 2.5
        kit.cyl("Standoff", (x,y,height/2), 2.27, height, brass, .15, n=6)
        kit.cyl("M2.5 shaft", (x,y,(height+top)/2), 1.25, top-height, screw)
        # A slim cap clears the neighboring ICSP housing at H2.
        kit.cyl("Cap", (x,y,top+.47), 1.88, .94, screw, .18)
        kit.cyl("Hex recess", (x,y,top+.945), .89, .025, "#42506b", n=6)


def check_clearance():
    """Reject unintended mesh intersections, including overlapping wire routes."""
    mates = {frozenset(pair) for pair in [
        ("U1", "Mounting hardware"), ("U1", "W1.A"), ("U1", "W2.A"),
        ("B1", "R1"), ("B1", "L1"), ("B1", "W1.B"), ("B1", "W2.B"),
    ]}
    trees = {}
    for obj in bpy.context.scene.objects:
        ref = obj.name.split(".")[0]
        key = obj.name if ref in JUMPERS else ref
        tree = BVHTree.FromPolygons([v.co * 1000 for v in obj.data.vertices],
                                    [p.vertices[:] for p in obj.data.polygons])
        for name, others in trees.items():
            if frozenset((name, key)) in mates:
                continue
            if name.split(".")[0] == ref:  # Same part, or a lead and its own plugs.
                continue
            assert not any(tree.overlap(other) for other in others), f"{key} intersects {name}"
        trees.setdefault(key, []).append(tree)


def main():
    kit.reset()
    seat("R1", ("1","h8"), ("2","h12"))
    seat("L1", ("K","f13"), ("A","f12"), turn=180)
    for ref in SLUGS:
        load(ref)
    standoffs()
    patch("W1", "D13", "j8", "amber", 121, -7)
    patch("W2", "GND", "j13", "blue", 146, 9)

    # Test the real conductive groups and polarity on the actual breadboard.
    taps = {f"{ref}.{lead}": hole for ref, pins in SEATS.items() for lead, hole in pins.items()}
    for wire in JUMPERS.values():
        start, end = wire["endpoints"]
        taps[start] = end.removeprefix("B1.")
    assert len(set(taps.values())) == len(taps) == 6, "Each lead needs its own hole"
    groups = {terminal: PINS["B1"][hole]["group"] for terminal, hole in taps.items()}
    for a, b in [("U1.D13", "R1.1"), ("R1.2", "L1.A"), ("L1.K", "U1.GND")]:
        assert groups[a] == groups[b], f"Open circuit between {a} and {b}"
    assert len(set(groups.values())) == 3, "Unexpected short between tie strips"
    assert PINS["L1"]["A"]["kind"] == "anode" and PINS["L1"]["K"]["kind"] == "cathode"
    assert PARTS["R1"]["resistanceOhm"] == 330 and PINS["U1"]["GND"]["kind"] == "ground"

    bounds, triangles = pipeline.bake("Mounting hardware")
    check_clearance()
    for obj in bpy.context.scene.objects:
        ref = obj.name.partition(".")[0]
        if ref in JUMPERS:
            obj["connection"] = JUMPERS[ref]
        if ref in SLUGS:
            obj["part"] = SLUGS[ref]
            obj["ref"] = ref
        if ref in SEATS:
            obj["breadboardContacts"] = SEATS[ref]
        if ref == "U1":
            for key in ("attribution", "license", "licenseUrl", "source"):
                obj[key] = PARTS["U1"][key]
    result = bpy.ops.export_scene.gltf(
        filepath=str(HERE / "assembly.glb"), export_format="GLB", export_yup=True,
        export_animations=False, export_cameras=False, export_lights=False, export_extras=True,
        export_texcoords=False, export_attributes=False)
    assert "FINISHED" in result
    print(f"Bench QA passed: {triangles} triangles, bounds (mm) {bounds}")


if __name__ == "__main__":
    main()
