# First light

[Open the assembled model](assembly.glb) to inspect an Arduino Uno R3, a 400-point breadboard, a 330 Ω resistor and a 5 mm red LED. The two curved jumpers connect the circuit to digital pin 13 and ground.

![Assembled Uno and LED circuit](assembly.png)

## Follow the current path

With D13 configured as an output and driven high, current flows through the resistor into the LED anode. The cathode returns to ground. Each row below describes a group of electrically connected breadboard holes. For example, j8 and h8 share one strip under the plastic.

| Strip | First hole | Second hole |
| --- | --- | --- |
| 8 | j8 · amber lead from D13 | h8 · resistor pin 1 |
| 12 | h12 · resistor pin 2 | f12 · LED anode (A) |
| 13 | f13 · LED cathode (K) | j13 · blue lead to GND beside D13 |

## Rebuild and inspect

Run from the repository root with Blender 4.3 and the checked-in GLBs.

```sh
blender -b --factory-startup --python-exit-code 1 --python examples/bench/build.py
blender -b --factory-startup --python-exit-code 1 --python tools/render.py -- examples/bench/assembly.glb --out examples/bench --dark --width 1000 --samples 42
```

The build seats parts using catalog pin coordinates, checks 0.001 mm anchor agreement, and checks the occupied holes, three distinct strips, LED polarity and resistor value. It rejects intersections between separate components except for mating pairs such as the Uno and its mounting screws. Connector clips and hidden sockets use simplified geometry. Manufacturing tolerances require separate validation.

Exported nodes include the component identifiers, breadboard positions and jumper endpoints in glTF extras. The static scene illustrates the wiring. The LED material is illustrative and no firmware, power supply or electrical simulation runs here.

## Attribution

The assembly's board layout adapts Arduino UNO-TH Rev3e by Arduino, with stylized geometry, new legends and added wiring. See the [original board](https://docs.arduino.cc/hardware/uno-rev3/) and [component metadata](../../assets/uno-r3/part.json). The adapted model and render use [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).
