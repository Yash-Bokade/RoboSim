"""Validate candidate payloads against the input snapshot, then publish a portable ZIP."""
import argparse
import hashlib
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


def review_index(target):
    """Index the known ZIP so the viewer can seek directly to one compressed GLB."""
    index = []
    with target.open("rb") as source, ZipFile(source) as archive:
        for item in archive.infolist():
            if not item.filename.endswith(".glb"):
                continue
            if item.compress_type != ZIP_DEFLATED:
                raise ValueError(item.filename)
            source.seek(item.header_offset+26)
            name_size, extra_size = struct.unpack("<HH",source.read(4))
            offset = source.tell()+name_size+extra_size
            path = Path(item.filename)
            index.append([path.stem,path.parent.name,offset,item.compress_size])
        source.seek(0)
        digest = hashlib.sha256()
        for data in iter(lambda: source.read(1024*1024), b''):
            digest.update(data)
    info = dict(rows=index,sha256=digest.hexdigest(),size=target.stat().st_size)
    target.with_suffix(".index.json").write_text(json.dumps(info,separators=(',',':'))+'\n')


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source",type=Path,default=Path('dist/packages'))
    parser.add_argument("--target",type=Path,default=Path('dist/robosim-drafts.zip'))
    parser.add_argument("--index-only",action="store_true")
    args = parser.parse_args()
    if not args.index_only:
        bundle(args.source,args.target)
    review_index(args.target)
