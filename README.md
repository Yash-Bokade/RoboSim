# RoboSim

A virtual robotics laboratory for students. The first milestone is a 3D component library for designing robots, wiring circuits and testing assemblies.

![RoboSim components rendered from the exported models at a common scale](renders/hardware.png)

## Explore the first collection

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

## Planned lab

The student workspace follows the model review. It will connect mechanical CAD, electronics, PCB design, programming and robotics simulation. Students will be able to save, share, export and remix their projects. The first warehouse mission will ask them to locate and deliver a package.

An optional assistant will propose parts, wiring and code, explain its choices, and preview the build before the student applies one undoable edit. Running code will be separate. Students can bring their own provider key without a RoboSim subscription. The provider may charge for usage. A future paid option will supply AI through RoboSim. The editor and simulator will work without a key.

See the [design brief](docs/figma-make.md) and [AI acceptance scenarios](docs/ai-acceptance.md). Keep API keys, private conversations and student projects out of the source repository.
