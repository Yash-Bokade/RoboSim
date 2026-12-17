"""Regression checks for dimensional, electrical and GLB/sidecar consistency."""

import json
import math
from pathlib import Path
import struct
import unittest

ASSETS = Path(__file__).resolve().parents[1] / "assets"
DIPS = {
    "atmega328p-pu": 28, "l293d": 16, "lm358p": 8,
    "ne555p": 8, "sn74hc00n": 14, "sn74hc595n": 16,
}
# Require the reference kit and run the same general checks on future additions.
CONTACT_COUNTS = {
    **DIPS, "breadboard-400": 400, "button-b3f": 4, "capacitor-330uf": 2,
    "hc-sr04": 4, "jumper-ff": 2, "jumper-mf": 2, "jumper-mm": 2,
    "led-5mm-red": 2, "led-5mm-rgb": 4, "lm7805": 3, "pico-rp2040": 49,
    "resistor-330r": 2, "sg90": 3, "slide-spdt": 3, "tt-motor": 2,
    "tt-wheel": 0, "uno-r3": 44,
}


def read_model(path):
    """Read our baked GLB layout. Khronos validation handles the full glTF spec."""
    data = path.read_bytes()
    json_size, = struct.unpack_from("<I", data, 12)
    end = 20 + json_size
    return json.loads(data[20:end]), memoryview(data)[end+8:]


def positions(doc, binary, primitive):
    """Read actual mesh vertices, independent of the exporter's declared extrema."""
    attr = doc["accessors"][primitive["attributes"]["POSITION"]]
    view = doc["bufferViews"][attr["bufferView"]]
    if (attr["type"], attr["componentType"]) != ("VEC3", 5126):
        raise ValueError("Expected float32 POSITION triples")
    start = view.get("byteOffset", 0) + attr.get("byteOffset", 0)
    stride = view.get("byteStride", 12)
    for i in range(attr["count"]):
        x, y, z = struct.unpack_from("<3f", binary, start + i * stride)
        # Invert Blender's Z-up mm -> glTF Y-up metres conversion.
        yield x * 1000, -z * 1000, y * 1000


def vertices(slug, *, node=None, material=None):
    """Iterate relevant geometry in the same mm coordinate frame as contacts."""
    doc, binary = read_model(ASSETS / slug / "model.glb")
    for obj in doc["nodes"]:
        if node and obj["name"] != node:
            continue
        for primitive in doc["meshes"][obj["mesh"]]["primitives"]:
            if material and doc["materials"][primitive["material"]]["name"] != material:
                continue
            yield from positions(doc, binary, primitive)


class AssetTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.parts = {
            folder.name: json.loads((folder / "part.json").read_text(encoding="utf-8"))
            for folder in sorted(ASSETS.iterdir()) if folder.is_dir()
        }
        cls.pins = {
            slug: {pin["id"]: pin["position"] for pin in part["pins"]}
            for slug, part in cls.parts.items()
        }

    def test_metadata(self):
        self.assertFalse(CONTACT_COUNTS.keys() - self.parts.keys())
        for slug, part in self.parts.items():
            with self.subTest(slug):
                self.assertEqual(slug, part["id"])
                self.assertEqual((part["schema"], part["units"], part["up"]), (1, "mm", "Z"))
                self.assertRegex(part["source"], r"^https?://[^/]+/")
                self.assertTrue(part["name"] and part["category"])
                if slug in CONTACT_COUNTS:
                    self.assertEqual(len(part["pins"]), CONTACT_COUNTS[slug])
                lower, upper = part["bounds"]
                for field in ("pins", "mounts"):
                    self.assertEqual(len({item["id"] for item in part[field]}), len(part[field]))
                    for item in part[field]:
                        self.assertTrue(item["id"])
                        self.assertEqual(len(item["position"]), 3)
                        for low, v, high in zip(lower, item["position"], upper):
                            self.assertTrue(low - .01 <= v <= high + .01, item["id"])
                        if field == "mounts":
                            self.assertGreater(item["diameter"], 0)
                        else:
                            self.assertTrue(item["kind"])

    def test_mesh_agrees_with_sidecar(self):
        for slug, part in self.parts.items():
            with self.subTest(slug):
                doc, binary = read_model(ASSETS / slug / "model.glb")
                triangles = 0
                extrema = [[], [], []]
                # The builder bakes every transform and exports flat, named groups.
                for index in doc["scenes"][doc["scene"]]["nodes"]:
                    node = doc["nodes"][index]
                    self.assertTrue({"matrix", "rotation", "scale", "translation", "children"}.isdisjoint(node))
                    for primitive in doc["meshes"][node["mesh"]]["primitives"]:
                        triangles += doc["accessors"][primitive["indices"]]["count"] // 3
                        for axis, coords in zip(extrema, zip(*positions(doc, binary, primitive))):
                            axis.extend((min(coords), max(coords)))
                self.assertGreater(triangles, 0)
                self.assertEqual(triangles, part["triangles"])
                lower, upper = part["bounds"]
                self.assertEqual((len(lower), len(upper)), (3, 3))
                for low, high, axis in zip(lower, upper, extrema):
                    self.assertLess(low, high)
                    self.assertAlmostEqual(low, min(axis), delta=.001)
                    self.assertAlmostEqual(high, max(axis), delta=.001)
                names = {node["name"] for node in doc["nodes"]}
                for field, key in (("joint", "node"), ("actuator", "group"), ("cable", "node")):
                    if field in part:
                        self.assertIn(part[field][key], names)
                for pin in part["pins"]:
                    if "node" in pin:
                        self.assertIn(pin["node"], names)

    def test_breadboard_groups_and_grid(self):
        contacts = self.parts["breadboard-400"]["pins"]
        groups = {}
        for pin in contacts:
            groups.setdefault(pin["group"], set()).add(pin["id"])
        self.assertEqual(len(groups), 64)
        for rail in ("north+", "north-", "south+", "south-"):
            self.assertEqual(groups[rail], {f"{rail}:{i}" for i in range(1, 26)})
        holes = self.pins["breadboard-400"]
        for bank, y in (("north", 22.55), ("south", -22.55)):
            for sign, shift in (("+", 1.27), ("-", -1.27)):
                for index in range(25):
                    # The rail skips a position between each block of five.
                    x = (index + index // 5 - 14) * 2.54
                    hole = holes[f"{bank}{sign}:{index + 1}"]
                    self.assertLess(math.dist(hole, (x, y + shift, 9.3)), .1)
        for row in range(1, 31):
            for half in ("abcde", "fghij"):
                self.assertEqual(groups[f"{half}:{row}"], {f"{letter}{row}" for letter in half})
            for letter, offset in zip("abcdefghij", (-5.5,-4.5,-3.5,-2.5,-1.5,1.5,2.5,3.5,4.5,5.5)):
                expected = ((row - 15.5) * 2.54, offset * 2.54, 9.3)
                self.assertLess(math.dist(holes[f"{letter}{row}"], expected), .1)

    def test_exported_socket_centers(self):
        # Each visible clip has a 0.74 mm square seat recessed by 1.10 mm.
        # Check the four corners in the GLB, including the power rails.
        slots = vertices("breadboard-400", material="Contact slot")
        corners = {(round(x, 3), round(y, 3), round(z, 3)) for x, y, z in slots}
        for name, (x, y, z) in self.pins["breadboard-400"].items():
            for dx in (-.37, .37):
                for dy in (-.37, .37):
                    self.assertIn((round(x+dx, 3), round(y+dy, 3), round(z-1.1, 3)), corners, name)

    def test_breadboard_insertion(self):
        holes = self.pins["breadboard-400"]
        # Locate pin one on e1, then map the far row in reverse numerical order.
        fits = {"led-5mm-red": {"K": "a1", "A": "a2"}, "resistor-330r": {"1": "a1", "2": "a5"}}
        for slug, count in DIPS.items():
            fits[slug] = {}
            for i in range(count // 2):
                fits[slug][str(i + 1)] = f"e{i+1}"
                fits[slug][str(count - i)] = f"f{i+1}"
        for slug, mapping in fits.items():
            with self.subTest(slug):
                pins = self.pins[slug]
                first = next(iter(mapping))
                offset = [a-b for a,b in zip(holes[mapping[first]], pins[first])]
                # Measure the exposed lead cross sections directly from the export.
                tips = [(x, y) for x, y, z in vertices(slug) if z < -.1]
                for terminal, hole in mapping.items():
                    seated = [v+d for v,d in zip(pins[terminal], offset)]
                    self.assertLess(math.dist(seated, holes[hole]), .1, terminal)
                    lead = [p for p in tips if math.dist(p, pins[terminal][:2]) < 1]
                    self.assertTrue(lead, f"Missing lead {terminal}")
                    for axis, coords in enumerate(zip(*lead)):
                        center = (min(coords) + max(coords)) / 2 + offset[axis]
                        self.assertAlmostEqual(center, holes[hole][axis], delta=.1)
                        self.assertLess(max(coords) - min(coords), .74)

    def test_wheel_shaft_clearance(self):
        joint = self.parts["tt-motor"]["joint"]
        wheel = joint["wheel"]
        hub = self.parts[wheel]["mountProfile"]
        self.assertEqual(joint["profile"], hub["mate"])
        self.assertEqual(joint["axis"], hub["axis"])
        ox, oy, _ = joint["pivot"]
        axle = [(x-ox, y-oy, z) for x, y, z in vertices("tt-motor", node=joint["node"])]
        # At both seats the axle must engage without reaching the screw stop.
        zs = [v[2] for v in axle]
        self.assertEqual(len(joint["seatsZ"]), 2)
        for index, end in enumerate((min(zs), max(zs))):
            self.assertAlmostEqual(end, joint["shaftEndsZ"][index], delta=.001)
            depth = (end - joint["seatsZ"][index]) * (-1 if index == 0 else 1)
            self.assertGreater(depth, 7)
            self.assertLess(depth, hub["depth"])
        # Sample the socket lip on the wheel's mating face, excluding its outer rim.
        lip = [(x, y) for x, y, z in vertices(wheel)
               if abs(z) < .001 and math.hypot(x, y) < 3]
        for axis, span in enumerate((hub["diameter"], hub["acrossFlats"])):
            bore = max(abs(v[axis]) for v in lip)
            shaft = max(abs(v[axis]) for v in axle)
            self.assertAlmostEqual(2*bore, span, delta=.001)
            self.assertAlmostEqual(bore-shaft, .05, delta=.001)

    def test_other_pin_pitches(self):
        def check_row(slug, ids, pitch=2.54):
            row = [self.pins[slug][str(key)] for key in ids]
            for a, b in zip(row, row[1:]):
                self.assertAlmostEqual(math.dist(a, b), pitch, delta=.001, msg=slug)

        for slug, pitch in (("led-5mm-rgb", 1.27), ("slide-spdt", 2), ("capacitor-330uf", 3.5),
                            ("lm7805", 2.54), ("hc-sr04", 2.54), ("sg90", 2.54)):
            check_row(slug, self.pins[slug], pitch)
        check_row("pico-rp2040", range(1, 21))
        check_row("pico-rp2040", range(21, 41))
        check_row("pico-rp2040", [1, 40], 17.78)
        check_row("uno-r3", ["SCL", "SDA", "AREF", "GND", "D13", "D12", "D11", "D10", "D9", "D8"])
        check_row("uno-r3", [f"D{i}" for i in range(8)])
        check_row("uno-r3", ["D7", "D8"], 4.064)
        check_row("uno-r3", [f"A{i}" for i in range(6)])


if __name__ == "__main__":
    unittest.main()
