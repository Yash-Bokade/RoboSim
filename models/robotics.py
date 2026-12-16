"""Mobile robotics parts. Geometry and annotation coordinates in millimetres."""

from math import asin, cos, degrees, pi, sin, sqrt, tau

import bpy
from kit import *


def hardware():
    steel = mat("Satin steel", "#c2cad5", .75, .29)
    chrome = mat("Bright rim", "#e3ecf5", .85, .2)
    dark = mat("Moulded black", "#182332", .05, .46)
    return steel, chrome, dark


def ultrasonic():
    part("hc-sr04", "HC-SR04 ultrasonic ranging module", "sensor",
         "https://cdn.sparkfun.com/datasheets/Sensors/Proximity/HCSR04.pdf",
         "45 × 20 mm board. Header, transducer spacing, holes and rear electronics "
         "represent the common four-pin variant and vary by manufacturer.",
         sensor={"axis": [0, 0, 1], "origin": [0, .3, 15], "frequencyHz": 40000,
                 "rangeMm": [20, 4000], "measuringAngleDeg": 15},
         supplyV=5, triggerMinUs=10)
    steel, chrome, dark = hardware()
    mask = mat("Blue solder mask", "#145bac", .11, .34)
    silk = "#f1f9ff"
    silver = mat("Solder", "#afbac6", .68, .38)
    grille = mat("Fine nickel weave", "#81909e", .61, .37)
    amber = mat("Header contacts", "#f1bc5b", .73, .25)
    holes = [(x, y, .87) for x in (-20.5, 20.5) for y in (-8.4, 8.4)]
    drill(box("FR4 PCB", (0, 0, .8), (45, 20, 1.6), mask), holes, .1)
    for i, (x, y, r) in enumerate(holes):
        mount("H%d" % (i+1), (x, y, 0), 2*r)
        ring("Plated hole", (x, y, .8), 1.19, r, 1.64, silver)
    # Open transducer cups. Two lattices leave the piezo cone visible behind them.
    for x, mark in ((-13, "T"), (13, "R")):
        y = .3
        cyl("Acoustic isolator", (x, y, 1.99), 7.55, .78, dark, .21, n=48)
        ring("Aluminium can", (x, y, 8.48), 8, 7.19, 12.38, steel, n=64)
        ring("Rolled lip", (x, y, 14.71), 8.02, 6.8, .58, chrome, n=64)
        ring("Inner gasket", (x, y, 13.53), 7.21, 6.6, 1.2, dark, n=48)
        cyl("Transducer", (x, y, 10.9), 7.24, 2.5, "#1b2430", .1)
        sphere("Piezo diaphragm", (x, y, 12.1), (4.7, 4.7, 1.1), "#394456")
        ring("Resonator", (x, y, 13.18), 2.9, 2.7, .45, grille)
        for i in range(-10, 11):
            a = i*.635
            length = 2*sqrt(7.24**2 - a*a)
            box("Mesh warp", (x+a, y, 14.12), (.117, length, .11), grille)
            box("Mesh weft", (x, y+a, 14.23), (length, .117, .11), grille)
        ring("Base seam", (x, y, 2.72), 8.01, 7.96, .18, chrome, n=48)
        for side in (-1, 1):
            sphere("Piezo solder joint", (x+side*5, y, -.07), (1.12, 1.12, .56), silver)
        label(mark, (x-4, -8.04, 1.622), 1.65, silk)
        label("40 kHz", (x+1.1, -8.09, 1.622), 1.2, silk)
    # Vertical HC-49 crystal, its stamping and a bright rolled lower flange.
    box("Crystal gasket", (0, 1.3, 1.83), (4.76, 11.2, .46), dark, .22)
    box("Crystal flange", (0, 1.3, 2.18), (4.85, 11.37, .29), chrome, .14)
    box("Crystal shell", (0, 1.3, 4.1), (4.17, 10.65, 3.66), steel, 1.46)
    label("12.000", (0, 1.3, 5.948), 1.34, dark, rot=(0, 0, 90))
    label("HC-SR04", (0, 8.33, 1.62), 2.15, silk)
    for x in (-3.42, 3.42):
        wire("Silk rule", [(x, -4.13, 1.63), (x, 6.8, 1.63)], .06, silk)
        for y in (-3, 1.3, 5.6):
            cyl("Via", (x*1.22, y, 1.61), .2, .027, dark, n=10)
    # 0.1-inch bent male header. Contact points are the exposed tip centers.
    box("Header insulator", (0, -8.5, -.99), (10.16, 2.46, 2.05), dark, .24)
    for i, (name, kind) in enumerate(zip(("VCC","TRIG","ECHO","GND"),
                                         ("power","input","output","ground"))):
        x = (i-1.5)*2.54
        box(name+" leg", (x, -8.5, .3), (.64, .64, 3.91), amber, .05)
        box(name+" contact", (x, -11.92, -1.32), (.64, 7.47, .64), amber, .07)
        cyl("Header pad", (x, -8.5, 1.63), .9, .08, chrome)
        sphere("Solder fillet", (x, -8.5, 1.72), (.81, .81, .42), silver)
        label(name, (x, -6.5, 1.624), .80, silk)
        pin(name, (x, -15.655, -1.32), kind, number=i+1, direction=[0,-1,0])
    # Reverse side. Lead spacing and resistor land patterns are visual details.
    for x, y, n, text in [(-14.2, 4.18, 7, "LM324"), (1, 3.13, 7, "STC"),
                          (14.2, -4.5, 8, "MAX232")]:
        for i in range(n):
            for side in (-1, 1):
                xx = x + (i - (n-1)/2)*1.27
                box("SO lead", (xx, y+2.43*side, -.33), (.46, 1.16, .51), silver, .08)
        box("Receiver logic", (x, y, -.9), (n*1.27, 3.94, 1.6), dark, .18)
        label(text, (x, y, -1.72), 1.15, "#a3b1bf", (180,0,0))
    for x, y in [(-15,-4),(-10,-4),(-5,-4),(6,-4),(10,4),(14,4),(18,4)]:
        box("SMT lands", (x, y, -.2), (2.23, 1, .42), silver, .05)
        box("SMT ceramic", (x, y, -.35), (1.48, 1.07, .69), "#c39971", .1)


def servo():
    part("sg90", "SG90 micro servo with twin-arm horn", "actuator",
         "https://towerpro.com.tw/product/sg90-7/",
         "Nominal servo envelope 22.7 × 12.2 × 30.3 mm, 32.3 mm across ears. "
         "Horn geometry, 27.5 mm hole spacing and travel are representative. "
         "Cable is shortened for display. Z=0 is the ear seating plane.",
         massG=9, supplyV=4.8, speedSecPer60Deg=.1, stallTorqueKgfCm=1.8,
         joint={"type":"revolute", "axis":[0,0,1], "pivot":[5.25,0,13.3],
                "travelDeg":[-75,75], "node":"sg90-horn"})
    steel, chrome, dark = hardware()
    shell = mat("Cobalt resin", "#1a60cb", .05, .26)
    edge = mat("Blue bevel", "#347ef2", .04, .29)
    seam = "#123e90"
    horn = mat("Ivory nylon", "#f6f4e9", 0, .34)
    # Hero label on face towards -Y. The two case seams follow the split mould.
    box("Shell base", (0,0,-15.93), (22.7,12.2,2.14), shell, .43)
    box("Bottom split", (0,0,-14.89), (22.26,11.93,.45), seam, .1)
    box("Motor body", (0,0,-7.27), (22.7,12.2,14.91), shell, .53)
    box("Upper split", (0,0,.17), (22.36,11.94,.56), seam, .11)
    box("Gear case", (0,0,3.5), (22.7,12.2,6.37), shell, .43)
    box("Vinyl decal", (0,-6.115,-7.33), (19.83,.093,11.37), "#16243e", .04)
    for h in (-12.52,-2.09):
        box("Rule", (0,-6.171,h), (18.78,.025,.14), "#8ae6ff")
    for t, z, size, color in [("MICRO SERVO",-3.88,1.74,"#8ae6ff"),
                               ("SG90",-7.44,4.68,"#ffffff"),
                               ("9 g    •    4.8 V",-10.84,1.64,"#efce76")]:
        label(t, (0,-6.196,z), size, color, (90,0,0))
    for sign in (-1,1):
        x = sign*13.75
        ear = box("Mounting ear", (13.57*sign,0,.94), (5.16,12.2,1.88), shell)
        drill(ear, [(x,0,1.1)], .14)
        mount("left" if sign<0 else "right", (x,0,0), 2.2)
        ring("Ear reinforcement", (x,0,1.97), 1.94, 1.1, .18, edge)
        for y in (-4.34,4.34):
            box("Ear bridge", (11.44*sign,y,-1), (.97,1.04,2.64), edge,
                .17, (0,sign*24,0))
            cyl("Case screw", (sign*9.87,y,-17.06), .77, .22, steel, .08)
            for a in (0,90):
                box("Case drive", (sign*9.87,y,-17.176), (.9,.16,.02), dark, rot=(0,0,a))
    cyl("Output gear case", (5.25,0,7.86), 6.08, 2.95, shell, .36, n=48)
    cyl("Idler case", (-.75,0,7.87), 3.13, 2.83, shell, .32)
    cyl("Idler boss", (-.83,0,9.36), 1.29, .3, edge, .14)
    cyl("Spline base", (5.25,0,9.56), 4.1, .88, edge, .18)
    cyl("Horn spline", (5.25,0,11.65), 2.29, 3.3, horn, .1)
    cyl("Horn boss", (5.25,0,12.71), 3.32, 3.36, horn, .2)
    arm = box("Horn arm", (5.25,0,13.49), (32.2,4.64,1.47), horn)
    drill(arm, [(5.25+j*k,0,.54) for j in (-1,1)
                for k in (5.15,7.53,9.91,12.29,14.67)], .2)
    cyl("Horn washer", (5.25,0,14.47), 2.08, .25, chrome, .08)
    cyl("Horn screw", (5.25,0,14.84), 1.54, .57, steel, .22)
    for a in (30,120):
        box("Horn drive", (5.25,0,15.133), (2.12,.39,.025), dark, rot=(0,0,a))
    for obj in bpy.context.scene.objects:
        if obj.name.startswith("Horn "):
            obj["group"] = "sg90-horn"
    # Three parallel strands curve from the strain relief to the 0.1" socket.
    box("Strain relief", (11.82,0,-14.46), (2.2,4.54,2.58), seam, .28)
    box("JR housing", (22,-13.8,-14.46), (10.6,7.58,2.67), dark, .21)
    for i, (name, kind, color) in enumerate([("GND","ground","#663622"),
                                             ("VCC","power","#db3c40"),("SIG","signal","#ff901c")]):
        dy = (i-1)*2.54
        y = round(-13.8+dy, 2)
        wire(name+" lead", [(12.5,(i-1)*1.18,-14.46),(20,(i-1)*1.34,-14.46),
                             (32+dy,-2+dy*.6,-14.46), (35+dy,-8,-14.46),
                             (31+dy*.5,y,-14.46),(26,y,-14.46)], .58,color,True)
        box("Crimp slot", (23,y,-13.12), (2.85,1.44,.05), "#08111e")
        box("Retention spring", (22.88,y,-13.09), (1.67,.87,.05), steel)
        box("Socket mouth", (16.69,y,-14.46), (.045,1.79,1.79), "#030b11")
        pin(name, (16.7,y,-14.46), kind, number=i+1, direction=[-1,0,0])


def _shaft(name, center, depth, material, socket=False):
    """Double-flat shaft with screw bore, or its mating negative in the wheel hub."""
    r, flat = (2.75,1.90) if socket else (2.70,1.85)
    span = asin(flat/r)
    # Extra points along each flat keep the circular side of the ring round.
    angles = sorted([tau*i/48 for i in range(48)] +
                    [span, pi-span, pi+span, tau-span])
    n = len(angles)
    verts, faces = [], []
    for outer, h in [(True,-.5), (True,.5), (False,.5), (False,-.5)]:
        radius = (4.68 if outer else r) if socket else (r if outer else .975)
        for a in angles:
            y = sin(a)
            rn = min(radius, flat/abs(y)) if outer != socket and abs(y) > 0 else radius
            verts.append((rn*cos(a), rn*y, depth*h))
    for i in range(4):
        for j in range(n):
            a, b = i*n, ((i+1)%4)*n
            faces.append((a+j, a+(j+1)%n, b+(j+1)%n, b+j))
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    obj = bpy.data.objects.new(name,mesh)
    bpy.context.collection.objects.link(obj)
    obj.location = center
    mesh.materials.append(material)
    return obj


def motor():
    part("tt-motor", "TT dual-shaft gearmotor, 1:48", "actuator",
         "https://www.adafruit.com/product/3777",
         "Axle, mounting and body dimensions follow the linked diagram. Wires "
         "removed to expose solder tabs. Rear motor details, clip and fillets are approximate.",
         drawing="https://cdn-shop.adafruit.com/product-files/3777/3777_diagram.jpg",
         supplyV=[3,6], gearRatio=48, massWithLeadsG=30.6, speedRpmAt6V=200,
         joint={"type":"continuous","axis":[0,0,1],"pivot":[18.9,0,9.3],
                "node":"tt-output", "profile":"tt-5.4x3.7", "shaftEndsZ":[-9.3,27.3],
                "seatsZ":[-1.5,20.1], "wheel":"tt-wheel"})
    steel, chrome, dark = hardware()
    shell = mat("Sunflower ABS", "#ffd02e", .02, .32)
    rib = mat("Honey ABS", "#e99a0d", 0, .43)
    nylon = mat("Axle nylon", "#fff9e8", 0, .33)
    brushed = mat("Nickel can", "#aebcc8", .51, .36)
    bronze = mat("Bushing", "#d8a751", .68, .35)
    # Housing coordinates come from the 70 mm envelope on the drawing.
    for sign in (-1,1):
        mount("gearbox-a" if sign<0 else "gearbox-b", (-1.5,sign*8.8,0), 3)
    holes = [(-1.5, side*8.8, 1.5) for side in (-1,1)] + [(18.9, 0, 2.74)]
    case = box("Gearbox", (6.1,0,9.3), (48.2,22.44,18.6), shell)
    drill(case, holes, .79)
    seam = box("Mould split", (6.1,0,9.33), (48.23,22.47,.23), rib)
    drill(seam, holes, .06)
    for side in (-1,1):
        face = 9.3+9.3*side
        for xx, yy in [(-1.5,8.8), (-1.5,-8.8)]:
            ring("Moulded hole rim", (xx,yy,face+side*.09), 2, 1.5, .21, shell)
        # Two shaft supports and a countershaft cap.
        ring("Bearing socket", (18.9,0,face+side*.51), 4.18, 2.76, 1.07, rib)
        ring("Bearing face", (18.9,0,face+side*.78), 3.86, 2.74, .77, shell)
        cyl("Countershaft cap", (7.65,0,face+side*.39), 2, .82, shell, .19)
        ring("Plug marking", (7.65,0,face+side*.83), 1.29, 1.13, .09, rib)
        for x in (-4.12,27.66):
            for y in (-8.65,8.65):
                ring("Boss", (x,y,face+side*.07), 1.32, .84, .17, rib)
                cyl("Boss recess", (x,y,face+side*.07), .84, .17, "#8d5a1c", n=20)
        for y in (-6.29,6.29):
            cyl("Motor retention post", (-4.13,y,face+side*.19), 1.37, .43, shell,.12)
        box("Motor seat rib", (-11.33,0,face+side*.15), (11.1,16.3,.36), shell, .15)
    _shaft("Axle", (18.9,0,9), 36.6, nylon)["group"] = "tt-output"
    # Slender front locating tab and M3 hole parallel to the axle.
    drill(box("Nose tab",(32.36,0,9.3),(5.28,5,2.8),shell),[(32.59,0,1.5)],.38)
    mount("nose", (32.59,0,7.9), 3)
    # Brushed motor can, endbell and narrower rear spindle cap.
    rx=(0,90,0)
    cyl("Stator jacket", (-23.44,0,9.3), 9.5, 15.08, brushed,.35,rx,48)
    cyl("Can crimp", (-30.82,0,9.3), 9.51,.69, chrome,.16,rx,48)
    cyl("Brush cover", (-32.42,0,9.3), 9.11,2.86,dark,.3,rx,48)
    cyl("Rear bearing", (-34,0,9.3), 3.23,1.1,steel,.19,rx)
    cyl("Bushing", (-34.69,0,9.3), 1.56,.62,bronze,.12,rx)
    for i in range(8):
        a = i*pi/4
        box("Brush vent",(-33.855,5.3*cos(a),9.3+5.3*sin(a)),(.04,2.65,1.26),
            "#090f18",rot=(degrees(a),0,0))
    for side in (-1,1):
        for i in (-1,1):
            box("Motor retainer bar",(-22.75,i*10.97,9.3+side*5.85),(22,.5,2.28),
                chrome,.18)
        box("End clip",(-33.99,0,9.3+side*5.85),(.64,22.4,2.28),steel,.18)
        box("Clip flange",(-13.27,10.86*side,9.3),(3.34,.75,12.7),chrome,.28)
        terminal = "A" if side<0 else "B"
        y = side*10.09
        box(terminal+" terminal",(-32.65,y,9.3),(.62,4.72,2.23), bronze,.18)
        box("Terminal eye",(-32.98,side*11.23,9.3),(.05,1.13,1.09),dark)
        pin(terminal, (-32.65,side*11.23,9.3), "motor",
            direction=[-1,0,0])
    label("1 : 48", (-10.95,0,18.964), 2.44, "#8a5013")
    label("TT", (7.68,5.5,18.627), 2.25, "#b47911")


def wheel():
    part("tt-wheel", "TT 63 mm spoked wheel with silicone tread", "mechanical",
         "https://www.adafruit.com/product/3766",
         "63 × 29 mm envelope. Tread pattern and hub depth are approximated. "
         "The double-flat hub accepts the TT model with 0.05 mm radial clearance.",
         massG=38, diameterMm=63, widthMm=29,
         mountProfile={"type":"double-flat","mate":"tt-5.4x3.7","axis":[0,0,1],
                       "position":[0,0,0],"depth":11.5, "diameter":5.5,"acrossFlats":3.8})
    tang = mat("Tangerine resin", "#ff881d", .04, .31)
    light = mat("Polished lip", "#ffb249", .02, .29)
    tread = mat("Frosted silicone", "#ffeadf", .01, .57, alpha=.92)
    treadcap = mat("Tread caps", "#fff3e5", 0, .54)
    ring("Rim", (0,0,14.5), 26.8,22.4,26.2,tang,n=80)
    for z in (1.65,27.35):
        ring("Bead", (0,0,z), 27.5,21.9,1.05,light,n=80)
        ring("Lip", (0,0,z), 23.09,22.55,1.25,tang,n=80)
    _shaft("Double-flat hub", (0,0,5.75), 11.5,tang,socket=True)
    ring("Hub boss", (0,0,12.65),4.2,1.12,2.3,tang,n=48)
    ring("Screw seat", (0,0,16.2),4.16,1.12,5.09,light,n=48)
    bolt_holes = []
    for i in range(5):
        a=i*tau/5+pi/2
        c,s = cos(a),sin(a)
        for k in (-1,1):
            # Twin spokes per blade, with a raised fillet above each spine.
            x, y = 14.55*c-k*2.25*s, 14.55*s+k*2.25*c
            box("Spoke",(x,y,14.5),(17.16,2.47,7.74),tang,.49,(0,0,degrees(a)))
            box("Rib",(x,y,18.38),(15.85,1.29,.47),light,.23,(0,0,degrees(a)))
        bolt_holes.append((6.37*c,6.37*s,.98))
    hub=cyl("Hub flange",(0,0,14.5),8.14,8,tang,n=60)
    drill(hub, bolt_holes+[(0,0,4.13)],.21)
    # Round tyre shoulders and chevrons over the silicone surface.
    ring("Tyre", (0,0,14.5),30.49,26.7,26.2,tread,n=96)
    for sign in (-1,1):
        z=14.5+sign*13.7
        ring("Shoulder", (0,0,z),30.24,24.41,1.6,tread,n=96)
        ring("Bead guard",(0,0,z+sign*.74),25.5,24.05,.12,treadcap,n=96)
    for i in range(32):
        a=i*tau/32
        # Local Y is tangent, Z is axial. Each chevron half points oppositely.
        for sign in (-1,1):
            box("Traction lug",(30.91*cos(a),30.91*sin(a),14.5+sign*6.51),
                (1.18,2.87,13.94),treadcap,.39,(sign*18,0,degrees(a)))


MODELS = {"hc-sr04": ultrasonic, "sg90": servo, "tt-motor": motor, "tt-wheel": wheel}
