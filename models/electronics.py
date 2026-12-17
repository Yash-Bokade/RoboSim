"""Through-hole electronics. Package dimensions in mm, lead tips trimmed for display."""
from math import cos, sin, radians, tau, pi

import bpy

from kit import box, cyl, drill, label, mat, mount, part, pin, ring, wire


def tin():
    return mat("Tinned copper", "#ccd3de", .77, .28)


def _profile(name, rows, finish, *, n=48, flat=None, bands=None):
    """Turn a radial profile into a solid. Each row is (height, radius)."""
    vertices = []
    for height, radius in rows:
        for k in range(n):
            x = radius * cos(tau*k/n)
            vertices.append((max(x, flat) if flat is not None else x,
                             radius * sin(tau*k/n), height))
    top = len(vertices) - n
    faces = [tuple(reversed(range(n))), tuple(range(top, top+n))]
    for offset in range(0, top, n):
        for i in range(n):
            a, b = offset+i, offset+(i+1) % n
            faces.append((a, b, b+n, a+n))
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(vertices, [], faces)
    mesh.materials.append(finish)
    for index, band in (bands or {}).items():
        mesh.materials.append(band)
        for face in mesh.polygons[2+n*index:2+n*(index+1)]:
            face.material_index = len(mesh.materials)-1
    for face in mesh.polygons[2:]:
        face.use_smooth = True
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    return obj


def _lamp(rgb):
    # Keep lead spacing and polarity flat from the maker's dimensioned drawing.
    if rgb:
        colors = {"Red die": "#ff3f56", "Blue die": "#5090ff", "Green die": "#56eeac"}
        pinout = [("R", -1.905, 4.5), ("K", -.635, 7), ("B", .635, 3.5), ("G", 1.905, 6)]
        slug, mpn, name = "led-5mm-rgb", "WP154A4SUREQBFZGC", "5 mm RGB LED, common cathode"
    else:
        colors = {"Red die": "#ff273c"}
        pinout = [("K", -1.27, 4.5), ("A", 1.27, 6)]
        slug, mpn, name = "led-5mm-red", "WP7113ID", "5 mm diffused red LED"
    part(slug, name, "LEDs", f"https://www.kingbrightusa.com/images/catalog/spec/{mpn}.pdf",
         "Pin 1 on flat side. Shortened leads. Lens transparency and die structure are illustrative.",
         manufacturer="Kingbright", mpn=mpn, pitchMm=1.27 if rgb else 2.54,
         lensMaterial="Epoxy lens", emitterMaterials=colors)
    nickel = tin()
    lens = mat("Epoxy lens", "#b6efff" if rgb else "#ff0d2f",
               roughness=.15, alpha=.26 if rgb else .63)
    for i, (terminal, x, length) in enumerate(pinout, 1):
        pin(terminal, (x, 0, 0), "cathode" if terminal == "K" else "anode", number=i)
        z = 2.2 if terminal == "K" else 3.75
        box("Lead "+terminal, (x, 0, (z-length)/2), (.5, .5, length+z), nickel, .045)
        box("Shoulder", (x, 0, .46), (.68, .52, .92), nickel, .055)
    # Seamless dome and a separate wider foot. The clipped side denotes pin 1.
    _profile("Lens foot", [(.7, 2.85), (.8, 2.95), (1.61, 2.95), (1.7, 2.84)],
             lens, flat=-2.48)
    dome = [(1.7, 2.5), (6.8, 2.5)]
    for i in range(1, 13):
        a = radians(i * 7.4)
        dome.append((6.8 + 2.5*sin(a), 2.5*cos(a)))
    _profile("Cast dome", dome, lens)
    # Bond wires and dies remain individually addressable behind the lens.
    cathode = pinout[1 if rgb else 0][1]
    center = -.57 if rgb else -.42
    box("Cathode shelf", ((cathode+center)/2, 0, 2.35),
        (abs(cathode-center)+.5, .6, .6), nickel, .065)
    reflector = _profile("Reflector", [(2.6,.27), (2.8,.33), (3.27,.82), (3.54,.82)], nickel)
    reflector.location.x = center
    ring("Reflector lip", (center,0,3.62), .82, .69, .16, nickel)
    gold = mat("Bond gold", "#ffcb66", .78, .24)
    anodes = [x for terminal, x, _ in pinout if terminal != "K"]
    for idx, ((name, color), endpoint) in enumerate(zip(colors.items(), anodes)):
        y = (idx-1)*.37 if rgb else 0
        box("Die", (center, y, 3.62), (.43, .31, .16), mat(name, color, emission=.4), .025)
        wire("Bond", [(center,y,3.7), (center,y,4.15),
                      ((center+endpoint)*.5,y,4.37), (endpoint,0,3.73)], .037, gold, True)


def resistor():
    part("resistor-330r", "330 Ω carbon film resistor, ¼ W, ±5%", "Resistors",
         "https://cdn-reichelt.de/documents/datenblatt/B400/1_4W%23YAG.pdf",
         "CFR-25 series dimensions. Leads formed to fit a 0.1 inch grid and cut to length.",
         manufacturer="Yageo", mpn="CFR-25JR-52-330R", pitchMm=10.16,
         resistanceOhm=330, tolerancePercent=5, powerW=.25,
         bandColors=["orange", "orange", "brown", "gold"])
    orange = mat("Orange 3", "#f57824")
    rows = [(-3.15,.55), (-3.05,.9), (-2.82,1.08), (-2.64,1.15),
            (-2.22,1.15), (-2.03,1.14), (-1.62,1.04), (-1.43,1.02),
            (-1.04,1.02), (-.34,1.02), (.05,1.02), (1.5,1.02),
            (2.03,1.14), (2.19,1.15), (2.64,1.15), (2.82,1.08), (3.05,.9), (3.15,.55)]
    bands = {3:orange, 7:orange, 9:mat("Brown x10", "#763e2e"),
             13:mat("Gold 5 percent", "#d0a142", .57, .33)}
    body = _profile("Lacquer", rows, mat("Biscuit", "#e7c18c"), bands=bands, n=32)
    body.rotation_euler.y = pi/2
    body.location.z = 1.25
    for i, sign in enumerate((-1, 1), 1):
        x = 5.08*sign
        pin(str(i), (x, 0, 0), "passive")
        points = [(3.05*sign, 0, 1.25)]
        for j in range(9):
            a = pi*j/16
            points.append((sign*(4.18 + .9*sin(a)), 0, .35 + .9*cos(a)))
        wire("Formed lead", points+[(x, 0, -4.5)], .3, tin())


def capacitor():
    part("capacitor-330uf", "330 µF 16 V radial electrolytic capacitor", "Capacitors",
         "https://www.nichicon.co.jp/english/series_items/catalog_pdf/e-uvr.pdf",
         "UVR, 8 × 11.5 mm. Shortened leads. White stripe indicates negative terminal.",
         manufacturer="Nichicon", mpn="UVR1C331MPD", pitchMm=3.5,
         capacitanceUF=330, ratedVoltageV=16, tolerancePercent=20)
    nickel = tin()
    for i, sign in enumerate((-1,1), 1):
        length = 6 if i == 1 else 4
        pin("+" if i == 1 else "-", (sign*1.75,0,0), "positive" if i == 1 else "negative",
            number=i)
        cyl("Radial lead", (sign*1.75,0,(.6-length)/2), .3, length+.6, nickel, .05, n=16)
    # Recessed seal, crimp and exposed vent disk.
    cyl("Rubber seal", (0,0,.27), 3.58, .5, "#14151c", .08)
    sleeve = _profile("PET sleeve", [(.05,3.52),(.08,3.75),(.2,3.95),(.38,4),
                                    (.82,4),(.99,3.82),(1.13,3.76),(1.36,3.8),(1.5,3.97),
                                    (1.62,4),(11.15,4),(11.4,3.9),(11.5,3.71)],
                      mat("Midnight PET", "#222940", roughness=.34))
    # Front lettering remains tangent to the curved sleeve at each letter.
    ink = mat("Screen print", "#ecf2fa")
    sleeve.data.materials.append(ink)
    for poly in sleeve.data.polygons[2:]:
        if (poly.index-2)%48 in (45,46,47,0,1,2):
            poly.material_index = 1
    for z in (2.65, 4.85, 7.05, 9.25):
        label("-", (4.02,0,z), 2.08, "#273244", (90,0,90))
    for text, z, size in (("330uF",8.5,1.56),("16V",6.45,1.6),("UVR",4.58,1.2),("85 C",3.2,.86)):
        for index, char in enumerate(text):
            theta = (index-(len(text)-1)*.5)*size*.62/4.0
            label(char, (4.025*sin(theta),-4.025*cos(theta),z), size, ink,
                  (90,0,theta*180/pi))
    cyl("Aluminum vent", (0,0,11.47), 3.48, .08, nickel, .03, n=48)
    for theta in (0,120,240):
        a = radians(theta)
        box("Scored vent", (1.55*cos(a),1.55*sin(a),11.51), (3.1,.095,.012),
            "#667483", .005, (0,0,theta))


def button():
    part("button-b3f", "B3F-1000 tactile switch", "Switches",
         "https://omronfs.omron.com/en_US/ecb/products/pdf/en-b3f.pdf",
         "6 × 6 mm standard body. Terminal numbering follows the top view on page 4. "
         "The spring legs are shown straightened for the nominal hole centers.",
         manufacturer="Omron", mpn="B3F-1000",
         contacts={"released":[["1","2"],["3","4"]], "pressed":[["1","2","3","4"]]},
         actuator={"group":"plunger","axis":[0,0,-1],"travelMm":.25})
    obsidian = mat("Black nylon", "#272b37", roughness=.4)
    steel = mat("Retaining shield", "#afbacc", .72, .3)
    box("Housing", (0,0,1.525), (6,6,3.05), obsidian, .29)
    box("Housing lip", (0,0,2.78), (6.04,6.04,.33), "#161a23", .12)
    drill(box("Retainer", (0,0,3.2), (5.98,5.98,.4), steel),
          [(0,0,1.87)], bevel=.1)
    for sign in (-1,1):
        box("Crimp", (sign*2.95,0,2.55), (.24,2.0,1.53), steel, .09)
        box("Latch recess", (sign*3.07,0,2.46), (.04,1.2,.54), "#171b25", .018)
        box("Latch", (sign*3.11,0,2.37), (.1,1,.27), obsidian, .03)
    for number, (sx,sy) in enumerate(((1,-1),(-1,-1),(1,1),(-1,1)), 1):
        x,y = sx*3.25, sy*2.25
        pin(str(number), (x,y,0), "passive", group="A" if sy==-1 else "B")
        box("Leg", (x,y,-1.46), (.3,.7,4.08), tin(), .05)
        box("Terminal bend", (sx*3.06,y,.45), (.68,.7,.3), tin(), .07)
        cyl("Rivet", (sx*2.22,y,3.45), .44, .37, obsidian, .13, n=20)
    cyl("Plunger", (0,0,3.63), 1.75, 1.34, obsidian, .14)["group"] = "plunger"


def slide():
    part("slide-spdt", "OS102011MS2QN1 slide switch", "Switches",
         "https://www.ckswitches.com/media/1428/os.pdf",
         "Non-shorting ON-ON SPDT in position 2. Outer two lugs are mechanical locating tabs.",
         manufacturer="C&K", mpn="OS102011MS2QN1", pitchMm=2,
         contacts={"left":[["1","2"]], "right":[["2","3"]]},
         actuator={"group":"slider", "axis":[-1,0,0], "travelMm":2})
    nickel = tin()
    steel = mat("Brushed steel", "#b2bbcd", .8, .32)
    nylon = mat("Black polymer", "#292e39")
    box("Insulator", (0,0,.68), (8.1,4.02,1.36), mat("Phenolic", "#87432a"), .19)
    for sign in (-1,1):
        box("Side wall", (sign*4.17,0,2.36), (.26,4.24,4.68), steel, .09)
        box("Locating tab", (sign*4.1,0,-.68), (.4,1.2,1.64), steel, .09)
        mount("Tab "+str(sign), (sign*4.1,0,0), 1.5)
        box("Shield face", (0,sign*2,2.7), (8.37,.3,3.99), steel, .12)
        for x in (-2.85,2.85):
            box("Crimp", (x,sign*2,1.18), (1.19,.26,2.3), steel, .06)
            box("Crimp opening", (x,sign*2.155,1.97), (.94,.02,.86), "#242933", .006)
            box("Latch", (x,sign*2.166,1.84), (.78,.04,.45), nickel, .018)
        box("Guide", (0,sign*1.52,4.55), (8.44,1.16,.3), steel, .07)
        box("Stop", (sign*3.13,0,4.55), (2.12,2,.3), steel, .07)
    box("Slide recess", (0,0,4.2), (7.65,3.7,.45), "#10131a", .1)
    for i,x in enumerate((-2,0,2),1):
        pin(str(i), (x,0,0), "passive", label="COM" if i==2 else "Throw "+str(i))
        box("Terminal", (x,0,-1.31), (.5,.3,2.98), nickel, .04)
        box("Terminal shoulder", (x,0,.03), (.66,.37,.4), nickel, .06)
    box("Handle", (1,0,6.48), (2,1.55,4.33), nylon, .13)["group"] = "slider"
    for i in range(5):
        box("Grip", (.25+i*.375,0,8.641), (.16,1.45,.118),
            "#393f4e", .055)["group"] = "slider"


def regulator():
    part("lm7805", "LM7805CT linear regulator, 5 V", "Voltage regulators",
         "https://www.ti.com/lit/ds/symlink/lm340.pdf",
         "TI NDE0003B TO-220 outline. LM340T5 marking per TI package addendum. Tab is at ground. Trimmed leads, "
         "mounting plane at the shoulders. Tab hole runs along Y.",
         manufacturer="Texas Instruments", mpn="LM7805CT/NOPB", pitchMm=2.54,
         outputVoltageV=5, tabConnection="GND", tabHoleAxis=[0,1,0])
    nickel = tin()
    # Page 28, NDE0003B. Coordinate system looks at the marked face from -Y.
    tab = box("Thermal tab", (0,0,0), (10.16,15,1.27), nickel)
    drill(tab, [(0,4.7,1.92)], bevel=.14)
    tab.rotation_euler.x = pi/2
    tab.location = (0,2.035,11.1)
    mount("Tab", (0,2.035,15.8), 3.84)
    box("Molded epoxy", (0,-.195,7.925), (10.16,3.29,8.65),
        mat("Epoxy resin", "#303441", roughness=.5), .26)
    box("Parting line", (0,0,7.925), (10.18,.1,8.63), "#20232b", .04)
    for i,(x,name) in enumerate(((-2.54,"IN"), (0,"GND"), (2.54,"OUT")),1):
        pin(name, (x,0,0), "ground" if name=="GND" else "power", number=i)
        box("Leg", (x,0,-2.42), (.81,.38,5.16), nickel, .075)
        box("Lead shoulder", (x,0,1.95), (1.3,.38,3.9), nickel, .09)
    cyl("Pin one", (-3.05,-1.84,4.88), .66,.023,
        "#191c23", rot=(90,0,0))
    ring("Mold mark", (-3.05,-1.86,4.88), .74,.65,.03,
         "#444752", rot=(90,0,0))
    for text,z,size in (("LM340T5",9.7,1.65), ("+5V",7.7,1.27)):
        label(text, (0,-1.85,z), size, "#d4dce9", (90,0,0))


MODELS = {
    "led-5mm-red": lambda: _lamp(False),
    "led-5mm-rgb": lambda: _lamp(True),
    "resistor-330r": resistor,
    "capacitor-330uf": capacitor,
    "button-b3f": button,
    "slide-spdt": slide,
    "lm7805": regulator,
}
