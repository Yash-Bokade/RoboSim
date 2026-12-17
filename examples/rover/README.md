# Scout 01

[Open the mechanical assembly](assembly.glb) · [View the render](assembly.png)

![Scout rover with an Uno, a forward-facing ultrasonic module and two spoked drive wheels](assembly.png)

This is a static fit study for the RoboSim library. A laminated deck carries the [Uno R3](../../assets/uno-r3/part.json) on four standoffs and the [HC-SR04](../../assets/hc-sr04/part.json) on two raised towers. Two [TT gearmotors](../../assets/tt-motor/part.json) sit in underslung clamps. Each [63 mm wheel](../../assets/tt-wheel/part.json) seats on the outer double-flat shaft. A 20 mm ball caster supports the tail. The script reads the four exported GLBs, their mounting points and the shaft profile from the library.

The Blender fixture uses millimetres with +Z up and −Y forward. The GLB uses metres with +Y up and +Z forward. Wheel centres are 123.2 mm apart. Each wheel and its corresponding output shaft share the same pivot on the seat, with the axis pointing outwards.

## Rebuild and check

Run from the repository root with Blender 4.3. The first command exports and reimports the model, then tests the mesh placements. The second renders the exported GLB.

```sh
blender -b -t 1 --factory-startup --python-exit-code 1 --python examples/rover/build.py
blender -b -t 2 --factory-startup --python-exit-code 1 --python examples/rover/preview.py
```

The checks compare axle and hub origins, verify ground contact for both tyres and the caster, and check each wheel against all other meshes for intersecting triangles. They also check the motor cases, sonar and controller against the chassis.

These are static mesh checks in the displayed pose. Threads, the layered chassis, brackets, hardware and caster internals are illustrative. There is no battery, power regulation, motor driver, wiring or control program in this assembly. Electrical behavior, motion under load, structural strength and fabrication tolerances remain untested.

## Credits

The assembly and image include the RoboSim adaptation of the [Arduino UNO-TH Rev3e layout](https://docs.arduino.cc/hardware/uno-rev3/) by Arduino. The integrated assembly and image are distributed under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). The component records linked above document sources and simplifications.
