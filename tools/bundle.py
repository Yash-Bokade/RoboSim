"""Validate candidate payloads against the input snapshot, then publish a portable ZIP."""
import argparse
import json
from pathlib import Path
import struct
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

from packages import CATALOG, read_rows


def bundle(source, target):
    parts = list(read_rows("candidates.jsonl"))
    packages = {p["id"]:p for p in read_rows("packages.jsonl")}
    with ZipFile(target.with_suffix(".partial"), "w") as archive:
        def add(name, data):
            entry = ZipInfo(name)
            entry.compress_type = ZIP_DEFLATED
            entry.external_attr = 0o100644 << 16
            archive.writestr(entry,data)

        for name in ("LICENSE.txt","README.md","inventory.json","packages.jsonl","candidates.jsonl"):
            add(name,(CATALOG/name).read_bytes())
        for row in parts:
            ref = row["package"]
            pkg = packages[ref]
            path = Path(pkg["family"],row["id"]+".glb")
            glb = (source/path).read_bytes()
            size, = struct.unpack_from("<I",glb,12)
            doc = json.loads(glb[20:20+size])
            node, = doc["nodes"]
            extra = node["extras"]
            pins = [dict(id=str(i),position=pad[:2]+[0],label=label,kind=kind)
                    for i,(pad,(label,kind)) in enumerate(zip(pkg["pads"],row["pins"],strict=True),1)]
            if (node['name'],extra['package'],extra['pins'],extra['stage'],extra['source']) != (
                    row['id'],ref,pins,'draft',row['datasheet']):
                raise ValueError(f"Stale or inconsistent model {path}")
            add(path.as_posix(),glb)
    target.with_suffix(".partial").replace(target)
    print(f"Checked and packed {len(parts)} draft GLBs into {target}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source",type=Path,default=Path('dist/packages'))
    parser.add_argument("--target",type=Path,default=Path('dist/robosim-drafts.zip'))
    args = parser.parse_args()
    bundle(args.source,args.target)
