"""Extract candidate pin maps and footprints from the KiCad 9 libraries.

This is a deliberately narrow importer. Skip unsupported layouts rather than
guessing pin numbers, evaluating external assets or fetching datasheet URLs.
"""
import argparse
from collections import Counter
from functools import cache
import hashlib
import json
from pathlib import Path
import re
from urllib.parse import urlsplit

DEFAULT_OUTPUT = Path(__file__).resolve().parents[1] / "catalog"
TOKEN = re.compile(r'\(|\)|"(?:[^"\\]|\\.)*"|[^\s()"]+')
ESCAPES = {'n': '\n', 'r': '\r', 't': '\t', '"': '"', '\\': '\\'}
LIBRARIES = ("Package_DIP", "Package_SO", "Package_QFP", "Package_DFN_QFN",
             "Package_TO_SOT_SMD")


def parse(text):
    """Read a KiCad s-expression. Quoted strings can contain parentheses."""
    stack = [[]]
    end = 0
    for match in TOKEN.finditer(text):
        if text[end:match.start()].strip():
            raise ValueError("Invalid token")
        end = match.end()
        token = match[0]
        if token == '(':
            node = []
            stack[-1].append(node)
            stack.append(node)
        elif token == ')':
            if len(stack) == 1:
                raise ValueError("Unmatched closing parenthesis")
            stack.pop()
        else:
            if token.startswith('"'):
                token = token[1:-1]
                if '\\' in token:
                    token = re.sub(r'\\(.)', lambda m: ESCAPES.get(m[1], m[0]), token)
            stack[-1].append(token)
    if text[end:].strip() or len(stack) != 1 or len(stack[0]) != 1:
        raise ValueError("Expected exactly one expression")
    return stack[0][0]


def children(node, key):
    return (x for x in node if isinstance(x, list) and x and x[0] == key)


def field(node, key):
    return next(children(node, key), [key])[1:]


def family(footprint):
    library, _, name = footprint.partition(':')
    if library == "Package_DIP" and re.fullmatch(r'DIP-\d+_W[\d.]+mm', name):
        return "DIP"
    if library == "Package_TO_SOT_SMD" and re.fullmatch(
        r'T?SOT-(?:23(?:-[3568])?|143|343_SC-70-4|323_SC-70|353_SC-70-5|363_SC-70-6|553|563|666)', name
    ):
        return name.split('-')[0]
    if library == "Package_QFP" and re.match(r'^[A-Z]*QFP-', name):
        return "QFP"
    if library == "Package_DFN_QFN":
        for kind in ("QFN", "DFN"):
            if re.search(kind + r'-\d+', name):
                return kind
    if library == "Package_SO":
        for kind in ("SOIC", "TSSOP", "SSOP", "MSOP", "SOP"):
            if re.search(kind + r'-\d+', name):
                return kind
        if name.startswith("SO-"):
            return "SOP"


def outline(node):
    """Axis-aligned envelope of the fabrication outline, excluding text."""
    points = []
    for key in ('fp_line', 'fp_rect', 'fp_poly'):
        for primitive in children(node, key):
            if field(primitive, 'layer') != ['F.Fab']:
                continue
            if key == 'fp_poly':
                points.extend(pt[1:3] for pt in children(field(primitive, 'pts'), 'xy'))
            else:
                points.extend(field(primitive, end) for end in ('start', 'end'))
    if not points:
        return None
    x, y = zip(*[tuple(map(float, pt)) for pt in points])
    return ((max(x) + min(x)) / 2, (max(y) + min(y)) / 2,
            round(max(x) - min(x), 6), round(max(y) - min(y), 6))


def package(node, lib_id, kind):
    bounds = outline(node)
    if not bounds:
        return None
    cx, cy, w, h = bounds
    # Reject envelopes that disagree with the footprint's named body size.
    size = re.search(r'_(\d+(?:\.\d+)?)x(\d+(?:\.\d+)?)(?:x[\d.]+)?mm_', lib_id)
    if size and (abs(w - float(size[1])) > .05 or abs(h - float(size[2])) > .05):
        return None
    pads = {}
    for pad in children(node, 'pad'):
        layers = field(pad, 'layers')
        if 'F.Cu' not in layers and '*.Cu' not in layers:
            continue
        if not pad[1].isdecimal() or pad[2] not in ('smd', 'thru_hole'):
            return None
        index = int(pad[1])
        if index in pads:
            return None
        x, y, *angles = map(float, field(pad, 'at'))
        sx, sy = map(float, field(pad, 'size'))
        if angles and angles[0] % 90:
            return None
        if angles and angles[0] % 180:
            sx, sy = sy, sx
        pads[index] = [round(x - cx, 6), round(cy - y, 6), sx, sy]
    if w <= 0 or h <= 0 or len(pads) < 3 or sorted(pads) != list(range(1, len(pads) + 1)):
        return None
    ordered = [pads[i] for i in sorted(pads)]
    sides = ""
    for x, y, _, _ in ordered:
        if x == y == 0:
            sides += "C"
        elif abs(x / w) > abs(y / h) and abs(x) > .33 * w and abs(y) < h / 2:
            sides += "L" if x < 0 else "R"
        elif abs(y / h) > abs(x / w) and abs(y) > .33 * h and abs(x) < w / 2:
            sides += "B" if y < 0 else "T"
        else:
            return None
    regular = r'L+B+R+T+C?' if kind in ('QFP', 'QFN') else r'L+R+C?'
    if not re.fullmatch(regular, sides) or len({tuple(p[:2]) for p in ordered}) != len(ordered):
        return None
    return dict(id=lib_id, family=kind, body=[w, h], sides=sides, pads=ordered)


def pin_map(symbol):
    """Use the normal symbol representation, including common and hidden pins."""
    pins = {}
    for unit in children(symbol, 'symbol'):
        if not unit[1].endswith(('_0', '_1')):
            continue
        for pin in children(unit, 'pin'):
            number, = field(pin, 'number')[:1]
            if not number.isdecimal():
                return {}
            value = [field(pin, 'name')[0], pin[1]]
            if pins.setdefault(int(number), value) != value:
                return {}
    return pins


def library_records(lib, library):
    symbols = {node[1]: node for node in children(lib, 'symbol')}

    @cache
    def resolve(name):
        node = symbols[name]
        base = field(node, 'extends')
        inherited, pins = resolve(base[0]) if base else ({}, {})
        props = {p[1]: p[2] for p in children(node, 'property')}
        if not base or field(node, 'symbol'):
            pins = pin_map(node)
        return {**inherited, **props}, pins

    for name in symbols:
        # Lowercase x often stands for a wildcard in KiCad series designators.
        if ('x' in name or 'XX' in name
                or not re.fullmatch(r'[A-Za-z0-9.+-]+(?:_[A-Za-z][A-Za-z0-9.-]*)?', name)
                or not re.search('[0-9]', name) or not re.search('[A-Za-z]', name)):
            continue
        props, pins = resolve(name)
        fp = props.get('Footprint', '')
        if not family(fp):
            continue
        url = props.get('Datasheet', '')
        parsed = urlsplit(url)
        if (parsed.scheme not in ('http', 'https') or not parsed.hostname
                or parsed.username or re.search(r'\s', url)):
            continue
        if not pins or sorted(pins) != list(range(1, len(pins) + 1)):
            continue
        yield dict(id=name, library=library, package=fp, description=props.get('Description', ''),
                   keywords=props.get('ki_keywords', ''), datasheet=url,
                   pins=[pins[i] for i in sorted(pins)])


def extract(root):
    source_hash = hashlib.sha256()

    def read(path):
        raw = path.read_bytes()
        source_hash.update(path.relative_to(root).as_posix().encode() + b'\0')
        source_hash.update(hashlib.sha256(raw).digest())
        return raw.decode('utf-8')

    @cache
    def footprint(lib_id):
        lib, name = lib_id.split(':')
        if not re.fullmatch(r'[A-Za-z0-9+()._-]+', name):
            return None
        path = root / 'footprints' / f'{lib}.pretty' / f'{name}.kicad_mod'
        if path.is_file():
            return package(parse(read(path)), lib_id, family(lib_id))

    seen = set()
    signatures = set()
    parts = []
    packages = {}
    for path in sorted((root / 'symbols').glob('*.kicad_sym')):
        text = read(path)
        if not any(lib + ':' in text for lib in LIBRARIES):
            continue
        for record in library_records(parse(text), path.stem):
            identifier = record['id'].casefold()
            key = record['package']
            geometry = footprint(key)
            if not geometry or len(geometry['pads']) != len(record['pins']):
                continue
            # Suppress probable package-ordering aliases, even across libraries.
            signature = (key, record['description'], record['keywords'],
                         record['datasheet'], tuple(map(tuple, record['pins'])))
            if identifier in seen or signature in signatures:
                continue
            seen.add(identifier)
            signatures.add(signature)
            packages[key] = geometry
            parts.append(record)
    if not parts:
        raise ValueError(f'No valid KiCad inputs under {root}')
    parts.sort(key=lambda p: p['id'].casefold())
    counts = Counter(packages[p['package']]['family'] for p in parts)
    summary = dict(input_sha256=source_hash.hexdigest(), candidates=len(parts),
                   packages=len(packages), by_family=dict(sorted(counts.items())))
    return parts, [packages[k] for k in sorted(packages)], summary


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--root', type=Path, default=Path('/usr/share/kicad'))
    parser.add_argument('--out', type=Path, default=DEFAULT_OUTPUT)
    parser.add_argument('--check', action='store_true', help='fail on differences, do not write')
    args = parser.parse_args()
    parts, packages, summary = extract(args.root)
    print(json.dumps(summary, indent=2))

    def lines(records):
        return ''.join(json.dumps(row, ensure_ascii=False, separators=(',', ':')) + '\n'
                       for row in records)

    for name, contents in [('candidates.jsonl', lines(parts)), ('packages.jsonl', lines(packages)),
                           ('inventory.json', json.dumps(summary, indent=2) + '\n')]:
        path = args.out / name
        if args.check:
            if not path.is_file() or path.read_bytes() != contents.encode():
                raise SystemExit(f'Missing or stale {path}')
        else:
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(contents.encode())


if __name__ == '__main__':
    main()
