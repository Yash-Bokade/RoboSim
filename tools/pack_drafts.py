"""Bundle existing review GLBs into small, independently retrievable web packs.

A GLB from packages.py has a JSON header, a binary mesh shared by the
footprint, then the printed part number as a PNG. Keep the original bytes of
all three segments. A pack stores each distinct mesh just once. The loader
reassembles only the selected part. No CG or font libraries run at build time.
"""
import argparse
import hashlib
import json
from pathlib import Path
import struct
import zlib

ROOT = Path(__file__).resolve().parents[1]
CATALOG = ROOT / "catalog"
PUBLIC = ROOT / "app/public/drafts"
INDEX = ROOT / "app/src/gallery/draftIndex.json"
PER_PACK = 80
# Start and exclusive end of the mesh, start and exclusive end of the header,
# and exclusive end of the PNG. Header and PNG are adjacent in the pack.
OFFSETS = struct.Struct("<5I")


def read_rows(filename):
    with (CATALOG / filename).open(encoding="utf-8") as records:
        return [json.loads(line) for line in records]


def split(glb, part, footprint):
    magic, version, length, json_length, chunk = struct.unpack_from("<4s4I", glb)
    if (magic, version, length, chunk) != (b"glTF", 2, len(glb), 0x4E4F534A):
        raise ValueError(f"Invalid glTF header for {part['id']}")
    doc = json.loads(glb[20:20 + json_length])
    node, = doc["nodes"]
    extra = node["extras"]
    pins = [{"id": str(n), "label": label, "kind": kind, "position": pad[:2] + [0]}
            for n, ((label, kind), pad) in enumerate(zip(part["pins"], footprint["pads"], strict=True), 1)]
    if (node["name"], extra["stage"], extra["package"], extra["source"], extra["pins"]) != (
            part["id"], "draft", part["package"], part["datasheet"], pins):
        raise ValueError(f"Stale metadata or pin map for {part['id']}")
    image, = doc["images"]
    start = 28 + json_length
    end = start + doc["bufferViews"][image["bufferView"]]["byteOffset"]
    if glb[end:end + 8] != b"\x89PNG\r\n\x1a\n":
        raise ValueError(f"Missing PNG for {part['id']}")
    return glb[:start], glb[start:end], glb[end:], extra["heightEstimate"]


def write_pack(name, raw):
    compressed = zlib.compress(raw, 6)
    (PUBLIC / name).write_bytes(compressed)
    return len(raw)


def build(source):
    footprints = {row["id"]: row for row in read_rows("packages.jsonl")}
    parts = sorted(read_rows("candidates.jsonl"), key=lambda row: (row["package"], row["id"]))
    ids = [row["id"] for row in parts]
    if len({name.casefold() for name in ids}) != len(ids):
        raise ValueError("Duplicate catalog ID")
    PUBLIC.mkdir(parents=True, exist_ok=True)
    sizes = []
    digest = hashlib.sha256()
    for first in range(0, len(parts), PER_PACK):
        rows = parts[first:first + PER_PACK]
        raw = bytearray(OFFSETS.size * len(rows))
        meshes = {}
        for i, row in enumerate(rows):
            footprint = footprints[row["package"]]
            glb = (source / footprint["family"] / (row["id"] + ".glb")).read_bytes()
            header, mesh, legend, height = split(glb, row, footprint)
            digest.update(glb)
            footprint["height"] = height
            if mesh not in meshes:
                meshes[mesh] = len(raw), len(raw) + len(mesh)
                raw.extend(mesh)
            h = len(raw)
            raw.extend(header)
            raw.extend(legend)
            OFFSETS.pack_into(raw, i * OFFSETS.size, *meshes[mesh], h, h + len(header), len(raw))
        sizes.append(write_pack(f"models-{len(sizes)}.bin", raw))
    data = json.dumps(dict(parts=parts, footprints=footprints),
                      ensure_ascii=False, separators=(",", ":")).encode()
    catalog_bytes = write_pack("catalog.bin", data)
    index = dict(perPack=PER_PACK, sizes=sizes, catalogBytes=catalog_bytes,
                 sha256=digest.hexdigest(), ids=ids)
    INDEX.parent.mkdir(parents=True, exist_ok=True)
    INDEX.write_text(json.dumps(index, indent=2) + "\n", encoding="utf-8")
    (PUBLIC / "LICENSE.txt").write_bytes((CATALOG / "LICENSE.txt").read_bytes())
    print(f"Packed {len(parts)} GLBs across {len(sizes)} files. SHA-256 {digest.hexdigest()}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", type=Path, default=ROOT / "dist/packages")
    build(parser.parse_args().source)
