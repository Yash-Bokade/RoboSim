"""Offline checks for the KiCad candidate data and extraction rules."""
from collections import Counter
import json
from pathlib import Path
import unittest

from tools.inventory import library_records, package, parse


DATA = Path(__file__).resolve().parents[1] / "catalog"


def rows(stem):
    with (DATA / f"{stem}.jsonl").open(encoding="utf-8") as stream:
        return [json.loads(line) for line in stream]


class CandidateTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.parts = rows("candidates")
        cls.footprints = rows("packages")
        cls.by_id = {p["id"]: p for p in cls.parts}
        cls.by_package = {p["id"]: p for p in cls.footprints}

    def test_candidates_and_statistics(self):
        report = json.loads((DATA / "inventory.json").read_text())
        self.assertEqual(len(self.parts), report["candidates"])
        self.assertGreaterEqual(len(self.parts), 5000)
        self.assertEqual(len(self.by_package), report["packages"])
        self.assertEqual(len(self.by_package), len(self.footprints))
        self.assertEqual(len({p["id"].casefold() for p in self.parts}), len(self.parts))
        self.assertEqual(set(self.by_package), {p["package"] for p in self.parts})
        counts = Counter()
        for p in self.parts:
            package = self.by_package[p["package"]]
            self.assertEqual(len(p["pins"]), len(package["pads"]), p["id"])
            self.assertRegex(p["datasheet"], r'^https?://[^/]+/')
            self.assertNotRegex(p["id"], r'x|XX|[?*]')
            self.assertTrue(all(len(pin) == 2 and pin[1] for pin in p["pins"]))
            counts[package["family"]] += 1
        self.assertEqual(counts, report["by_family"])

    def test_pad_locations(self):
        for p in self.footprints:
            with self.subTest(package=p["id"]):
                sides = p["sides"]
                self.assertEqual(len(sides), len(p["pads"]))
                self.assertRegex(sides, r"^L+B*R+T*C?$")
                self.assertTrue(all(dim > 0 for dim in p["body"]))
                positions = set()
                last = {}
                for side, (x, y, sx, sy) in zip(sides, p["pads"]):
                    self.assertGreater(min(sx, sy), 0)
                    self.assertNotIn((x, y), positions)
                    positions.add((x, y))
                    if side == "C":
                        self.assertEqual((x, y), (0, 0))
                        continue
                    # Counterclockwise numbering from top left.
                    along, outward = {"L": (-y, -x), "B": (x, -y),
                                      "R": (y, x), "T": (-x, y)}[side]
                    self.assertGreater(outward, 0)
                    if side in last:
                        self.assertGreater(along, last[side])
                    last[side] = along

    def test_reference_packages(self):
        timer = self.by_id["NE555P"]
        self.assertEqual(timer["pins"][0], ["GND", "power_in"])
        self.assertEqual(timer["pins"][7], ["VCC", "power_in"])
        pads = self.by_package[timer["package"]]["pads"]
        self.assertEqual([p[:2] for p in pads[::7]], [[-3.81, 3.81], [3.81, 3.81]])
        self.assertAlmostEqual(pads[0][1] - pads[1][1], 2.54)
        rp = self.by_id["RP2040"]
        self.assertEqual(rp["pins"][56][0], "GND")
        self.assertEqual(self.by_package[rp["package"]]["pads"][56][:2], [0, 0])
        avr = self.by_id["ATmega328P-P"]
        self.assertEqual(len(avr["pins"]), 28)
        self.assertEqual(avr["pins"][18][0], "PB5")


class ExtractorTests(unittest.TestCase):
    def test_inheritance_and_placeholders(self):
        lib = parse(r'''(kicad_symbol_lib
            (symbol "Model3" (extends "Middle")
                (property "Description" "A \"quoted\" (chip)"))
            (symbol "Modelx" (extends "Base"))
            (symbol "Middle" (extends "Base")
                (property "Datasheet" "https://example.org/chip.pdf"))
            (symbol "Base"
                (property "Footprint" "Package_TO_SOT_SMD:SOT-23")
                (symbol "Base_1_1"
                    (pin power_in line (name "VCC") (number "2"))
                    (pin input line (name "IN") (number "1")))
                (symbol "Base_2_1" (pin output line (name "OUT") (number "3")))
                (symbol "Base_1_2" (pin input line (name "ALT") (number "1")))))''')
        record, = library_records(lib, "Example")
        self.assertEqual(record["id"], "Model3")
        self.assertEqual(record["description"], 'A "quoted" (chip)')
        self.assertEqual(record["pins"], [["IN", "input"], ["VCC", "power_in"], ["OUT", "output"]])

    def test_pad_transform_and_bad_layouts(self):
        source = '''(footprint "test"
            (fp_rect (start 3 1) (end 5 5) (layer "F.Fab"))
            (pad "1" smd rect (at 3 2 90) (size .5 1) (layers "F.Cu"))
            (pad "2" smd rect (at 3 4) (size 1 .5) (layers "F.Cu"))
            (pad "3" smd rect (at 5 3) (size 1 .5) (layers "F.Cu"))
            (pad "" smd rect (at 4 3) (size .5 .5) (layers "F.Paste")))'''
        clean = package(parse(source), "test", "SOT")
        self.assertEqual(clean["pads"][0], [-1, 1, 1, .5])
        self.assertEqual(clean["sides"], "LLR")
        for old, new in [('"2"', '"4"'), ('"2"', '"3"'), ('90)', '45)')]:
            self.assertIsNone(package(parse(source.replace(old, new)), "test", "SOT"))

    def test_malformed_input(self):
        for text in ['(unclosed', '(quoted "broken)', '(a))', '(a)(b)']:
            with self.assertRaises(ValueError):
                parse(text)
