# Circuit bench

In Wire, click two pin labels or drag one to the other. Hover a terminal to see its voltage relative to that island's local ground. Open **Breadboard contacts** to choose any of 400 positions. Each numbered column connects A–E together and F–J together on separate strips. The N+, N−, S+ and S− rails are independent. The + and − shortcuts select the north rails.

Select a part and open **Circuit** in the inspector. The meter reads the positive probe minus the negative probe. An isolated reading means there is no return path between those terminals. The current readout shows output current for a selected supply or driven pin, or current through the part. Model settings include Ω, µF, battery voltage, LED series resistance and switch state. Use a series resistor to protect a bare LED. Change the series field to zero to model a bare LED when using an external resistor.

The oscilloscope records one chosen pin at simulation updates. The serial plotter extracts the first number per message, such as `distance: 35.7 cm`. Both retain at most 300 samples. Problems reports overcurrent, reverse bias and shorts. If a short blocks Run, select the fault in Wire to locate a lead on the shortest conducting path.

## Solver assumptions

- Conductors, closed switches and jumper wires have zero resistance. PCB net extraction leaves switches open. The circuit solver uses sparse nodal elimination, selecting one voltage reference per isolated network.
- Boards supply their labeled fixed rails through 0.05 Ω. GPIO pins remain high impedance until driven, then use a 25 Ω Thevenin source. Battery internal resistance is 0.08 Ω. An LED uses a piecewise 2 V forward threshold, a 10 Ω slope and the chosen series resistance. Starter LEDs include 220 Ω.
- Idle preview computes DC operating points. Running starts capacitors uncharged, then integrates by backward Euler. The NE555 is a behavioral threshold, latch and discharge model. Circuits faster than the simulation steps will alias.
- For the TB6612FNG, connect VCC and VM, share GND, assert STBY, set direction with AIN1/AIN2 or BIN1/BIN2, and drive PWMA or PWMB. The bridge uses cycle-averaged PWM and two 0.35 Ω switches. Motor winding resistance is 6 Ω with opposing back EMF from the preceding mechanics update. Select circuit control on the motor to couple it to the shaft. A powered servo interprets its PWM control as an average voltage.
- This educational model omits thermal failure, parasitic components, transistor internals, exact PWM edges and high-frequency effects. Compare physical designs against device datasheets before construction.
