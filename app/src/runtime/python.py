"""RoboSim's synchronous teaching API for the embedded CPython worker."""
import ast
import json
import math
import sys
import time
import types

_inputs = {}
_outputs = {}
_now = 0
_next = 0


def _pin(pin):
    name = str(pin).upper()
    if name.isdecimal() and len(name) <= 2:
        return _prefix + name
    if any(name.startswith(p) and name[len(p):].isdecimal() and len(name[len(p):]) <= 2
           for p in ["D", "GP", "A", "GPIO"]):
        return name
    raise ValueError(f"Unknown pin {pin}")


class Pin:
    IN, OUT, OPEN_DRAIN = range(3)
    PULL_UP, PULL_DOWN = range(1, 3)

    def __init__(self, pin, mode=IN, pull=None, *, value=None):
        self.name = _pin(pin)
        self.mode = mode
        self.pull = pull
        if value is not None:
            self.value(value)

    def voltage(self):
        return _outputs.get(self.name, _inputs.get(
            self.name, _rail if self.pull == self.PULL_UP else 0))

    def value(self, value=None):
        if value is None:
            return int(self.voltage() >= _rail / 2)
        _outputs[self.name] = _rail if value else 0

    __call__ = value

    def on(self):
        self.value(1)

    def off(self):
        self.value(0)

    def toggle(self):
        self.value(not self.value())


class ADC:
    def __init__(self, pin):
        self.pin = pin if isinstance(pin, Pin) else Pin(pin)

    def read_u16(self):
        return round(max(0, min(1, self.pin.voltage() / _rail)) * 65535)

    def read(self):
        return self.read_u16() >> 4


class PWM:
    """Duty cycle is represented as mean voltage for the circuit solver."""
    def __init__(self, pin, *, freq=1000, duty_u16=0):
        self.pin = pin if isinstance(pin, Pin) else Pin(pin)
        self.freq(freq)
        self.duty_u16(duty_u16)

    def freq(self, hz=None):
        if hz is None:
            return self._hz
        if hz <= 0:
            raise ValueError("PWM frequency must be positive")
        self._hz = hz

    def duty_u16(self, value=None):
        if value is None:
            return self._duty
        self._duty = min(65535, max(0, value))
        _outputs[self.pin.name] = self._duty * _rail / 65535

    def duty(self, value=None):
        if value is None:
            return self._duty >> 6
        self.duty_u16(round(value * 65535 / 1023))

    def deinit(self):
        self.duty_u16(0)


def _echo(pin, level, timeout_us=1000000):
    name = pin.name if isinstance(pin, Pin) else _pin(pin)
    us = round(_inputs.get("ECHO_" + name, 0) * 2e6 / 343)
    if not level or us <= 0:
        return -2
    return us if us <= timeout_us else -1


board = sys.modules["board"] = types.ModuleType("board")
board.range_m = lambda: max(0, _inputs.get("RANGE_M", 0))
machine = sys.modules["machine"] = types.ModuleType("machine")
machine.Pin, machine.ADC, machine.PWM = Pin, ADC, PWM
machine.time_pulse_us = _echo
sys.modules["utime"] = time
time.ticks_ms = lambda: int(_now)
time.ticks_us = lambda: int(_now * 1000)
time.ticks_diff = lambda end, start: end - start
time.sleep_ms = lambda ms: time.sleep(ms / 1000)
time.sleep_us = lambda us: time.sleep(us / 1e6)

# Yield at ordinary sleep calls so pause, step and accelerated simulation
# advance the same guest program without relying on wall-clock timers.
_units = {"sleep": 1000, "sleep_ms": 1, "sleep_us": 0.001}


def _delay(node):
    if isinstance(node, ast.Name):
        return _units.get(node.id)
    if (isinstance(node, ast.Attribute) and isinstance(node.value, ast.Name)
            and node.value.id in ("time", "utime")):
        return _units.get(node.attr)


class _Pause(ast.NodeTransformer):
    def __init__(self, tasks):
        self.tasks = tasks

    def visit_Call(self, node):
        self.generic_visit(node)
        unit = _delay(node.func)
        if unit is not None:
            if len(node.args) != 1 or node.keywords:
                raise TypeError("Provide a single sleep duration")
            delay = ast.BinOp(node.args[0], ast.Mult(), ast.Constant(unit))
            return ast.copy_location(ast.Yield(delay), node)
        if isinstance(node.func, ast.Name) and node.func.id in self.tasks:
            return ast.copy_location(ast.YieldFrom(node), node)
        return node


def _program(code):
    tree = ast.parse(code, "main.py")
    # Also support direct helper calls like def blink(): ... sleep(1) ...
    tasks = set()
    functions = [n for n in tree.body if isinstance(n, ast.FunctionDef)]
    while True:
        before = len(tasks)
        for fn in functions:
            for node in ast.walk(fn):
                if isinstance(node, ast.Call) and (_delay(node.func) is not None or
                    (isinstance(node.func, ast.Name) and node.func.id in tasks)):
                    tasks.add(fn.name)
                    break
        if before == len(tasks):
            break
    body = _Pause(tasks).visit(tree).body
    module = ast.parse("def _start():\n    if False: yield None")
    module.body[0].body.extend(body)
    scope = {"__name__": "__main__"}
    exec(compile(ast.fix_missing_locations(module), "main.py", "exec"), scope)
    return scope["_start"]()


_task = _program(_source)


def _advance(ms, inputs):
    global _inputs, _now, _next, _task
    _inputs = json.loads(inputs)
    count = 0
    while _task is not None and _next <= ms:
        count += 1
        if count > 1024:
            raise RuntimeError("Too many operations. Add a longer sleep.")
        _now = _next
        try:
            delay = next(_task)
        except StopIteration:
            _task = None
            break
        if not math.isfinite(delay) or delay < 0:
            raise ValueError("Invalid sleep duration")
        _next += max(1, delay)
    _now = ms
    return json.dumps(_outputs, allow_nan=False)
