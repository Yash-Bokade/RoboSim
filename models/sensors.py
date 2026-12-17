"""Optical sensor studies. All dimensions and attachment coordinates are in mm."""

from math import cos, radians, sin, tau

import bpy
from kit import box, cyl, drill, label, mat, mount, part, pin, ring, sphere, wire


def plate(name, xy, z0, z1, material, bores):
    """Extrude an anticlockwise outline and open all vertical mounting holes."""
    n = len(xy)
    vertices = [(x, y, z) for z in (z0, z1) for x, y in xy]
    faces = [tuple(reversed(range(n))), tuple(range(n, 2*n))]
    for i in range(n):
        j = (i+1) % n
        faces.append((i, j, j+n, i+n))
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(vertices, [], faces)
    mesh.update()
    board = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(board)
    mesh.materials.append(material)
    drill(board, bores, .05)


def camera():
    # Rotate the v2.1 drawing 90 degrees clockwise so the ribbon exits toward -Y.
    drawing = "https://datasheets.raspberrypi.com/camera/camera-module-2-mechanical-drawing.pdf"
    schematic = "https://datasheets.raspberrypi.com/camera/camera-module-2-schematics.pdf"
    y = 11.931 - 4.7 - 8.5/2
    part("camera-v2", "Raspberry Pi Camera Module v2.1", "sensor", drawing,
         "Board outline, bore centers and sensor position follow the v2.1 drawing. "
         "Lens stack height, copper, silkscreen, passives and cable-slot depth are illustrative. "
         "J1 uses the v2.1 schematic pin numbers. Check ribbon orientation against real hardware.",
         references=[schematic, "https://www.raspberrypi.com/documentation/accessories/camera.html"],
         sensor={"type":"IMX219", "resolution":[3280,2464], "origin":[0,round(y,3),6.5],
                 "axis":[0,0,1], "horizontalFovDeg":62.2, "verticalFovDeg":48.8},
         interface="MIPI CSI-2, two lanes", supplyV=3.3)
    pcb = mat("Emerald mask", "#09714C", .08, .32)
    silk = "#F0F7E6"
    copper = mat("Mask relief", "#1A895E", .17, .33)
    tin = mat("Solder", "#D7DAE4", .73, .32)
    gold = mat("Plated gold", "#FFC964", .63, .24)
    black = mat("LCP", "#1C202B", .04, .45)
    anod = mat("Lens barrel", "#343749", .42, .26)
    poly = mat("Polyimide", "#CD6524", .13, .33)
    glass = mat("Front element", "#134994", .48, .12)
    pts = []
    for side, (cx, cy) in enumerate(((10.5,9.931),(-10.5,9.931),(-10.5,-9.931),(10.5,-9.931))):
        for i in range(9):
            a = radians(side*90 + 90*i/8)
            pts.append((cx+2*cos(a),cy+2*sin(a)))
    holes = [(x, yy, 1.1) for yy in (9.931,-2.569) for x in (-10.5,10.3)]
    plate("FR-4", pts, 0, 1, pcb, holes)
    for i, (x, yy, r) in enumerate(holes,1):
        mount("H"+str(i), (x,yy,0), 2*r)
        ring("Copper clearance", (x,yy,1.008), 1.64, 1.52, .016, copper)
    # Front-side routed pairs below the solder mask, with small buried-via markings.
    for sign in (-1,1):
        for i in range(6):
            lane = 4.7+i*.33
            wire("MIPI trace", [(sign*lane,10.7,1), (sign*lane,4,1),
                                (sign*(lane+1.8),2.2,1),(sign*(lane+1.8),-4.2,1),
                                (sign*(lane-.9),-6.9,1),(sign*(lane-.9),-10.75,1)],
                 .055,copper)
            cyl("Tent", (sign*lane,10.7,1), .128,.03,black,n=10)
        for i in range(3):
            x = sign*(7.6 + i*.5)
            cyl("Test pad", (x,8.9,1.006),.17,.025,gold,n=16)
        for i in range(5):
            x = sign*10
            yy = 1.2+i*1.28
            box("Termination",(x,yy,1.122),(1.54,.73,.25),tin,.06)
            box("Filter",(x,yy,1.2),(1.01,.75,.42),black if i%3 else "#BD9867",.05)
    # Flex, sensor carrier, radial ridges and front glass.
    box("Board-to-board connector",(0,-3.66,1.53),(9.64,2.25,1.08),black,.14)
    box("Flex tail",(0,-2.1,2.1),(7.88,5.05,.15),poly,.06)
    for i in range(23):
        box("Flex trace",((i-11)*.31,-2.4,2.182),(.105,2.03,.018),"#FFA954")
    box("Bond line",(0,-4.12,2.23),(8.71,.76,.35),black,.08)
    box("Carrier",(0,y,1.53),(8.5,8.5,1.05),black,.22)
    box("Sensor package",(0,y,2.94),(8.45,8.45,1.84),anod,.24)
    cyl("Focus holder",(0,y,4.37),3.88,1.33,black,.16,n=64)
    for i in range(32):
        a = tau*i/32
        box("Grip",(3.73*cos(a),y+3.73*sin(a),4.44),(.47,.27,1.06),anod,.07,(0,0,i*360/32))
    ring("Thread",(0,y,5.25),3.46,2.49,1.31,anod,n=64)
    ring("Front ring",(0,y,6.05),3.38,2.53,.43,black,n=64)
    ring("Coating",(0,y,6.16),2.57,2.42,.1,"#8385C6",n=64)
    cyl("Pupil",(0,y,5.74),2.55,.63,"#070919",n=48)
    sphere("Lens",(0,y,5.93),(2.45,2.45,.57),glass,n=48)
    sphere("Optical center",(0,y,6.23),(1.41,1.41,.3),"#0F1C39",n=36)
    label("Camera Module v2.1",(0,-7.56,1.03),1.76,silk)
    label("Raspberry Pi",(0,-9.52,1.03),1.26,silk)
    label("IMX219",(0,9.54,1.03),1.31,silk)
    # Rear ribbon receptacle. J1 pin 12 is open on the official v2.1 schematic.
    box("Socket",(0,-8.65,-.8),(20.8,4.43,1.6),"#F1E6C9",.17)
    box("Cable slot",(0,-11.3,-.83),(16.12,1.01,.83),black,.06)
    box("Latch",(0,-11.23,-1.57),(18.27,1.38,.82),"#493839",.14)
    for side in (-1,1):
        box("Guide",(9.46*side,-11.32,-.8),(1.76,1.2,1.59),"#F1E6C9",.12)
    names = ("GND","D0-","D0+","GND","D1-","D1+","GND","CLK-","CLK+","GND",
             "ENABLE","NC","SCL","SDA","3V3")
    for i, net in enumerate(names):
        x = i-7
        box("J1 socket spring",(x,-11.33,-.83),(.41,1.16,.25),gold,.04)
        box("J1 SMT foot",(x,-5.98,-.16),(.48,1.47,.32),tin,.05)
        kind = {"GND":"ground","3V3":"power","NC":"unused"}.get(net,"signal")
        pin(str(i+1),(x,-11.91,-.83),kind,label=net,connector="J1",direction=[0,-1,0])
    for x in (-5.8, 0, 5.8):
        box("LDO",(x,3.81,-.58),(3.61,2.92,1.15),black,.15)
        for j in range(3):
            for side in (-1,1):
                box("Lead",(x+j-1,3.81+side*1.72,-.23),(.41,.86,.47),tin,.06)
    label("1",( -8.43,-5.45,-.03),1.05,silk,(180,0,0))
    label("15",(8.43,-5.45,-.03),1.05,silk,(180,0,0))
    label("CSI-2",(0,-2.65,-.03),1.59,silk,(180,0,0))


def lidar():
    # SLAMTEC fig 5-2. Base datum is the lower side of the asymmetric fixed frame.
    cx = -13.23
    motor = cx + 45.5
    part("rplidar-a1", "RPLIDAR A1M8 R5", "sensor",
         "https://cdn-shop.adafruit.com/product-files/4010/4010_datasheet.pdf",
         "SLAMTEC A1M8 rev 2.1, figures 2-1, 2-6 and 5-2. Dimensions reference "
         "the production frame with separate motor and serial headers. Z=0 is the lower "
         "mounting face. Bore diameters, belt, lens geometry, connectors and finish are "
         "representative. Scan origin is the rotation axis in the optical plane.",
         sensor={"type":"lidar", "axis":[0,-1,0], "origin":[cx,0,21],
                 "rangeMm":[150,12000], "sweepDeg":360, "scanHz":5.5},
         joint={"type":"continuous", "axis":[0,0,1], "pivot":[cx,0,21],
                "node":"rplidar-rotor"}, interface="UART 115200", supplyV=5)
    black = mat("Charcoal nylon","#1D212E",.15,.36)
    trim = mat("Edge coating","#3B4052",.3,.29)
    rubber = mat("Timing belt","#12151D",0,.78)
    red = mat("Signal red","#EC3946",.1,.33)
    silver = mat("Brushed steel","#AEBBC4",.82,.23)
    brass = mat("Brass pins","#ECA346",.72,.25)
    optic = mat("Lens coating","#234688",.45,.11)
    shadow = "#0B0C18"
    # Main plate with four independent stand-offs on the 56/40 mm hole pattern.
    holes = [(cx+x,side*y,1.45) for x,y in ((-28,28),(42,20)) for side in (-1,1)]
    half = [(-35.14,0),(-34.4,-15),(-31.6,-28.9),(-30.5,-30.6),(-28,-31.6),
            (-16,-34.28),(-7,-34.97),(0,-35.14),(9,-34.68),(18,-33.25),
            (28,-30.41),(36,-26.91),(44,-22.89),(52,-17.42),(57,-13.0),
            (60,-8.02),(61.6,-2.6),(61.6,0)]
    outline = [(cx+x, y) for x,y in half + [(x,-y) for x,y in half[-2:0:-1]]]
    plate("Mount chassis",outline,0,5.5,black,holes)
    for i,(x,y,r) in enumerate(holes,1):
        mount("H"+str(i), (round(x,3),y,0), 2*r)
        ring("Frame insert",(x,y,2.79),2.95,r,5.78,trim)
        ring("Mount lip",(x,y,5.75),2.55,r,.15,silver)
    # Drive and electronics on the underside.
    cyl("Motor casing",(motor,0,-9.5),16,19,trim,.79,n=64)
    cyl("Round cover",(motor,0,-18.94),15.72,1.12,black,.43,n=64)
    cyl("End bearing",(motor,0,-20.24),3.85,1.52,silver,.31)
    ring("Motor seam",(motor,0,-16.55),16.05,15.72,1.11,rubber,n=64)
    cyl("Logic cover",(cx,0,-3.49),29.45,6.98,black,.93,n=64)
    for dx in (-11,11):
        for dy in (-11,11):
            cyl("Pan screw",(cx+dx,dy,-7.32),1.96,.77,silver,.22,n=20)
            box("Drive slot",(cx+dx,dy,-7.72),(2.3,.48,.07),shadow)
    # Physical connection points follow the bottom-view diagram, inverted in Y.
    for x, z, connector, pins in [
        (cx+24,-8.7,"CORE",(("TX","output"),("RX","input"),("VCC_5","power"),("GND","ground"))),
        (motor-10,-20.24,"MOTOR",(("VMOTO","power"),("MOTOCTL","input"),("GND","ground"))),
    ]:
        core = connector == "CORE"
        h = 3.54 if core else 1.48
        box(connector+" shroud",(x,0,z),(5,len(pins)*1.25+2.6,h),"#E2DBC6",.23)
        box(connector+" opening",(x if core else x-2.49,0,z-h/2 if core else z),
            (3 if core else .05,len(pins)*1.25+.6,.05 if core else 1.2),shadow)
        for i,(name,kind) in enumerate(pins):
            y = (i-(len(pins)-1)/2)*1.25
            if core:
                box("UART contact",(x,y,z-h/2),(1.24,.38,.57),brass,.06)
                pos = (x,y,z-h/2-.285)
            else:
                box("Motor contact",(x-2.57,y,z),(.72,.38,.39),brass,.04)
                pos = (x-2.93,y,z)
            pin(connector+"-"+name, tuple(round(v,4) for v in pos),kind,
                label=name, connector=connector)
    cyl("Fixed race",(cx,0,5.78),34.71,.56,trim,.15,n=96)
    cyl("Primary pulley",(cx,0,8.17),29.6,4.3,black,.54,n=96)
    cyl("Motor pulley",(motor,0,8.23),8.81,5.16,black,.44,n=48)
    cyl("Motor shaft",(motor,0,11),4.33,1.21,silver,.23)
    cyl("Retainer",(motor,0,11.92),2.41,.76,black,.21)
    box("Retainer slot",(motor,0,12.31),(2.73,.61,.1),shadow)
    for x,r in ((motor,8.87),(cx,29.66)):
        ring("Pulley groove",(x,0,8),r,r-.43,1.87,rubber,n=72)
    for side in (-1,1):
        wire("Drive belt",[(cx+13.56,side*26.63,8),(motor+4.08,side*8.1,8)],.74,rubber)
    # Two radial through-bores seat the recessed lens assemblies inside the sweep.
    shell = cyl("Drum",(cx,0,20.28),35,19.08,black,n=96)
    ports = [(-20,3.5,"#AE233E"), (16.5,5,optic)]
    for dx,r,_ in ports:
        cutter = cyl("Window cut",(cx+dx,-29,21),r,22,black,rot=(90,0,0))
        mod = shell.modifiers.new("Optical cavity",'BOOLEAN')
        mod.operation = 'DIFFERENCE'
        mod.object = cutter
        bpy.context.view_layer.objects.active = shell
        bpy.ops.object.modifier_apply(modifier=mod.name)
        bpy.data.objects.remove(cutter, do_unlink=True)

    def rotor(obj):
        obj["group"] = "rplidar-rotor"

    rotor(shell)
    for dx, r, color in ports:
        x = cx+dx
        y = -24.2 if dx<0 else -26.2
        rotor(ring("Baffle",(x,y,21),r,.76*r,2.21,trim,(90,0,0)))
        rotor(cyl("Inner rim",(x,y+.46,21),r*.78,.89,shadow,rot=(90,0,0)))
        rotor(sphere("Emitter" if dx<0 else "Receiver",(x,y,21),(.66*r,1.02,.66*r),color))
    rotor(ring("Racing stripe",(cx,0,12.09),35.01,34.52,1.73,red,n=96))
    rotor(cyl("Lid",(cx,0,29.46),34.88,.86,trim,.4,n=96))
    rotor(ring("Trim",(cx,0,29.86),33.5,33.02,.08,silver,n=96))
    rotor(cyl("Medallion",(cx,0,29.905),15.07,.06,black,n=64))
    rotor(label("RPLIDAR",(cx,1.53,29.95),5.7,"#ECF1FB"))
    rotor(label("A1  /  360",(cx,-3.68,29.95),2.49,red))
    for i in range(3):
        t = radians(-90+i*120)
        x, y = cx+28*cos(t), 28*sin(t)
        rotor(cyl("Recess",(x,y,29.90),3.24,.05,shadow))
        rotor(cyl("Screw",(x,y,29.94),2.36,.06,black))
        rotor(cyl("Hex drive",(x,y,29.98),1.14,.04,trim,n=6))


MODELS = {"camera-v2":camera, "rplidar-a1":lidar}
