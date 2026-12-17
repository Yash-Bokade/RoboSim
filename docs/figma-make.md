# RoboSim in Figma Make

Choose **GPT 6.3 Astra** in Figma Make if available. Use the first prompt for a new prototype or the second to add AI to an existing one. Use sample data throughout. Keep real API keys out of Figma and the prototype.

## Full prototype

```text
Design an interactive laptop-first prototype of RoboSim, a 3D robotics lab where students build, wire, program and test the same robot. Open directly in the engineering workspace with a project called Warehouse Rover. Make the first screen feel like a student can reach in and turn the wheels.

Art direction
Use Catppuccin Mocha and Tokyo Night. Give the viewport a subtle navy gradient from #11111B to #1A1B26, a fine receding grid, soft shadows and a warm key light. Use #1E1E2E panels, #313244 raised surfaces, #CDD6F4 text, #B4BEFE primary actions, #7DCFFF selection, #A6E3A1 success, #FAB387 warnings and #F38BA8 errors. Pair these colors with icons and text. Use Space Grotesk for headings, Inter for controls and JetBrains Mono for code, pins and dimensions. Aim for a calm, playful workshop with compact tools, generous hit areas, readable labels and concise explanations on demand.

Layout
Design at 1440 × 900 and verify at 1366 × 768. Maximize the 3D canvas. Keep Run and Stop reachable even when the code editor and AI chat are open.
• Top bar — project switcher, editable title, save state, undo/redo, Build, Wire, Code, Simulate, Run/Pause, Reset, Share and Export.
• Left library — searchable categories, filters, favorites, recent parts and model thumbnails. Use representative sample parts from a planned 5,000+ catalog. Include controllers, ICs, breadboards, LEDs, switches, regulators, sensors, motors, batteries, wires and mechanical parts. Show Design, Functional, Analog and Firmware capability labels where supported.
• Center — build a real orbitable Three.js scene. Show a stylized rover with a beveled chassis, rubber wheels, caster, labeled Uno, motor driver, breadboard, curved jumpers and ultrasonic sensor. Include individual pins, metallic contacts, legible markings and a glowing LED. Support orbit, zoom, selection, snapping, a view cube and transform handles.
• Right dock — collapsible Inspector and AI tabs sharing one panel. The Inspector shows dimensions, electrical limits, pinout, mounting points and a short explanation for the selected object.
• Bottom drawer — resizable Console, Serial Monitor, Serial Plotter, Oscilloscope, Logic Analyzer and Problems. Provide a multimeter, signal generator and adjustable supply. Collapse secondary tools on smaller screens.

RoboSim AI
Make AI optional. Manual tools work without an account or API key. Provide two setup options. “Use my key” includes provider and model pickers, a masked demo credential, Test connection and Disconnect. Explain that a real key would live only in session memory and the provider may charge directly. No RoboSim subscription is required. “RoboSim AI” is disabled with “Paid plan coming later”. Use a prefilled fake credential and simulated connection states. Never collect real credentials, call a provider or implement checkout.

Show which model is selected. Let the student review and remove context before sending, including selected parts, wiring, code and serial output. Include Stop generating and Clear chat. Keep credentials and private conversations outside project files, exports and shared links.

Ask mode explains a selection or diagnoses a circuit without changing it. Build mode turns a request into a proposed edit. Include this clickable example in a blank project.
“Build a two-wheel rover with an Uno, add a distance sensor, and write Python to stop 20 cm from an obstacle. Explain why I need a motor driver.”

Show a ghosted 3D preview, parts list, pin connections, code diff and validation result. Explain that the Uno sends control signals while the driver supplies motor current. Show a missing-ground example with the affected pins highlighted. Block Apply until corrected. Let the student revise or discard the draft. Apply commits the entire build as one undoable edit. Keep simulation paused until the student presses Run. Demonstrate the rover stopping and a distance trace reaching 20 cm.

Connected workspaces
• Build — drag and align parts, edit dimensioned sketches, extrude a chassis, cut mounting holes, group objects and add joints. Demonstrate importing a 3D object, setting units and attaching it.
• Wire — select pins, draw colored curved wires and inspect a breadboard circuit. Show an electrical warning and correction. Switch to schematic, PCB routing and 3D board preview with traces, vias, layer controls and design checks.
• Code — resizable editor beside the scene with Python, JavaScript, Arduino C++ and Pico C/C++, autocomplete, diagnostics and serial output. Clicking an error selects the corresponding line or part.
• Simulate — show a warehouse with shelves, packages and a delivery pad. Include obstacle editing, camera view, LiDAR rays, planned route, elapsed time and collision count. Add a fleet view and a reinforcement learning panel with rewards and training controls.
• Projects — recent work, templates, folders, guest saves and private cloud projects. Include a challenge path from a blinking LED to warehouse delivery, with hints, achievements and performance charts.
• Share — show an unlisted, revocable read-only link and a paused recipient preview with Remix. Include an export picker for editable .robosim files, 3D meshes, STEP, KiCad, Gerber, drill files, source code, firmware and reports. Explain which formats preserve editability.

Make the main controls above work using local prototype state. Support keyboard navigation, visible focus, loading, cancel, error and retry states. Clearly label demo AI and simulation results. Walk through two complete flows before finishing. Manually wire an LED, edit code, run and share. Then start blank, request the AI rover, review and revise the preview, apply, undo, redo and run.
```

## Add AI to an existing prototype

```text
Extend the existing RoboSim prototype in its current visual language. Add AI beside Inspector in the same collapsible right dock. Preserve the 3D canvas, existing tools and manual workflows at 1366 × 768.

Offer “Use my key” with provider, model, a masked prefilled fake credential, Test connection and Disconnect. Explain session-only key handling, direct provider charges and no RoboSim subscription. Disable “RoboSim AI” with “Paid plan coming later”. Use only local demo states. Never accept real keys, contact providers or add checkout.

Let students choose which parts, wiring, code and serial excerpts to send. Keep private chats and keys out of saves and shares. Include Stop, Clear, connection errors and retry.

Ask is read-only. Build previews an edit. Demonstrate “Build a two-wheel rover with an Uno, add a distance sensor, and write Python to stop 20 cm from an obstacle. Explain why I need a motor driver.” Show ghost geometry, proposed parts, wiring, code diff and a short explanation. Flag a missing ground, highlight the pins and disable Apply until fixed. Allow revision or discard. Apply is one undoable operation. Require a separate Run click to show the rover stopping at 20 cm. Label AI and simulation results as demos.
```
