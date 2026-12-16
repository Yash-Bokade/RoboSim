"""Arduino Uno R3, DIP version. Original stylized model in millimetres.

Placement reference: Arduino A000066, UNO-TH_Rev3e.brd. This model adapts
the board dimensions and component layout under CC BY-SA 4.0.
https://docs.arduino.cc/hardware/uno-rev3/
https://creativecommons.org/licenses/by-sa/4.0/
"""

from math import cos, radians, sin

import bpy
from kit import *

WIDTH, HEIGHT, PCB = 68.58, 53.34, 1.6
HEADER_TOP = PCB + 8.5
PITCH = 2.54
MOUNTS = [(13.97, 2.54), (15.24, 50.8), (66.04, 35.56), (66.04, 7.62)]
TOP_LEFT = ("SCL", "SDA", "AREF", "GND", "D13", "D12", "D11", "D10", "D9", "D8")
TOP_RIGHT = ("D7", "D6", "D5", "D4", "D3", "D2", "D1", "D0")
POWER = ("NC", "IOREF", "RESET", "3V3", "5V", "GND1", "GND2", "VIN")
ANALOG = ("A0", "A1", "A2", "A3", "A4", "A5")
PWM = {"D3", "D5", "D6", "D9", "D10", "D11"}
ALIASES = {"D0": "RX", "D1": "TX", "D10": "SS", "D11": "MOSI",
           "D12": "MISO", "D13": "SCK", "A4": "SDA", "A5": "SCL"}
NETS = {"SDA": "A4", "SCL": "A5", "GND1": "GND", "GND2": "GND", "IOREF": "5V"}
SILK = "#eefcf2"
DARK = "#1a2331"
PLASTIC = "#263141"


def at(x, y, z):
    """Convert from board drawing coordinates to the model origin."""
    return (round(x - WIDTH / 2, 4), round(y - HEIGHT / 2, 4), z)


def mesh(name, vertices, faces, material):
    data = bpy.data.meshes.new(name)
    data.from_pydata(vertices, [], faces)
    data.update()
    obj = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(obj)
    data.materials.append(material)
    return obj


def arc(x, y, start):
    return [(x + cos(radians(a)), y + sin(radians(a)))
            for a in range(start, start + 91, 15)]


def bridge(index, count):
    """Connect two adjacent, equally sized rings of vertices."""
    for i in range(count):
        a = index + i
        b = index + ((i + 1) % count)
        yield (a, b, b + count, a + count)


def board():
    outline = (arc(1, 1, 180) + arc(65.04, 1, 270) +
               [(66.04, 2.54), (68.58, 5.08), (68.58, 37.846),
                (66.04, 40.386), (66.04, 51.816), (64.516, 53.34)] +
               arc(1, 52.34, 90))
    n = len(outline)
    faces = [tuple(reversed(range(n))), tuple(range(n, 2 * n)), *bridge(0, n)]
    obj = mesh("FR4 / stepped outline", [at(x, y, z) for z in (0, PCB) for x, y in outline],
               faces, mat("Teal solder mask", "#007e91", 0.05, 0.34))
    drill(obj, [(*at(x, y, 0)[:2], 1.6) for x, y in MOUNTS], bevel=0.06)
    for i, (x, y) in enumerate(MOUNTS):
        mount(f"H{i + 1}", at(x, y, 0), 3.2)
        for z in (PCB + 0.012, -0.012):
            ring("Silk / mounting keepout", at(x, y, z), 2.04, 1.94, 0.02, SILK)

    # A restrained routing motif under the solder mask. Not a fabrication layout.
    for i in range(12):
        x = 28.956 + PITCH * i + (1.524 if i >= 6 else 0)
        x2 = 32.385 + PITCH * i
        bend = 45.5 - (i % 6) * 0.58
        for z in (1.53, 0.07):
            wire("Fanout", [at(x, 50.8, z), at(x, bend, z),
                            at(x2, bend - (x2 - x), z), at(x2, 20.193, z)],
                 0.085, "#16869a" if z > 1 else "#278c97")
        x = 30.48 + PITCH * i + (PITCH if i >= 7 else 0)
        x2 = 29.845 + PITCH * i
        wire("Return routes", [at(x, 2.54, 0.085), at(x, 4.3, 0.085),
                               at(x2, 4.3 + x - x2, 0.085), at(x2, 12.573, 0.085)], 0.1, "#239199")
    for x, y in [(10, 24), (15, 18), (27, 17), (32.2, 27), (44, 40),
                 (13, 28), (17.5, 31), (36.8, 9.5), (47, 9.5), (61, 24)]:
        ring("Via", at(x, y, 1.62), 0.27, 0.15, 0.04, "#56b1a9", n=12)
        cyl("Via core", at(x, y, 1.62), 0.15, 0.04, "#194a58", n=12)
    label("UNO   /   REV 3", at(40, 31, -0.035), 3.3, SILK, (180, 0, 0))
    label("A000066     •     16 MHz", at(40, 27.5, -0.035), 1.55, SILK, (180, 0, 0))


def solder(x, y, tin):
    cyl("Tinned pad", at(x, y, -0.05), 0.82, 0.1, tin, n=12)
    sphere("Solder fillet", at(x, y, -0.095), (0.68, 0.68, 0.58), tin, n=8)
    box("Terminal tail", at(x, y, -0.48), (0.48, 0.48, 0.96), tin)


def female_socket(x, y, housing, contact):
    # Hollow funnel with a real square entry and a recessed contact.
    corners = [(-1, -1), (1, -1), (1, 1), (-1, 1)]
    profile = [(1.265, PCB), (1.265, 9.905), (1.13, HEADER_TOP),
               (0.865, HEADER_TOP), (0.525, 9.66), (0.525, 6.9)]
    vertices = [at(x + u * w, y + v * w, z) for w, z in profile for u, v in corners]
    faces = [tuple(reversed(range(4))), tuple(range(20, 24))]
    for j in range(5):
        faces.extend(bridge(j * 4, 4))
    mesh("Socket / square entry", vertices, faces, housing)
    for side in (-1, 1):
        box("Recessed contact", at(x + side * 0.475, y, 8.1), (0.1, 0.85, 2.4), contact)


def headers(tin, contact):
    housing = mat("PA66 socket", "#17212c", 0.03, 0.38)
    for group, names, x0, y in [("IOH", TOP_LEFT, 18.796, 50.8),
                                 ("IOL", TOP_RIGHT, 45.72, 50.8),
                                 ("POWER", POWER, 27.94, 2.54),
                                 ("AD", ANALOG, 50.8, 2.54)]:
        digital_row = y > 20
        for i, name in enumerate(names):
            x = x0 + PITCH * i
            female_socket(x, y, housing, contact)
            solder(x, y, tin)
            kind = ("ground" if name.startswith("GND") else "reserved" if name == "NC"
                    else "power" if name in ("5V", "3V3", "VIN", "IOREF")
                    else "digital" if name.startswith("D") else "analog" if name in ANALOG
                    else "signal")
            pin(name, at(x, y, HEADER_TOP), kind, group=group,
                pad=len(names)-i if digital_row else i+1, net=NETS.get(name, name),
                pwm=name in PWM, aliases=[ALIASES[name]] if name in ALIASES else [])
            legend = {"GND1": "GND", "GND2": "GND", "3V3": "3V3", "NC": "-",
                      "D0": "RX 0", "D1": "TX 1"}.get(name, name.removeprefix("D"))
            if name in PWM:
                legend = "~" + legend
            size = 1.17 if len(legend) >= 4 else 1.44
            # ICSP1 occupies the PCB below SCL and SDA.
            if name not in ("SCL", "SDA"):
                label(legend, at(x, 47.26 if digital_row else 6.18, 1.645), size, SILK, (0, 0, 90))
            label(legend, at(x, y - 1.275, 5.87), size, SILK, (90, -90, 0))

    # 2x3 male programming connectors. Pin 1 differs on the two controllers.
    for group, x, y in [("ICSP", 64.897, 27.94), ("ICSP1", 18.288, 46.228)]:
        primary = group == "ICSP"
        for i, role in enumerate(["MISO", "5V", "SCK", "MOSI", "RESET", "GND"]):
            dx, dy = (i // 2 - 1) * PITCH, (i % 2 - 0.5) * PITCH
            xx, yy = (x + dy, y - dx) if primary else (x - dx, y - dy)
            box("ICSP insulation", at(xx, yy, 2.87), (2.53, 2.53, 2.54), DARK, 0.24)
            box("ICSP post", at(xx, yy, 6.95), (0.63, 0.63, 6.4), contact, 0.08)
            solder(xx, yy, tin)
            net = {"MISO": "D12", "SCK": "D13", "MOSI": "D11"}.get(role, role)
            if not primary and role not in ("GND", "5V"):
                net = role + "2"
            pin(f"{group}.{role}", at(xx, yy, 10.15),
                {"5V": "power", "GND": "ground"}.get(role, "signal"),
                group=group, pad=i + 1, net=net)
        cyl(group + " pin 1 dot", at(x - 2.15, y + 4.47, 1.63) if primary
            else at(x + 4.38, y + 1.25, 1.63), 0.32, 0.04, SILK)
    for i in (-1, 1):
        for j in (-1, 1):
            x, y = 19.558 + i * 1.27, 41.148 + j * 1.27
            ring("Unpopulated JP2", at(x, y, 1.63), 0.92, 0.49, 0.06, tin, n=16)
            cyl("JP2 bore", at(x, y, 1.62), 0.49, 0.04, DARK, n=16)


def cpu(tin):
    cx, cy = 46.355, 16.383
    box("DIP28 socket", at(cx, cy, 3.16), (35.8, 9.7, 3.12), "#141c25", 0.25)
    for side in (-1, 1):
        for i in range(14):
            x, y = 29.845 + PITCH * i, cy + 3.81 * side
            box("Socket shoulder", at(x, y, 4.46), (2.08, 1.98, 1.03), PLASTIC, 0.11)
            box("DIP leg", at(x, y, 5.94), (1.11, 0.28, 2.13), tin, 0.065)
            box("DIP knee", at(x, y - side * 0.41, 6.96), (1.11, 0.98, 0.27), tin, 0.065)
            solder(x, y, tin)
    body = box("ATmega328P-PU", at(cx, cy, 7.19), (35.6, 6.42, 3.64), "#202735")
    drill(body, [(*at(cx + 17.8, cy, 0)[:2], 0.95)], bevel=0.215)
    cyl("Pin 1 mould", at(cx + 15.7, cy + 1.85, 9.02), 0.54, 0.03, "#121721")
    label("ATMEGA328P-PU", at(cx, cy + 0.82, 9.03), 2.07, "#bec6cc")
    label("AVR   |   16 MHz", at(cx, cy - 1.24, 9.03), 1.23, "#9caabd")


def connectors(tin, brass):
    # USB Type B with a keyed, open mouth and four contacts.
    metal = mat("Nickel shield", "#cbd8e3", 0.78, 0.28)
    outline = [(-5.9, 1.6), (5.9, 1.6), (5.9, 10.7),
               (4.1, 12.5), (-4.1, 12.5), (-5.9, 10.7)]
    vertices = [at(x, 38.1 + y * f, (z - 7.05) * f + 7.05)
                for x, f in [(-6.34, 1), (9.41, 1), (9.41, 0.93), (-6.34, 0.93)]
                for y, z in outline]
    faces = [face for i in range(4) for face in bridge(i * 6, 6)]
    mesh("USB-B shell", vertices, [tuple(v % 24 for v in f) for f in faces], metal)
    box("USB dielectric", at(6.43, 38.1, 6.35), (5.8, 10.52, 8.55), "#c7cfd6", 0.25)
    box("USB tongue", at(-0.56, 38.1, 6.74), (8.3, 5.6, 3.05), "#ebf0f3", 0.18)
    for dx in (-1.25, 1.25):
        for dy in (-1.54, 1.54):
            box("USB spring", at(-0.46, 38.1 + dx, 6.74 + dy), (7.5, 0.73, 0.1), brass)
    for s in (-1, 1):
        box("USB latch", at(0.4, 38.1 + s * 2.17, 12.509), (4.4, 0.64, 0.04), DARK)
        box("USB retainer", at(0.75, 38.1 + s * 2.17, 12.56), (3.7, 0.45, 0.12), metal)
        box("USB flange", at(3.81, 38.1 + s * 6, 2.25), (2.4, 0.56, 1.3), metal, 0.15)
        solder(3.81, 38.1 + s * 6, tin)
        for x in (6.52, 8.52):
            solder(x, 38.1 + s * 1.25, tin)

    # 2.1 mm coaxial DC inlet.
    box("DC jack base", at(4.94, 7.798, 3.12), (13.45, 9, 3.04), DARK, 0.25)
    box("DC jack back", at(9.92, 7.798, 6.97), (3.5, 8.98, 10.74), DARK, 0.33)
    ring("DC sleeve", at(3.21, 7.798, 7.67), 4.43, 3.01, 10, DARK, (0, 90, 0))
    ring("DC rim", at(-0.38, 7.798, 7.67), 4.51, 3.01, 2.9, PLASTIC, (0, 90, 0))
    cyl("DC center contact", at(3.85, 7.798, 7.67), 1.04, 9.82, tin, 0.28, (0, 90, 0))
    for x, y in [(5.69, 8.31), (11.68, 8.31), (8.69, 3.3)]:
        solder(x, y, tin)


def peripherals(tin):
    box("Reset switch", at(6.35, 49.403, 2.6), (6.45, 5.1, 2), DARK, 0.3)
    box("Switch cover", at(6.35, 49.403, 3.75), (6.05, 4.9, 0.35), tin, 0.11)
    for i in (-1, 1):
        for j in (-1, 1):
            cyl("Heat stake", at(6.35+i*2.35, 49.403+j*1.75, 4.04), 0.39, 0.25, DARK, 0.08, n=12)
            box("Switch lead", at(6.35+i*3.73, 49.403+j*1.65, 1.78), (1.3, 0.8, 0.36), tin)
    cyl("Reset button", at(6.35, 49.403, 4.84), 1.68, 1.9, "#eb3d51", 0.21)
    label("RESET", at(6.35, 45.21, 1.63), 1.42, SILK)

    for x in (18.415, 25.527):
        y = 9.144
        box("Capacitor seat", at(x, y, 1.97), (6.5, 6.5, 0.74), DARK, 0.6)
        cyl("Aluminium can", at(x, y, 4.9), 3.15, 5.51, tin, 0.18)
        ring("Crimp", at(x, y, 3.26), 3.17, 3.08, 0.25, "#697483")
        label("47", at(x, y + 0.81, 7.69), 1.64, DARK)
        label("25V", at(x, y - 0.65, 7.69), 1.27, DARK)
        box("Polarity stripe", at(x - 2.24, y, 7.67), (0.98, 2.96, 0.032), DARK)
    box("Rectifier M7", at(21.59, 2.794, 2.72), (4.7, 3.37, 2.24), DARK, 0.2)
    box("Cathode", at(20.1, 2.794, 3.85), (0.45, 3.03, 0.03), SILK)
    label("M7", at(21.98, 2.794, 3.86), 1.4, SILK)
    for s in (-1, 1):
        box("Rectifier lead", at(21.59 + s * 2.59, 2.794, 1.91), (0.98, 2, 0.63), tin)
    box("Regulator tab", at(4.82, 17.399, 2.03), (2.75, 3.67, 0.86), tin, 0.12)
    box("NCP1117", at(7.747, 17.399, 2.58), (3.74, 6.61, 1.96), DARK, 0.2)
    label("1117", at(7.747, 17.399, 3.58), 1.4, SILK, (0, 0, 90))
    for i in range(3):
        box("Regulator lead", at(10.33, 15.099 + 2.3 * i, 2.05), (1.97, 0.8, 0.9), tin)
    box("Quartz", at(18.923, 26.162, 2.57), (10.86, 4.66, 1.94), tin, 0.92)
    label("16.000", at(18.923, 26.162, 3.57), 1.61, DARK)
    box("Ceramic resonator", at(41.275, 24.892, 2.22), (3.48, 1.5, 1.24), tin, 0.19)

    for x, y, count, width, height in [(19.939, 34.671, 8, 5, 5),
                                        (19.05, 20.32, 4, 3.05, 3.05),
                                        (21.971, 15.24, 3, 1.76, 2.92),
                                        (8.128, 26.543, 3, 1.73, 2.96)]:
        box("Semiconductor body", at(x, y, 2.19), (width, height, 1.18), DARK, 0.16)
        for side in (-1, 1):
            for i in range(count):
                shift = (i - (count-1)/2) * (height / (count + 1))
                if count == 3 and ((x < 10 and (i == 1) != (side == 1)) or
                                   (x > 10 and i == 1 and side == 1)):
                    continue
                box("Lead", at(x+side*(width/2+0.27), y+shift, 1.84), (0.78, 0.32, 0.47), tin)
                if count == 8:
                    box("Lead", at(x+shift, y+side*(height/2+0.27), 1.84), (0.32, 0.78, 0.47), tin)
    label("16U2", at(19.939, 34.671, 2.8), 1.4, "#9ba8b7")
    cyl("USB bridge pin 1", at(18.27, 36.41, 2.81), 0.28, 0.03, "#a6acb7", n=12)

    for x, y in [(12.7, 41.91), (12.7, 39.37), (12.7, 33.655), (12.065, 29.845),
                 (16, 29.591), (19.05, 29.591), (22.225, 29.591), (27.94, 44.45),
                 (27.94, 31.496), (27.94, 29.845), (41.275, 22.733), (45.72, 22.86),
                 (39.116, 8.128), (44.323, 10.541), (25.52, 15.36)]:
        box("Chip ceramic", at(x, y, 1.96), (1.05, 0.83, 0.72), "#c58a50", 0.09)
        for s in (-1, 1):
            box("SMD terminal", at(x+s*0.71, y, 1.96), (0.42, 0.9, 0.72), tin, 0.08)
    for x, y in [(12.827, 36.83), (27.94, 39.37), (27.94, 23.876), (58.42, 33.782)]:
        box("Resistor network", at(x, y, 1.967), (1.7, 3.2, 0.73), DARK, 0.1)
        for s in (-1, 1):
            for offset in (-1.2, -0.4, 0.4, 1.2):
                box("Terminal", at(x + s * 0.84, y + offset, 1.91), (0.57, 0.38, 0.62), tin)
    box("Polyfuse", at(4.064, 26.543, 2.23), (3.1, 4.63, 1.26), "#d6b95a", 0.2)
    for dy in (-1.92, 1.92):
        box("Polyfuse cap", at(4.064, 26.543+dy, 2.23), (3.16, 0.85, 1.28), tin, 0.075)
    for name, x, y in [("L", 27.94, 42.164), ("TX", 27.94, 36.576),
                       ("RX", 27.94, 34.29), ("ON", 58.42, 36.576)]:
        box("LED carrier", at(x, y, 1.95), (2.44, 1.26, 0.7), SILK, 0.11)
        led = mat(name + " lens", "#61d881" if name == "ON" else "#ffb545", 0, 0.28)
        lens = box(name + " indicator", at(x, y, 2.43), (1.52, 1.17, 0.34), led, 0.12)
        lens["group"] = "led-" + name.lower()
        label(name, at(x + 2.92, y, 1.63), 1.42, SILK)


def silkscreen():
    label("DIGITAL  (PWM ~)", at(47, 43.14, 1.65), 1.69, SILK)
    label("ANALOG  IN", at(57.15, 8.97, 1.65), 1.52, SILK)
    label("POWER", at(33.02, 8.97, 1.65), 1.52, SILK)
    label("ICSP", at(60.92, 27.94, 1.65), 1.36, SILK, (0, 0, 90))
    label("UNO", at(44.46, 35.83, 1.67), 6.54, SILK)
    label("REV  3", at(44.46, 31.39, 1.67), 1.78, SILK)
    label("ATmega328P  /  16 MHz", at(44.46, 28.82, 1.67), 1.52, SILK)
    for x0, x1, y in [(34.75, 39.8, 31.39), (49.12, 54.17, 31.39),
                      (32, 37.96, 43.14), (56.04, 63.46, 43.14)]:
        box("Legend rule", at((x0+x1)/2, y, 1.669), (x1-x0, 0.18, 0.03), SILK)


def build():
    part("uno-r3", "Arduino Uno R3", "microcontrollers",
         "https://docs.arduino.cc/hardware/uno-rev3/",
         notes="Board outline, mounting holes, header positions and component placement from "
               "A000066 Rev3e. Simplified enclosures, assembly heights, passives and copper. "
               "The 32 sockets and two programming headers are annotated. USB, jack and "
               "unpopulated pads are visual only. The NC socket is reserved.",
         reference="https://docs.arduino.cc/static/6bb7a3ca51ebee82a252f60c0b418787/A000066-cad-files.zip",
         referenceSha256="532b306cb153846eafc0ca9fe991d7a4dfa0c52dcefafa2efeaebf4b845ec820",
         attribution="Adapted from Arduino UNO-TH_Rev3e by Arduino. Original stylized geometry and legends.",
         license="CC-BY-SA-4.0", licenseUrl="https://creativecommons.org/licenses/by-sa/4.0/",
         boardMm=[WIDTH, HEIGHT, PCB], mpn="A000066", logicV=5,
         controller="ATmega328P-PU", clockHz=16_000_000)
    tin = mat("Tinned copper", "#c8d2da", 0.7, 0.31)
    brass = mat("Gold flash", "#edb84e", 0.68, 0.29)
    board()
    headers(tin, brass)
    cpu(tin)
    connectors(tin, brass)
    peripherals(tin)
    silkscreen()

    # One chamfer suffices for sub-millimetre terminations and SMT passives.
    for obj in bpy.context.collection.objects:
        for mod in obj.modifiers:
            if mod.type == "BEVEL" and mod.width < 0.155:
                mod.segments = 1


MODELS = {"uno-r3": build}
