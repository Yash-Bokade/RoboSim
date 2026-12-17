"""SparkFun ROB-14451, TB6612FNG V11 breakout, no headers.

Layout adapted from SparkFun Electronics, CC BY-SA 4.0.
https://github.com/sparkfun/Motor_Driver-Dual_TB6612FNG
https://creativecommons.org/licenses/by-sa/4.0/
Toshiba SSOP24-P-300-0.65A package, datasheet page 8.
"""
import math

import bpy
from kit import box, cyl, drill, label, mat, part, pin, ring


REPO = "https://github.com/sparkfun/Motor_Driver-Dual_TB6612FNG"
FILE = "/Hardware/SparkFun_Motor_Driver-TB6612FNG_v11.brd"
REF = REPO + "/blob/76bbcba16c4510c8bd9ab6b4622172a7d70bfd22" + FILE
TOP = 1.57  # 1.5 mm dielectric plus two 35 micrometre copper layers.
SILK = "#FFF7EA"
PITCH = 2.54
DRILL = 1.1176
# Top view, highest Y first. The header numbering is reversed on JP1.
LEFT = ("VM", "VCC", "GND1", "AO1", "AO2", "BO2", "BO1", "GND2")
RIGHT = ("PWMA", "AIN2", "AIN1", "STBY", "BIN1", "BIN2", "PWMB", "GND3")
ALIASES = {"AO1": "A01", "AO2": "A02", "BO1": "B01", "BO2": "B02",
           "BIN1": "BI1", "BIN2": "BI2", "AIN1": "AI1", "AIN2": "AI2"}


def mesh(name, verts, faces, material):
    data = bpy.data.meshes.new(name)
    data.from_pydata(verts, [], faces)
    data.update()
    data.materials.append(material)
    obj = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(obj)


def plated_pad(x, y, side, gold):
    """Offset copper tail around a through-hole. Both faces have the same land."""
    outer, inner, steps = .9398, DRILL / 2, 24
    contours = []
    for i in range(steps):
        a = math.tau*i/steps
        c, s = math.cos(a), math.sin(a)
        offset = side*outer if c*side > 0 else 0
        contours.append(((x+inner*c, y+inner*s), (x+outer*c+offset, y+outer*s)))
    verts = []
    for inside, outside in contours:
        verts.extend([(*inside, -.014), (*outside, -.014),
                      (*outside, TOP+.014), (*inside, TOP+.014)])
    faces = []
    for i in range(steps):
        a, b = 4*i, 4*((i+1) % steps)
        for j in range(4):
            k = (j+1) % 4
            faces.append((a+j, b+j, b+k, a+k))
    mesh("JP • plated header land", verts, faces, gold)


def headers(gold):
    for side, names, connector in ((-1, LEFT, "JP1"), (1, RIGHT, "JP2")):
        for row, name in enumerate(names):
            x = side * 7.62
            y = round((3.5-row)*PITCH, 3)
            plated_pad(x, y, side, gold)
            net = "GND" if name.startswith("GND") else name
            legend = ALIASES.get(net, net)
            if net == "GND":
                kind = "ground"
            elif net in ("VM", "VCC"):
                kind = "power"
            elif net[1] == "O":
                kind = "output"
            else:
                kind = "input"
            pin(name, (x, y, TOP+.014), kind, group=connector,
                pad=8-row if side < 0 else row+1, net=net,
                label=legend, bore_mm=DRILL, connector="plated-hole",
                pwm=net.startswith("PWM"))
            if net == "STBY":
                for dy, text in ((.4, "ST"), (-.4, "BY")):
                    label(text, (5.58, y+dy, TOP+.03), .94, SILK)
            else:
                length = len(legend)
                label(legend, (side*(5.48 if length <= 3 else 5.08), y, TOP+.03),
                      .99 if length <= 3 else .95, SILK)
            back = legend if kind == "output" else net
            label(back, (side*5.2, y, -.028), 1.03, SILK, rot=(180,0,0))


def routes():
    """Selected top and bottom mask relief from the EAGLE traces. Omit pours."""
    copper = mat("Covered copper", "#DF3442", .13, .32)

    def trace(points, width=.254, back=False):
        # Join adjacent traces without coplanar faces at the 45-degree bends.
        z = -.011 if back else TOP+.011
        angles = [math.atan2(v-y, u-x) for (x,y), (u,v) in zip(points, points[1:])]
        verts, faces = [], []
        for i, (x,y) in enumerate(points):
            a, b = angles[max(i-1,0)], angles[min(i,len(angles)-1)]
            angle = (a+b)/2
            half = .5*width/math.cos(a-angle)
            dx, dy = -half*math.sin(angle), half*math.cos(angle)
            verts.extend([(x-10.16+dx, y-10.16+dy, z), (x-10.16-dx, y-10.16-dy, z)])
            if i:
                k = 2*i
                quad = (k-2,k-1,k+1,k)
                faces.append(quad[::-1] if back else quad)
        mesh("Trace", verts, faces, copper)

    for y, turn, dest in ((11.43,4.572,12.1412), (8.89,3.81,9.5504),
                          (6.35,3.556,8.2296), (3.81,3.81,5.6388)):
        trace([(3.32,y), (turn,y), (turn+dest-y,dest), (6.65,dest)], .9144)
    trace([(3.32,19.05), (3.81,19.05), (6.35,16.51), (8.89,16.51),
           (10.668,14.732), (10.668,7.366), (12.3952,5.6388), (13.97,5.6388)], .9144)
    trace([(13.816,11.815), (14.609,11.815), (14.9606,12.1666),
           (14.9606,17.7038), (16.3068,19.05), (17,19.05)])
    trace([(13.816,11.165), (14.848,11.165), (15.494,11.811),
           (15.494,15.494), (16.51,16.51), (17,16.51)])
    trace([(13.816,9.215), (14.676,9.215), (15.24,9.779),
           (15.24,10.668), (16.002,11.43), (17,11.43)])
    trace([(13.816,7.915), (14.9,7.915), (15.875,8.89), (17,8.89)])
    trace([(13.816,7.265), (15.595,7.265), (16.51,6.35), (17,6.35)])
    trace([(13.816,6.615), (14.975,6.615), (15.24,6.35), (15.24,5.08),
           (16.51,3.81), (17,3.81)])
    trace([(12.2682,11.1506), (12.2682,12.2682), (13.97,13.97), (17,13.97)], back=True)
    trace([(5.08,15.3035), (8.8265,15.3035), (10.9855,13.1445),
           (10.9855,10.7823), (12.2428,9.525)], back=True)


def chip(tin):
    # SSOP24 centered at (10.16, 8.89), Eagle R270. Upper left lead is pin 1.
    center = -1.27
    epoxy = mat("Molded epoxy", "#272630", .02, .48)
    box("U1 / SSOP24", (0,center,TOP+.74), (5.6,7.8,1.2), epoxy, .13)
    cyl("Index dot", (-1.85,center+2.97,TOP+1.341), .38, .012, "#10121D")
    label("TB6612FNG", (-.42,center,TOP+1.355), 1.00, "#D4D4DB", rot=(0,0,-90))
    label("TOSHIBA", (.72,center,TOP+1.355), .73, "#A5A5AF", rot=(0,0,-90))

    # Rectangular ribbon swept around the bends. Coordinates in radial and Z.
    profile = [(2.7,.66), (3.04,.66), (3.16,.61), (3.19,.54),
               (3.26,.19), (3.31,.10), (3.40,.055), (3.8,.04),
               (3.8,.19), (3.41,.21), (3.39,.26), (3.32,.6),
               (3.26,.72), (3.14,.79), (3.03,.81), (2.7,.81)]
    n = len(profile)
    for side in (-1, 1):
        for j in range(12):
            y = center + (5.5-j)*.65
            box("Solder", (side*3.656,y,TOP+.032),
                (1.397,.348,.072), tin, .03)
            verts = [(side*r,y+dy*side,TOP+z) for dy in (-.11,.11) for r,z in profile]
            faces = [tuple(range(n)), tuple(reversed(range(n,2*n)))]
            for a in range(n):
                b = (a+1) % n
                faces.append((a,n+a,n+b,b))
            mesh("U1 / lead", verts, faces, tin)


def capacitors(tin):
    for side in (-1, 1):
        x = side*1.27
        for d in (-1, 1):
            box("0402 pad", (x+d*.58,3.81,TOP+.03), (.85,.90,.058), tin, .022)
            box("End cap", (x+d*.4,3.81,TOP+.31), (.20,.52,.53), tin, .037)
        box("100 nF", (x,3.81,TOP+.31), (.68,.51,.5), "#B88962", .043)
        box("3528 pad", (side*1.65,6.35,TOP+.038), (1.20,2.50,.075), tin, .025)
        box("3528 termination", (side*1.68,6.35,TOP+.30), (.3,2.33,.52), tin, .05)
    box("C3 / 10 uF", (0,6.35,TOP+1.09), (3.5,2.8,1.90), "#ECA83D", .18)
    box("Positive stripe", (-1.09,6.35,TOP+2.04), (.44,2.45,.008), "#59322C")
    label("106", (.39,6.35,TOP+2.05), 1.08, "#4E2924")
    label("+", (-2.83,6.35,TOP+.03), 1.37, SILK)


def build():
    part("tb6612fng", "SparkFun TB6612FNG Dual Motor Driver", "motor-drivers", REPO,
         "ROB-14451 without headers. Connector pads, net order and component locations "
         "follow the V11 EAGLE drawing. AO and BO use the Toshiba letter O in pin IDs "
         "and the SparkFun digit 0 in printed legends. Mask traces, ink, solder and "
         "capacitor heights are illustrative. No simulation model.",
         reference=REF, referenceSha256="0c71c32c7531e2c468b7752a91a1cac0903d8cac6a23562e9ce99de4ec855f6e",
         datasheet="https://cdn.sparkfun.com/datasheets/Robotics/TB6612FNG.pdf",
         attribution="Adapted from SparkFun Electronics Motor Driver Dual TB6612FNG V11. "
                     "Original stylized meshes, simplified routing and revised silkscreen.",
         license="CC-BY-SA-4.0", licenseUrl="https://creativecommons.org/licenses/by-sa/4.0/",
         mpn="ROB-14451", boardMm=[20.32,20.32,TOP], pitch=PITCH, rowSpacing=15.24,
         controller="TB6612FNG", package="SSOP24-P-300-0.65A")
    gold = mat("Header gold", "#EDC370", .72, .29)
    tin = mat("Nickel tin", "#CED6DF", .79, .29)
    pcb = box("Controller board", (0,0,TOP/2), (20.32,20.32,TOP),
              mat("Red solder mask", "#C41F36", .07, .38))
    holes = [(x, (i-3.5)*PITCH, .587) for x in (-7.62,7.62) for i in range(8)]
    vias = [(x-10.16,y-10.16) for x,y in (
        (12.319,7.5184), (13.462,15.113), (10.0584,5.461), (13.462,17.7292),
        (12.2428,9.525), (5.08,15.3035), (12.2682,11.1506))]
    drill(pcb, holes+[(x,y,.27) for x,y in vias], bevel=.024)
    for x,y in vias:
        ring("Via barrel", (x,y,TOP/2), .36, .254, TOP+.026, "#9B2334", n=16)
    for x,y in ((-4.1402,9.3218),(5.08,-7.62)):
        for z in (TOP+.018,-.018):
            cyl("Fiducial", (x,y,z), .3175, .025, gold, n=16)
    headers(gold)
    routes()
    chip(tin)
    capacitors(tin)
    label("MOTOR", (0,-7.01,TOP+.03), 1.54, SILK)
    label("DRIVER", (0,-8.51,TOP+.03), 1.54, SILK)
    label("TB6612FNG", (-.76,0,-.03), 1.67, SILK, rot=(180,0,-90))
    label("DUAL MOTOR DRIVER", (1.0,0,-.03), 1.22, SILK, rot=(180,0,-90))


MODELS = {"tb6612fng": build}
