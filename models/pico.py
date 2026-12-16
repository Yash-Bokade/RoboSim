"""Pico Rev3. Dimensions from Raspberry Pi's STEP, pinout from the Pico datasheet.

Board normal is +Z, USB points towards +Y. Outline, lands and bores share
the same coordinates as the terminal metadata. Components are original meshes.
"""

from math import cos, radians, sin

import bpy
from mathutils import Vector
from mathutils.geometry import tessellate_polygon

from kit import box, cyl, label, mat, mount, part, pin, ring


SIDE_PINS = (
    "GP0 GP1 GND GP2 GP3 GP4 GP5 GND GP6 GP7 GP8 GP9 GND GP10 GP11 GP12 GP13 GND GP14 GP15 "
    "GP16 GP17 GND GP18 GP19 GP20 GP21 GND GP22 RUN GP26 GP27 AGND GP28 ADC_VREF 3V3 "
    "3V3_EN GND VSYS VBUS"
).split()
TEST_POINTS = (
    (0, 21, "GND"), (1, 24.3, "USB_DM"), (-1, 24.3, "USB_DP"),
    (-2.5, 17.5, "GP23"), (-2.5, 15, "GP25"), (-2.5, 12.5, "BOOTSEL"),
)
DEBUG = ("SWCLK", "GND", "SWDIO")
PITCH = 2.54
MASK = 0.99
INK = 1.009


def arc(x, y, r, start=360, end=0, steps=24):
    for i in range(steps + 1):
        a = radians(start + (end - start) * i / steps)
        yield (x + r * cos(a), y + r * sin(a))


def extrude(name, loops, z0, z1, material, plated=None, metal_edges=()):
    """Planar polygon with clockwise bores. Optionally plate selected vertical faces."""
    flat = [pt for loop in loops for pt in loop]
    n = len(flat)
    verts = [(x, y, z) for z in (z0, z1) for x, y in flat]
    faces = []
    start = 0
    for loop in loops:
        for j in range(len(loop)):
            k = start + (j+1) % len(loop)
            faces.append((start+j, k, n+k, n+start+j))
        start += len(loop)
    for a, b, c in tessellate_polygon([[Vector(p) for p in loop] for loop in loops]):
        faces.extend([(c, b, a), (n+a, n+b, n+c)])
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    mesh.materials.append(material)
    if plated:
        mesh.materials.append(plated)
        for i in metal_edges:
            mesh.polygons[i].material_index = 1
        for i in range(len(loops[0]), n):
            mesh.polygons[i].material_index = 1
    bpy.context.collection.objects.link(bpy.data.objects.new(name, mesh))


def contact(ref, name, x, y, debug):
    info = {}
    if name in ("GND", "AGND"):
        kind = "ground"
    elif debug:
        kind = "debug"
    elif name in ("3V3", "VBUS", "VSYS"):
        kind = "power"
    elif name.startswith("GP"):
        kind = "gpio"
        number = int(name[2:])
        info["gpio"] = number
        if number >= 26:
            info["adc"] = number - 26
    else:
        kind = "reference" if name == "ADC_VREF" else "control"
    pin(ref, (round(x, 3), round(y, 3), 1), kind, label=name,
        group="SWD" if debug else "IO", bore_mm=1, **info)


def board(mask, gold, silk):
    outline, holes, copper = [], [], []
    # Walk counterclockwise. u follows the edge, v is depth into the PCB.
    for edge in range(4):
        if edge == 0:
            ports = [(i * PITCH, f"D{i+2}", DEBUG[i+1]) for i in (-1, 0, 1)]
            corner = (10, -25)
        elif edge == 2:
            ports = []
            corner = (-10, 25)
        else:
            first = 21 if edge == 1 else 1
            ports = [((i - 9.5) * PITCH, str(first+i), SIDE_PINS[first+i-1]) for i in range(20)]
            corner = (10, 25) if edge == 1 else (-10, -25)

        for along, ref, name in ports:
            def place(u, v):
                if edge == 0:
                    return (along + u, -25.5 + v)
                if edge == 1:
                    return (10.5 - v, along + u)
                return (-10.5 + v, -(along + u))

            depth = 1.60 if edge == 0 else 1.61
            x, y = place(0, depth)
            contact(ref, name, x, y, edge == 0)
            notch = [place(*p) for p in arc(0, 0, .5, 180, 0, 12)]
            copper.extend(range(len(outline), len(outline) + len(notch) - 1))
            outline.extend(notch)
            hole = list(arc(x, y, .5))[:-1]
            holes.append(hole)

            # Square ground pads and rounded signal pads have 1 mm plated holes.
            cap = ([(.76, depth + .76), (-.76, depth + .76)]
                   if name in ("GND", "AGND") else arc(0, depth, .76, 0, 180, 10))
            pad = [place(-.76, 0), *notch, place(.76, 0), *(place(*p) for p in cap)]
            for z in (0, MASK):
                extrude("Land " + ref, [pad, hole], z, z + .01, gold)

            # The underside is read by turning the board about its long axis.
            if edge:
                # Legends nearest the screw clearances sit at a tighter pitch.
                ty = {24.13: 20.15, 21.59: 18.96, 19.05: 17.77,
                      -24.13: -20.15, -21.59: -18.96, -19.05: -17.77}.get(round(y, 2), y)
                label(name, ((5.8 if x > 0 else -5.8), ty, -.004), .90, silk, (0, 180, 0))
            else:
                label(name, (x, -20.7, -.004), .84, silk, (0, 180, 90))

        outline.extend(arc(*corner, .5, 90*edge - 90, 90*edge, 4))

    for i, (x, y) in enumerate([(-5.7, 23.5), (5.7, 23.5), (5.7, -23.5), (-5.7, -23.5)], 1):
        mount(f"H{i}", (x, y, 0), 2.1)
        holes.append(list(arc(x, y, 1.05, steps=32))[:-1])
        for z in (.005, .995):
            ring("Mount rim", (x, y, z), 1.74, 1.05, .01, gold)
    extrude("FR4 with plated castellations", [outline, *holes], .01, MASK, mask, gold, copper)

    for i, (x, y, name) in enumerate(TEST_POINTS, 1):
        pin(f"TP{i}", (x, y, 0), "test", label=name, group="test", face="bottom",
            usage={4: "internal only", 5: "LED node, avoid external load"}.get(i, "service"))
        box(f"TP{i}", (x, y, .005), (1.50, 1.50, .01), gold)
        lx, ly = (x + (1.10 if x > 0 else -1.10), y-1.34) if i < 4 else (-.55, y)
        label(f"TP{i}", (lx, ly, -.004), .86, silk, (0, 180, 0))


def traces():
    """Stylized solder-mask relief. These paths are visual details, never a netlist."""
    path = mat("Traces", "#51AD80", .22, .36)
    via = mat("Via", "#064F40", .17, .42)

    def route(points, underside=False):
        # Flat mitered ribbons avoid z-fighting where adjoining boxes overlap.
        pts = [Vector(p) for p in points]
        vectors = [(b-a).normalized() for a, b in zip(pts, pts[1:])]
        normals = [Vector((-v.y, v.x)) for v in vectors]
        z = .004 if underside else .996
        vertices, faces = [], []
        for i, point in enumerate(pts):
            left, right = normals[max(i-1, 0)], normals[min(i, len(normals)-1)]
            offset = (left + right) * (.054 / (1 + left.dot(right)))
            vertices += [(*(point - offset), z), (*(point + offset), z)]
            if i:
                k = 2*i
                face = (k-2, k, k+1, k-1)
                faces.append(face[::-1] if underside else face)
        mesh = bpy.data.meshes.new("Trace")
        mesh.from_pydata(vertices, [], faces)
        mesh.update()
        mesh.materials.append(path)
        bpy.context.collection.objects.link(bpy.data.objects.new("Trace", mesh))

    for side in (-1, 1):
        for i in range(14):
            y = 11.43 - PITCH*i
            if i in (2, 7, 12):
                continue
            # The fan-out runs below the processor. Stop short of each bore.
            y_start = 2.36 - .39*i
            knee = 4.28 + .37*i if i < 5 else 6.05 - .19*(i-5)
            step = max(-.49, min(.49, (y-y_start)/3))
            route([(side*3.35, y_start), (side*(knee-abs(step)), y_start),
                   (side*knee, y_start+step), (side*knee, y-step),
                   (side*(knee+abs(step)), y), (side*8.28, y)],
                  underside=side < 0 and i > 6)
        for j in range(3):
            x = (1.17 + .46*j) * side
            route([(x, -3.9), (x, -4.8), (x+side*2.7, -7.5), (x+side*2.7, -17.7),
                   (x, -20.4), (x, -22.9)])
        for i in (2, 3, 4):
            y = 24.13 - PITCH*i
            route([(side*8.24, y), (side*7.38, y), (side*6.06, y-1.32),
                   (side*6.06, y-1.96)], underside=True)
        for i in range(12):
            x, y = side*(4.35+1.12*(i % 3)), 19.72-3.18*i
            cyl("Via", (x, y, .997), .108, .008, via, n=10)
            cyl("Via", (x, y, .004), .108, .008, via, n=10)
    for x in (-.46, .46):
        route([(x+1.06, 2.94), (x+1.06, 5.65), (x, 6.71), (x, 20.8)])
    for i in range(3):
        route([(-2.5, 12.5+2.5*i), (-3.35-.33*i, 12.5+2.5*i),
               (-3.75-.33*i, 12.1+2.5*i), (-3.75-.33*i, 10-i*.5),
               (-1.75-.33*i, 8-i*.5), (-1.75-.33*i, 6.1)], underside=True)


def micro_usb(shell, polymer, gold, solder):
    # Nominal body is 7.58 x 5.00 x 2.52 mm. Form an open port with a projecting lip.
    box("J1 floor", (0, 23.7, 1.10), (6.1, 5, .20), shell, .06)
    box("J1 cover", (0, 23.7, 3.41), (7.50, 5, .22), shell, .08)
    box("J1 back", (0, 21.67, 2.24), (6.85, .85, 2.25), polymer, .1)
    for side in (-1, 1):
        box("J1 wall", (side*3.67, 23.7, 2.65), (.24, 5, 1.65), shell, .06)
        box("J1 chamfer", (side*3.29, 23.7, 1.55), (.23, 5, 1.2), shell, .055,
            (0, side*45, 0))
        box("J1 flange", (side*3.72, 26.44, 2.66), (.28, .67, .95), shell, .05,
            (0, 0, -side*18))
        for y in (21.20, 24.0):
            box("J1 anchor", (side*2.60, y, 1.074), (1.22, 1.22, .15), solder, .06)
            box("J1 anchor underside", (side*2.60, y, .008), (.98, 1.12, .06), solder, .02)
        x = side*2.39
        box("J1 spring cutout", (x, 24.52, 3.53), (.82, 1.44, .03), polymer, .012)
        box("J1 locking spring", (x, 24.36, 3.565), (.55, 1.24, .078), shell, .03)
        box("J1 rear seam", (x, 21.78, 3.53), (1.55, .62, .042), polymer, .02)
        box("J1 rear clip", (x, 21.94, 3.58), (1.24, .36, .08), shell, .03)
    box("Upper lip", (0, 26.5, 3.47), (6.36, .57, .25), shell, .08, (12, 0, 0))
    box("Lower lip", (0, 26.5, 1.06), (5.20, .57, .22), shell, .08, (-10, 0, 0))
    box("USB tongue", (0, 23.98, 2.30), (4.50, 3.96, .52), polymer, .08)
    for k in range(-2, 3):
        x = k*.65
        box("J1 signal", (x, 24.55, 2.565), (.29, 2.51, .055), gold, .015)
        box("USB load pin", (x, 20.91, 1.16), (.27, 1.10, .30), solder, .065)


def chips(polymer, solder, ink, gold):
    # QFN56 with exposed solder fillets at the package perimeter.
    box("U1 RP2040", (0, -.5, 1.48), (7, 7, .84), polymer, .095)
    for k in range(14):
        offset = (k-6.5)*.5
        for s in (-1, 1):
            box("U1 lead", (s*3.45, offset-.50, 1.12), (.46, .245, .24), solder, .03)
            box("U1 lead", (offset, s*3.45-.50, 1.12), (.245, .46, .24), solder, .03)
    laser = mat("Laser etch", "#C7BDAE", .24, .36)
    cyl("Index", (-2.65, 2.18, 1.905), .23, .015, laser, n=16)
    label("RP2040", (0, .16, 1.908), 1.43, laser)
    label("DUAL CORE", (0, -1.15, 1.908), .67, laser)
    label("ARM  M0+", (0, -2.15, 1.908), .52, laser)
    for name, x, y, w, h, depth, mark, rotate in [
        ("U2 regulator", 2.9, 14.6, 2.5, 2.5, .75, "RT61", 90),
        ("U3 QSPI", -3.8, 6.4, 2, 3, .60, "W25Q16", 0),
    ]:
        for s in (-1, 1):
            for i in range(4):
                a, b = (s*w/2, (i-1.5)*.50) if rotate else ((i-1.5)*.50, s*h/2)
                box("IC lead", (x+a, y+b, 1.105), (.28, .43, .21), solder, .035,
                    (0, 0, rotate))
        box(name, (x, y, 1+depth/2), (w, h, depth), polymer, .055)
        cyl("Pin index", (x+w*.34, y+h*.34, 1.01+depth), .113, .02, laser, n=12)
        label(mark, (x, y, 1.01+depth), .58, laser, (0, 0, 90 if not rotate else 0))

    box("L1", (6, 14.6, 1.60), (2, 2.50, 1.20), "#4A505B", .17)
    label("1R0", (6, 14.6, 2.21), .61, ink)
    box("X1 carrier", (-2.3, -9.05, 1.17), (3.20, 2.5, .34), polymer, .09)
    box("X1 seal", (-2.3, -9.05, 1.36), (3.13, 2.40, .20), gold, .095)
    box("X1 crystal", (-2.3, -9.05, 1.50), (2.94, 2.23, .20), solder, .095)
    label("12.00", (-2.3, -9.02, 1.615), .80, polymer)
    for side in (-1, 1):
        for y in (-8.22, -9.88):
            box("X1 contact", (-2.3+side*1.48, y, 1.112), (.60, .78, .22), solder, .06)
    box("Q1", (6.4, 7.20, 1.40), (1.6, .80, .80), polymer, .07)
    for dx, dy in [(0, .54), (-.55, -.54), (.55, -.54)]:
        box("Q1 lead", (6.4+dx, 7.20+dy, 1.105), (.22, .65, .21), solder, .03)


def components(polymer, solder, silk):
    tan = mat("Ceramic", "#D6A265", .03, .35)

    def chip(name, x, y, length, w, h, vertical=False, material=tan):
        # End caps share the footprint of the device, including metallization.
        rot = (0, 0, 90*int(vertical))
        box(name, (x, y, 1+h/2), (length*.69, w, h), material, .045, rot)
        for side in (-1, 1):
            d = length*.405*side
            box(name + " end", (x+(0 if vertical else d), y+(d if vertical else 0), 1+h/2),
                (length*.19, w+.045, h+.025), solder, .044, rot)

    for y in (17.1, 12.1):
        chip("Bulk capacitor", 2.90, y, 2, 1.25, 1.25)
    chip("D1 Schottky", 6.0, 18.9, 3.6, 1.65, .95, True, polymer)
    box("D1 band", (6, 19.65, 1.955), (1.60, .25, .02), silk)
    chip("R7", 4.43, 9.15, 2.1, .85, .61, True, polymer)
    label("301", (4.43, 9.15, 1.62), .49, silk, (0, 0, 90))
    for i, x in enumerate([-.68, .02, .72, 1.42, 2.23, 3.13, 4.67, 5.54, 6.45]):
        large = i >= 4
        chip("RC bank", x, 4.59, 1.35 if large else .78, .5 if large else .33,
             .40 if large else .28, True, tan if i in (0, 1, 4, 5, 6) else polymer)
    for x, y, vertical in [(-2.71, 18.84, False), (-2.71, 17.85, False),
                           (3.52, 18.65, False), (-5.53, 7.35, True), (6.96, 9.50, True),
                           (6.16, .08, False), (6.16, -.77, False), (-1.11, -6.94, False)]:
        chip("Resistor", x, y, 1.37, .49, .40, vertical, polymer)
    for x, y, vertical in [(-4.56, 8.83, True), (-4.63, 2.99, False), (-4.58, 2.16, False),
                           (-4.58, -1.49, False), (.0, -5.5, True), (.74, -5.5, True),
                           (-4.68, -9.56, True), (0, -8.57, True), (4.56, 2.45, False),
                           (6.05, 9.17, True)]:
        chip("Bypass capacitor", x, y, .82, .35, .33, vertical)

    led = mat("D2 user LED", "#B5F984", .05, .27, emission=.5)
    chip("D2", -5.7, 20.70, 1.6, .80, .6, False, silk)
    box("LED lens", (-5.7, 20.70, 1.62), (.84, .67, .085), led, .04)
    for x in (-4.58, -2.42):
        for y in (11.28, 15.72):
            box("Switch leg", (x, y, 1.13), (.63, .75, .26), solder, .045)
    box("SW1 base", (-3.5, 13.50, 1.50), (3.2, 4.25, 1), silk, .21)
    box("SW1 spring", (-3.5, 13.50, 2.15), (3.14, 4.18, .44), solder, .15)
    for x in (-4.68, -2.32):
        for y in (11.9, 15.1):
            cyl("SW1 stake", (x, y, 2.37), .23, .12, silk, .045, n=12)
    box("SW1 seat", (-3.50, 13.50, 2.40), (2.61, 3.46, .28), polymer, .135)
    button = box("Button plunger", (-3.50, 13.50, 2.96), (2.24, 2.98, 1.08), silk, .53)
    button["group"] = "BOOTSEL"


def printing(silk, gold):
    label("1", (-7.83, 24.10, INK), .76, silk)
    label("2", (-7.83, 21.61, INK), .76, silk)
    label("39", (7.51, 21.45, INK), .78, silk)
    label("USB", (0, 19.56, INK), 1.14, silk)
    label("LED", (-5.7, 19.58, INK), 1.06, silk)
    label("BOOTSEL", (-6.42, 13.57, INK), 1.10, silk, (0, 0, 90))
    label("Raspberry Pi Pico", (-6.39, -10.49, INK), 1.52, silk, (0, 0, 90))
    label("DEBUG", (0, -22.06, INK), 1.03, silk)
    for x, y in [(-4.05, 3.13), (-7.15, 19.91), (-4.46, -10.50), (-2.54, -22.22)]:
        cyl("Index", (x, y, INK), .155, .009, silk, n=14)
    for x, y in [(-5.84, 17.96), (6.10, -19.50)]:
        cyl("Fiducial", (x, y, INK), .53, .015, gold)

    # Original educational silkscreen keeps the processor and board names clear at low zoom.
    label("Pico", (0, -15.0, INK), 3.62, silk)
    label("RP2040", (0, -17.54, INK), 1.18, silk)
    for s in (-1, 1):
        box("Silk rule", (0, -15.95+s*3.02, INK), (7.15, .094, .008), silk)
    label("Pico", (0, -8.40, -.005), 2.68, silk, (0, 180, 0))
    label("REV 3", (0, -10.26, -.005), 1.15, silk, (0, 180, 0))


def build():
    part("pico-rp2040", "Raspberry Pi Pico (Rev3)", "microcontroller",
         "https://datasheets.raspberrypi.com/pico/pico-datasheet.pdf",
         notes="Bare Pico, no headers. Placement based on the Rev3 STEP and datasheet figures 1, 3, 4 and 20. "
               "Stylized silk, traces, USB housing and small passives. Test points on underside.",
         mechanical_reference="https://pip.raspberrypi.com/documents/RP-008311-DS",
         pcb_mm=[21, 51, 1], pitch_mm=PITCH, row_spacing_mm=17.78,
         manufacturer="Raspberry Pi", mpn="SC0915",
         processor="RP2040", logic_v=3.3, flash_bytes=2097152, led_gpio=25,
         usb={"type": "micro-B", "direction": [0, 1, 0], "position": [0, 26.8, 2.26]})
    gold = mat("ENIG", "#F7BD55", .62, .29)
    solder = mat("Tin", "#C4CFDE", .58, .30)
    mask = mat("Emerald mask", "#048657", .10, .39)
    silk = mat("Ivory", "#F0FCF2", .02, .42)
    polymer = mat("Mold compound", "#242535", .08, .50)
    shell = mat("Brushed steel", "#D5D8E5", .62, .27)
    board(mask, gold, silk)
    traces()
    micro_usb(shell, polymer, gold, solder)
    chips(polymer, solder, silk, gold)
    components(polymer, solder, silk)
    printing(silk, gold)
    # Small solder toes need a highlight, but not multi-step rounding.
    for obj in bpy.context.scene.objects:
        for mod in obj.modifiers:
            if mod.type == "BEVEL" and mod.width < .09:
                mod.segments = 1


MODELS = {"pico-rp2040": build}
