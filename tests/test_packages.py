"""Ensure the package compiler preserves the catalog, units, pin order and markings."""
import json
from math import isfinite
from pathlib import Path
import struct
from tempfile import TemporaryDirectory
import unittest

from tools import packages as pkg


def unpack(blob):
    magic, version, size, meta_size, kind = struct.unpack_from("<4sIIII",blob)
    if (magic,version,size,kind) != (b'glTF',2,len(blob),0x4E4F534A):
        raise ValueError("Invalid glTF container")
    end = 20 + meta_size
    doc = json.loads(blob[20:end])
    return doc,blob[end+8:]


class PackageTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.packages = {row['id']: row for row in pkg.read_rows("packages.jsonl")}
        cls.parts = {row['id']: row for row in pkg.read_rows("candidates.jsonl")}

    def test_all_package_envelopes(self):
        for ref, package in self.packages.items():
            with self.subTest(package=ref):
                body, metal, dot, legend = pkg.geometry(package)
                expected = (*package["body"], pkg.HEIGHT[package["family"]])
                xs, zs, ys = zip(*body.positions)
                self.assertAlmostEqual((max(xs)-min(xs))*1000, expected[0])
                self.assertAlmostEqual((max(ys)-min(ys))*1000, expected[1])
                self.assertAlmostEqual(max(zs)*1000,expected[2])
                self.assertTrue(min(y for _,y,_ in metal.positions) <= 1e-8)
                for surface in (body,metal,dot,legend):
                    self.assertLess(max(surface.indices), 65536)
                    self.assertEqual(len(surface.indices)%3,0)
                    self.assertTrue(all(isfinite(v) for p in surface.positions for v in p))

    def test_named_exports(self):
        with TemporaryDirectory() as d:
            dest = Path(d)
            with self.assertRaises(ValueError):
                pkg.build(dest, ["../unsafe"])
            ids = ['ATmega328P-P','NE555P','RP2040','AD7606','1EDN7550B']
            pkg.build(dest,ids)
            for name in ids:
                row = self.parts[name]
                package = self.packages[row["package"]]
                doc, data = unpack((dest/package['family']/(name+'.glb')).read_bytes())
                self.assertEqual(doc["buffers"][0]["byteLength"],len(data))
                self.assertEqual(doc["nodes"][0]["name"],name)
                info = doc["nodes"][0]["extras"]
                self.assertEqual(info["stage"],"draft")
                self.assertEqual(len(info["pins"]),len(row["pins"]))
                for n,p in enumerate(info["pins"]):
                    self.assertEqual(p["id"],str(n+1))
                    self.assertEqual(p["position"],package["pads"][n][:2]+[0])
                    self.assertEqual([p["label"],p["kind"]], row["pins"][n])
                view = doc["bufferViews"][doc["images"][0]["bufferView"]]
                self.assertEqual(data[view["byteOffset"]:][:8],b"\x89PNG\r\n\x1a\n")

    def test_mismatched_pins_refused(self):
        row = self.parts["NE555P"]
        with self.assertRaises(ValueError):
            pkg.generate(dict(row,pins=[]),self.packages[row["package"]],None)
