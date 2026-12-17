# Model review

Build the offline review file with Node.js 20+.

```sh
cd tools/review
npm ci
npm run build
```

Open `dist/model-review.html` from the repository root in a current desktop browser with WebGL 2 and DecompressionStream. The file embeds the renderer, gzip-compressed models, source notes and contact locations. No server or external requests are required. **Export GLB** downloads the original unmodified model. To distribute the models, also keep their reference and license metadata.

The builder reads `assets/*/part.json` and the corresponding `model.glb` in directory order, plus optional `examples/*/assembly.glb` fit samples. For a separate subset, use `node build.mjs path/to/assets path/to/output.html path/to/examples`. Keep the full component inventory separate from this review set. The file size scales with the selected models.

- Drag to orbit, Shift-drag to pan and scroll to zoom. Press **F** to return to the 3D view.
- Press **/** to search, Enter to open the first result and the arrow keys to cycle the full list.
- Select **Pins** and hover a dot to see its name and its X, Y and Z coordinates in millimetres. The overlay shows every contact including those behind the surface. Use Bottom to inspect the underside.
- Dimensions include leads and protruding connectors. They are computed from the exported meshes in the original X, Y, Z order.

For the optional browser smoke check, make Playwright available in the Node environment and run `node smoke.cjs` here with Chromium installed at `/usr/bin/chromium` or set `CHROMIUM` to its executable. This requires the default starter set. The test loads the HTML contents offline and exercises camera selection, hover, search, downloads, every model and mobile layout.
