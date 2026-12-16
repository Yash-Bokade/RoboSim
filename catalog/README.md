# KiCad candidate inventory

The snapshot has **5,244 candidate symbols mapped to 346 footprint IDs** in 11 package families. Every entry has a pin map, pad positions and a datasheet URL. This is a research queue. No entry earns a verified model or simulation badge from extraction alone.

## Reading the records

Each line of `candidates.jsonl` describes one symbol. Look up its `package` in `packages.jsonl` by `id`. Both files use UTF-8. All coordinates are millimetres in top view, with +X to the right, +Y up, and the fabrication outline centered at zero. For pin number *n*, access array index *n − 1* in each of the following fields.

| Field | Meaning |
| --- | --- |
| Candidate `id`, `library` | Exact KiCad symbol name and source library. Names may contain package suffixes. |
| Candidate `description`, `keywords`, `datasheet` | Source metadata. Links are retained as provided and may be stale. |
| Candidate `pins` | Pairs of KiCad pin name and electrical type. Names retain KiCad markup. |
| Package `family`, `body` | Normalized package group and fabrication envelope width and length. |
| Package `pads` | Arrays of x, y, copper width and copper height after rotation into board axes. |
| Package `sides` | One character per pin. L, B, R and T indicate left, bottom, right and top in counterclockwise order. C marks a centered exposed pad. |

For example, NE555P pin 1 maps to GND at (−3.81, 3.81) and pin 8 to VCC at (3.81, 3.81). RP2040 pin 57 is its exposed ground pad. A footprint defines PCB lands. Lead dimensions, body height, surface details and mechanical tolerances still require package drawings.

## Selection and review

The extractor resolves inherited symbols and combines their ordinary units. It filters likely wildcards, requires an HTTP(S) datasheet and a local package footprint, and checks that numbered pins and pads match exactly. The accepted layouts have contiguous 1-based numbering, distinct pad centers and regular side order. It skips unsupported package types, duplicate pad numbers, off-center thermal pads and non-orthogonal rotations.

Names are unique ignoring case. Equal package, description, keywords, datasheet and pin data are collapsed into one candidate. This heuristic can merge real variants or miss aliases. Before promotion, confirm the manufacturer and exact orderable part number, resolve family labels and aliases, check dimensions and pinout against current manufacturer documentation, then review the rendered model. Treat URL and text fields as third-party data.

## Reproduction

Use Python 3.10+ with the standard library. The extraction snapshot uses Debian packages `kicad-symbols` and `kicad-footprints`, both version `9.0.2-1`. The checked-in data tests require only Python. Run from the repository root.

```sh
python3 -m unittest discover -s tests -p test_inventory.py -v
python3 tools/inventory.py --check
```

To regenerate, run `python3 tools/inventory.py`. Use `--root /path/to/kicad` for a different directory containing `symbols/` and `footprints/`, and `--out /path/to/review` to keep a separate copy. The input SHA-256 in `inventory.json` covers each relative path, a null byte and the binary SHA-256 of its contents in deterministic read order. The extractor reads only local sources.

## Attribution and license

The symbol and footprint records adapt the [KiCad symbol libraries](https://gitlab.com/kicad/libraries/kicad-symbols) and [KiCad footprint libraries](https://gitlab.com/kicad/libraries/kicad-footprints), © 2025 KiCad Community. RoboSim filtered records, resolved inheritance, joined pin data, transformed coordinates and classified packages. This catalog data is distributed under [CC BY-SA 4.0 with KiCad's library exception](LICENSE.txt). Retain this attribution and license when redistributing the adapted library data. See [KiCad licensing](https://www.kicad.org/libraries/license/) for the electronic design exception.
