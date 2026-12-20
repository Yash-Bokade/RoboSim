# RoboSim Engineering Lab

## Start the lab

Use Node.js 24 and a browser with WebGL 2. From the repository root run the following commands.

```sh
cd app
npm ci
npm run build
npm start
```

Open [localhost on port 3030](http://localhost:3030). Keep the repository's `assets/` and `examples/` folders beside `app/` during the build. The Vite build packages the model library, fonts, WebAssembly runtimes and Python standard library. Running the simulator locally needs no API key.

For hot reload use `npm run api` in one terminal and `npm run dev` in a second. Use the Vite URL for development. The browser calls the same-origin API through Vite's proxy.

## Open a lesson

Choose **Examples** in the workspace. Search by title, component or subject and select a card to open an editable copy. The lesson bar contains the goal. Expand it to read the full instructions. Opening a lesson does not start its program. Edit the current copy and reopen the original for comparison. Your local projects stay in **Projects**.

The library has 131 projects across seven subjects. It includes 16 robotics projects, 25 circuits, 27 programming exercises, 16 mechanics rigs, 25 navigation labs, 12 CAD designs and 10 PCB layouts. CAD and PCB exercises open in their respective editors. Check all board designs and footprints before fabrication.

- **Scout 01** is the first project in a fresh workspace. On a returning device use **Projects → Open Scout 01**. Adjust the motor power independently, switch to **Simulate** and check the resulting turn. The programmed Scout lessons add a driver and supply.
- **First Light** uses the original bench assembly. Watch the LED, change the timing in **Code**, or disconnect a wire and measure the result.
- Use a URL ending in `#example=scout` or `#example=bench` to open a fresh classroom exercise. Use **Share** to send an edited project.

## Inspect and use 3D models

Choose **3D models → Detailed parts**. Drag the preview to orbit, inspect contact locations or download the original GLB. **Add to workspace** places the part in the current project. **Open separately** starts a new project with that part. The Build sidebar also lets you search and drag parts directly onto the canvas. The hardware library distinguishes physical contacts from supported circuit pins. A component can have a physical model without a simulated electrical function.

**3D models → IC drafts** loads a searchable catalog of 5,244 KiCad candidates. Select a result to load its individual 3D model and pin list. These are layout references with estimated heights and lead shapes. They do not emulate chip logic or run firmware. See the [library terms](public/drafts/LICENSE.txt) and [hardware credits](public/hardware/CREDITS.txt).

## Experiments

| Goal | Steps | What to check |
| --- | --- | --- |
| Swing a load | Open **Projects → Motor pendulum**. Press **Run** and select the motor. | The 85 g load starts 42 mm off axis. Its initial gravity torque is about −35 mN·m. Reset, choose **Zero g**, and run again. It stays still until you apply power. |
| Spin your model | Open **Project menu → Import**. Choose OBJ, STL or GLB. Select the mesh in Build and choose **+ DC motor**, **+ Servo** or a free shaft. | Choose DC, servo or stepper. Adjust mass, axis, mounting offset and center of mass in **Motor & shaft settings**. The gold marker follows the load's center of mass. |
| Couple a circuit to motion | Open **Wired drive**. Inspect **Wire**, then run the sketch in **Code**. | Pin D13 enables the TB6612FNG. A separate 6 V battery feeds its motor supply. Check the wheel's speed and voltage while the program pulses the enable signal. |
| Stop before a barrier | Open **Obstacle stop → Simulate → Run**. | Two driven wheels approach a barrier and brake near 20 cm. The front sensor reads zero outside the simulator. Open **Code** to inspect the JavaScript or switch to Python or Arduino. Try changing the stopping distance. |
| Deliver packages | Open **Warehouse Rover → Simulate** and run A* navigation. Use **Edit obstacles** with the simulation stopped. | The route updates around shelves. Inspect camera rays, LiDAR, distance, payload and contacts. Download the metrics CSV. |
| Train a policy | Open **Robotics Lab** on a reachable course. Use **Start training**. Wait for a successful greedy route, then **Save training → Test policy → Run**. | Training runs in batches of 500 episodes. Test replays the learned route. Change the fleet size in A* mode to compare up to six rovers. |
| Build a plate | Open **Mechanical CAD**, set dimensions and add mounting holes. Choose **Add to Build**. | Reopen the saved sketch to revise its features. Use **Model** for direct vertex and face edits. A part can also serve as a motor load. |
| Route a board | Wire parts first. Open **PCB designer**, position the footprints, route pads on either copper layer and add vias as needed. | Resolve design checks before exporting the Gerber, solder mask, outline, plated drills and BOM archive. |

### Simulation boundaries

- [Circuit bench](src/circuits/README.md) covers DC nets, RC transients, a behavioral NE555, diode and driver models, short detection and meter assumptions. Fast switching and thermal effects need other validation.
- [Programming](src/runtime/README.md) explains isolated Python and JavaScript, the Arduino and C++ teaching subset and externally compiled Uno HEX and Pico UF2. Run starts one selected virtual controller. An unresponsive program stops at its execution limit. Very short GPIO pulses and some peripherals are outside the model.
- The shaft integrator uses torque about a fixed axis, rotor inertia, viscous damping and an optional single rigid load. It estimates uniform solid mass properties from closed meshes, uses a shell approximation for open meshes and approximates catalog geometry with cylinders or envelopes. Set mass explicitly. A DC motor can coast or brake electrically. Servo and stepper models have torque limits. Housing motion, linked joint chains, load collisions and tire slip are outside this solver.
- The 5 m × 3 m warehouse is planar. Motor drive uses measured shaft speed and wheel radius. The rover has a circular collision boundary and ray-cast sensors. A* uses grid reservations, which can stall on tight courses. Q-learning uses a single robot, discrete cells and payload state. Simulation view changes can restart the live world. Explicitly save a trained policy before leaving.
- The PCB editor uses through-hole and cable breakout patterns. Verify footprint pin numbers, drill sizes, spacing, thermal limits and manufacturer constraints before ordering a board.

## Saving, sharing and exports

The browser uses IndexedDB for local working copies. A local copy remains on that device after sign-out. Use **Account** to register and save a server copy or a new version. **Share** publishes a snapshot on the current server. Recipients open a stopped, independently editable copy. Revoke a link to prevent future reads. Copies already downloaded remain with their recipients. A localhost URL works only on the originating computer. For access from other devices, run a reachable server with persistent storage and HTTPS. Read the [server guide](server/README.md) before deployment.

The editable JSON includes project source, any loaded firmware, geometry, wiring, motor settings, CAD, PCB, course and saved policy. Projects are limited to 8 MiB. OBJ and STL use millimetres by default. GLB uses metres. Imported geometry is welded and centered, with embedded material colors where supported. The single-mesh importer accepts files up to 16 MiB with at most 120,000 vertices and triangles. It omits animation, textures and external resources. GLB, OBJ and STL assembly exports use the rest pose and can exceed the single-mesh import limits. The 26 detailed GLBs in **Import** are available as editable triangle meshes. Choose **3D models** or **Components** instead when a supported part needs circuit pins or a motor shaft. Projects store library references by identifier. GLB assembly exports include the referenced geometry.

## Personal AI

Choose **AI assistant** and select OpenAI, Anthropic, Gemini, OpenRouter, local Ollama or a custom OpenAI-compatible base URL. Enter an available model and your own key as required. Use only endpoints you trust. Provider browser access and CORS support are required. The browser makes direct requests and the provider may charge for usage. Local Ollama needs to allow the app origin. Managed AI and billing are future work.

**Ask** returns text. **Build** proposes changes to parts, positions, wiring, shaft mounts and source code. Review the list and any source before applying. Apply creates one undoable edit, stops the simulation and never starts code. The assistant cannot send a share link or run a program. When a provider returns malformed actions, the editor leaves the project unchanged.

The client keeps credentials and messages in memory. It sends recent chat and the catalog to the selected provider. Sharing part IDs, placement, wiring or active source with the provider requires opting in. Disconnect to clear key and chat. Avoid secrets in programs, prompts, file names or project fields. Review any shared code before pressing Run.

## Checks

Run these from `app/` after building. The browser test starts an isolated local server with an in-memory database and intercepts the test AI provider. It can use `/usr/bin/chromium`, an executable selected with `CHROMIUM_PATH`, or the Playwright browser installed with `npx playwright install chromium`.

```sh
npm test
npm run test:browser
npm run test:gallery
```

The interface adapts the supplied [RoboSim-Frontend reference](https://github.com/Yash-Bokade/RoboSim-Frontend/tree/91c1b54435fac7291507b01e8cf456c9873a190f). Hardware sources, attributions and model review notes are in the [repository guide](../README.md).
