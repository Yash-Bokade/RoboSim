# Programming the virtual controller

Select a file in Code, then press Run. The active file runs on the first supported controller in the Parts list. Switching source restarts the virtual board on the next Run. Step advances the simulation clock. Serial Monitor shows output from the running controller.

| Board | Numbered pin 2 | Logic high |
| --- | --- | --- |
| Arduino Uno | D2 | 5 V |
| Raspberry Pi Pico | GP2 | 3.3 V |
| ESP32 | GPIO2 | 3.3 V |

Use the exposed pins shown in Wire. The circuit solver reads output voltage and supplies input voltage on subsequent simulation ticks. PWM in the teaching APIs supplies mean voltage. A real pulse train, Wi-Fi, USB and additional physical peripherals can behave differently.

## JavaScript

The engine runs synchronous JavaScript in QuickJS. Use simulated timers in place of a busy loop. The board API also exposes digitalRead, digitalWrite, analogRead, analogWrite and millis.

```js
const led = board.pin(13);
setInterval(() => {
  led.toggle();
  console.log(board.rangeMeters());
}, 500);
```

## Python

The local CPython runtime uses Pyodide. The virtual machine module supplies Pin, ADC, PWM and time_pulse_us. Use ordinary calls to sleep, sleep_ms or sleep_us directly or inside named helper functions. These calls yield to the lab clock. Dynamic aliases, calls from methods and async coroutines may bypass the teaching adapter. Use time.ticks_ms() for simulated time.

```python
import board
from machine import Pin
from time import sleep

led = Pin(13, Pin.OUT)
while True:
    led.toggle()
    print(board.range_m())
    sleep(0.5)
```

## Arduino sketches and C/C++

The editor translates a teaching subset into QuickJS. It supports setup, loop, main, simple scalar declarations, ordinary control flow, void helpers, pinMode, digitalRead, digitalWrite, analogRead, analogWrite, pulseIn, millis, delay, Serial and a simplified 5 V Servo adapter. For full compiler semantics, pointers, preprocessor features and other C++ libraries, compile externally and upload a supported image. Numbers in the teaching subset follow JavaScript semantics. Simulated delays have a minimum duration of 1 ms.

Connect a servo's 5V and GND to the Uno, wire its PWM input to D9 and select circuit control in the Inspector. The Servo adapter represents angle by control voltage, with 2.5 V at center and 0 V reserved to release the joint.

```cpp
#include <Servo.h>
Servo arm;
void setup() {
  arm.attach(9);
}
void loop() {
  arm.write(45);
  delay(800);
  arm.write(135);
  delay(800);
}
```

Use rangeMeters() in a sketch to read the virtual forward range in metres. A zero reading indicates no supplied range. pulseIn(pin, HIGH) and machine.time_pulse_us(pin, 1) report idealized round-trip time in microseconds when the simulator supplies an ultrasonic echo on that pin.

## Compiled firmware

Use Upload firmware in Code to select an image up to 2 MiB. The image stays with the project until removed. Press Run to start the matching virtual chip.

| File | Target | Emulated interfaces |
| --- | --- | --- |
| Intel HEX | ATmega328P, up to 32 KiB flash | avr8js core at 16 MHz, GPIO, timers, ADC and UART0 |
| UF2 | RP2040, 256-byte flash blocks and Pico SDK vectors at 0x10000100 | rp2040js Cortex-M0+ core, GPIO and UART0 |

The Pico starts at the image's Thumb reset handler after the boot stage. Firmware requiring physical boot ROM routines, multiple cores or unsupported peripherals may fail. Instruction budgets prevent unbounded work per tick. The emulated clock can lag under load. GPIO is sampled at tick boundaries, so very short pulses may be missed.

## Execution boundaries

Each run gets a new worker. QuickJS has a per-step execution budget and a 16 MiB guest heap limit. Python uses a sandboxed opaque iframe and blob worker with a restrictive network policy. Interpreter assets load from the app on first use. The browser passes only the selected program or firmware and numeric inputs to the worker. A watchdog terminates unresponsive steps. Inspect code and firmware from shared projects before running them.
