# Model review

Build the offline review file with Node.js 20+.

```sh
cd tools/review
npm ci
npm run build
```

Open `dist/model-review.html` from the repository root in a current desktop browser with WebGL 2 and DecompressionStream. The file embeds the renderer, gzip-compressed models, source notes and contact locations. No server or external requests are required. **Export GLB** downloads the original unmodified model. To distribute the models, also keep their reference and license metadata.

The builder reads `assets/*/part.json` and the corresponding `model.glb` in directory order, plus optional `examples/*/assembly.glb` fit samples. For a separate subset, use `node build.mjs path/to/assets path/to/output.html path/to/examples`. Only the starter kit and the example assemblies are embedded. The draft catalog loads separately.

- Drag to orbit, Shift-drag to pan and scroll to zoom. Press **F** to return to the 3D view.
- Press **/** to search, Enter to open the first result and the arrow keys to cycle the current search results.
- Select **Pins** and hover a dot to see its name and its X, Y and Z coordinates in millimetres. The overlay shows every contact including those behind the surface. Use Bottom to inspect the underside.
- Dimensions include leads and protruding connectors. They are computed from the exported meshes in the original X, Y, Z order.

For the optional browser smoke check, make Playwright available in the Node environment and run `node smoke.cjs` here with Chromium installed at `/usr/bin/chromium` or set `CHROMIUM` to its executable. This requires the default starter set. The test loads the HTML contents offline and exercises camera selection, hover, search, downloads, every model and mobile layout.


### Browse the optional package drafts

Run `python3 tools/packages.py` and `python3 tools/bundle.py` at the repository root before building the viewer. It will pick up `dist/robosim-drafts.index.json` automatically. To use a previously generated ZIP, run `python3 tools/bundle.py --index-only` against the matching local archive first.

Open the standalone HTML in a recent desktop browser. Choose **Load draft ZIP**, then select the original `robosim-drafts.zip` from the same build. The browser checks the exact archive size and SHA-256 locally. Only the selected entry is decompressed. Search by symbol or family, e.g. RP2040 or QFN. Use **Back to starter kit** to return to the detailed models. The model notes identify estimated geometry and the original datasheet link. Embedded text labels show the symbol ID. Package drafts may overlap with the starter models.

Run `node archive-smoke.cjs` in this directory after building the full archive and viewer. It checks file rejection, pagination, the RP2040 exposed pad count, exact export and switching back to the kit.
