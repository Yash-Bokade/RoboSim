# RoboSim

Build virtual robots, wire circuits, run programs and test a design in the browser. The [engineering lab](app/README.md) includes the editor, simulation engines, optional personal AI, project storage and sharing.

## Run RoboSim

Use Node.js 24 from the root of this repository.

```sh
cd app
npm ci
npm run build
npm start
```

Open [http://localhost:3030](http://localhost:3030). A new workspace opens **Scout 01**. If you have saved projects, choose **Projects → Open Scout 01**. Press **Run** to spin the wheels, then try another project from **Examples**.

- Browse 131 editable lessons in robotics, circuits, programming, navigation, mechanics, CAD and PCB design. [Scout 01](http://localhost:3030/#example=scout) and [First Light](http://localhost:3030/#example=bench) open directly when your local server is running.
- Choose **3D models** to inspect the 26 detailed parts, their contacts and the 5,244 separate KiCad package drafts. Add a part to a project or open it on its own. The web app loads draft geometry on demand.

Start with **Projects → Motor pendulum** to test an off-center mass in Earth, Moon and zero gravity. Choose **Obstacle stop → Simulate → Run** to drive two wheels from a controller, ultrasonic sensor and H-bridge. Try **Robotics Lab** for A* fleet navigation and reinforcement learning.

See the [experiments, file formats and simulator limits](app/README.md), [circuit solver](app/src/circuits/README.md), [programming guide](app/src/runtime/README.md) and [server deployment notes](app/server/README.md). No API key is required to build or simulate.

![RoboSim components rendered from the exported models at a common scale](renders/hardware.png)

## Offline model review

Download the [private model review release](https://github.com/Yash-Bokade/RoboSim/releases/tag/models-v0.1.0). Open **model-review.html** in a recent desktop browser with WebGL 2. Drag to orbit, zoom with the scroll wheel, and select **Pins** to inspect contacts. **Export GLB** saves the selected model. All rendering runs locally.

| Collection | Contents | What has been checked |
| --- | --- | --- |
| [Starter kit](assets) | 26 individually modeled parts, 656 contact records and 28 mounting points | File integrity, geometry, metadata and selected mechanical interfaces |
| [First light](examples/bench) | Uno R3, breadboard, jumpers, 330 Ω resistor and red LED | Breadboard strip connectivity, polarity and seated contacts |
| [Scout 01](examples/rover) | Two-wheel chassis, gearmotors, caster, controller and ultrasonic sensor | Wheel-to-shaft fit, ground contact and component clearance |
| [Package drafts](catalog) | 5,244 KiCad symbol candidates across 346 footprints and 11 package families | GLB integrity, footprint mapping and consistency with source records |

The viewer includes the starter kit and both static assemblies. For draft parts, choose **Load draft ZIP** and select **robosim-drafts.zip** from the same release. Keep the ZIP intact. Search for RP2040 to see a 56-pin QFN with a central exposed pad.

**The 5,000-part verification milestone remains open.** Drafts have estimated body heights and lead shapes. The printed symbol names are illustrative. Candidate names may overlap with the kit or refer to variants of the same part. Verification requires manufacturer identity, a package drawing, pinout and visual review for each accepted part. No electrical simulation or firmware runs in this model review.

| [Wired LED bench](examples/bench/assembly.glb) | [Scout rover](examples/rover/assembly.glb) |
| --- | --- |
| ![Wired LED circuit](examples/bench/assembly.png) | ![Scout 01](examples/rover/assembly.png) |

## Build and verify

Use Blender 4.3.2, Python 3.10+ with Pillow, and Node.js 20+. The component scripts use right-handed Z-up millimetres. GLBs use Y-up metres. For any metadata point (x, y, z), the glTF point is (x, z, −y) divided by 1,000.

Run the following from the repository root to build the detailed kit, example scenes and optional package archive.

```sh
python3 -m pip install -r tools/requirements.txt
blender -t 2 -b --factory-startup --python-exit-code 1 --python tools/build.py
blender -t 2 -b --factory-startup --python-exit-code 1 --python examples/bench/build.py
blender -t 2 -b --factory-startup --python-exit-code 1 --python examples/rover/build.py
python3 tools/packages.py
python3 tools/bundle.py
npm --prefix tools/review ci
npm --prefix tools/review run build
```

For a quick preview, the checked-in GLBs are ready to use. Run only the two npm commands to build the viewer without the optional archive. To export just one package draft, run `python3 tools/packages.py RP2040`.

```sh
python3 -m unittest discover -s tests -v
npm --prefix tools/validation ci
node tools/validation/validate.mjs assets examples dist/packages
```

See the [modeling guide](tools/MODELING.md), [inventory and attribution](catalog/README.md) and [offline viewer tests](tools/review/README.md). The [KiCad catalog license](catalog/LICENSE.txt) accompanies the draft archive. Source links, approximations and applicable licenses are also recorded in each part.json. The hardware render incorporates the Arduino UNO-TH Rev3e layout by Arduino, adapted under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).

## Project references

See the [design brief](docs/figma-make.md) and [AI acceptance scenarios](docs/ai-acceptance.md). Keep API keys, private conversations and student projects out of the source repository.
