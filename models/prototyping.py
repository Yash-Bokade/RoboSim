"""Half-size solderless board and re-routable 0.1-inch header leads.

All coordinates and route calculations use millimetres. The strip layout drives
both the socket meshes and the circuit connection groups.
"""
import math
from functools import partial

import bpy
from mathutils import Vector

from kit import box, cyl, label, mat, part, pin


PITCH = 2.54
DECK = 9.3
BODY = 0.85
HALF_WIDTH = 41.3
BASE_URL = "https://www.adafruit.com/product/"


class _Surface:
    """One indexed mesh per molded bank instead of an object per contact."""

    def __init__(self):
        self.verts = []
        self.indices = {}
        self.faces = []
        self.slots = []
        self.materials = []

    def vertex(self, xyz):
        key = tuple(round(coord, 6) for coord in xyz)
        if key not in self.indices:
            self.indices[key] = len(self.verts)
            self.verts.append(key)
        return self.indices[key]

    def face(self, points, material):
        if material not in self.materials:
            self.materials.append(material)
        self.slots.append(self.materials.index(material))
        self.faces.append([self.vertex(p) for p in points])

    def join(self, outer, inner, material):
        """Two CCW rings. Outer to inner gives an upward-facing annulus."""
        for i in range(len(outer)):
            j = (i + 1) % len(outer)
            self.face((outer[i], outer[j], inner[j], inner[i]), material)

    def finish(self, name):
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata(self.verts, [], self.faces)
        for material in self.materials:
            mesh.materials.append(material)
        mesh.polygons.foreach_set("material_index", self.slots)
        mesh.update()
        obj = bpy.data.objects.new(name, mesh)
        bpy.context.collection.objects.link(obj)
        return obj


def _rect(xlo, ylo, xhi, yhi, z):
    return [(xlo, ylo, z), (xhi, ylo, z), (xhi, yhi, z), (xlo, yhi, z)]


def _square(x, y, radius, z):
    return _rect(x - radius, y - radius, x + radius, y + radius, z)


def _socket(grid, cell, x, y, colors):
    top, edge, cavity, metal, shadow = colors
    rim = _square(x, y, 0.92, DECK)
    throat = _square(x, y, 0.55, DECK - 0.41)
    clip = _square(x, y, 0.55, DECK - 0.97)
    gap = _square(x, y, 0.37, DECK - 1.10)
    # Physical funnel, dark bore and glint of the folded contact spring.
    grid.join(cell, rim, top)
    grid.join(rim, throat, edge)
    grid.join(throat, clip, cavity)
    grid.join(clip, gap, metal)
    grid.face(gap, shadow)


def _divisions(centers, low, high):
    return [low] + [(a + b) / 2 for a, b in zip(centers, centers[1:])] + [high]


def _outline(xs, ys, inset, z):
    """Perimeter vertices match the cell edges, with no T-junctions."""
    xl, xr = xs[0] - inset, xs[-1] + inset
    yb, yt = ys[0] - inset, ys[-1] + inset
    return ([(xl, yb, z)] + [(x, yb, z) for x in xs[1:-1]]
            + [(xr, yb, z)] + [(xr, y, z) for y in ys[1:-1]]
            + [(xr, yt, z)] + [(x, yt, z) for x in xs[-2:0:-1]]
            + [(xl, yt, z)] + [(xl, y, z) for y in ys[-2:0:-1]])


def _bank(name, xs, ys, ymin, ymax, colors, describe):
    grid = _Surface()
    bevel = 0.24
    u = _divisions(xs, -HALF_WIDTH + bevel, HALF_WIDTH - bevel)
    v = _divisions(ys, ymin + bevel, ymax - bevel)
    for i, x in enumerate(xs):
        for j, y in enumerate(ys):
            cell = _rect(u[i], v[j], u[i + 1], v[j + 1], DECK)
            _socket(grid, cell, x, y, colors)
            id_, group, kind = describe(i, j)
            pin(id_, (round(x, 3), round(y, 3), DECK), kind,
                group=group, connector="female")
    top = _outline(u, v, 0, DECK)
    lip = _outline(u, v, bevel, DECK - bevel)
    sides = _outline(u, v, bevel, BODY + bevel)
    base = _outline(u, v, 0, BODY)
    grid.join(lip, top, colors[0])
    grid.join(sides, lip, colors[0])
    grid.join(base, sides, colors[0])
    # Fan the bottom explicitly so long coplanar strips triangulate cleanly.
    center = (0, (ymin + ymax) / 2, BODY)
    for i in range(len(base)):
        grid.face((base[i], base[i - 1], center), colors[0])
    grid.finish(name)


def _breadboard():
    part("breadboard-400", "Half-size breadboard · 400 points", "prototyping",
         BASE_URL + "64",
         notes="Envelope includes adhesive. Unsplit buses, modeled clip mouths, "
               "approximate groove and rail offsets. Blue return markings for contrast. "
               "No optional backing plate. No voltage is implied by the printed signs.",
         pitch_mm=PITCH, mass_g=38, size_mm=[82.6, 55, DECK],
         connectivity="All contacts sharing a group are connected within this instance.",
         continuous_rails=True)
    case = mat("Ceramic white ABS", "#EFF3FA", roughness=0.40)
    funnel = mat("Recess bevel", "#B4C3D7", roughness=0.54)
    bore = mat("Clip well", "#3D4A62")
    brass = mat("Contact shoulders", "#C1A075", metallic=0.67, roughness=0.35)
    dark = mat("Contact slot", "#161D2E")
    colors = (case, funnel, bore, brass, dark)
    trench = mat("Channel floor", "#C4D0E0")
    pad = mat("Adhesive", "#C1BDAE", roughness=0.82)
    ink = mat("Grid ink", "#35405B")
    blue = mat("Return ink", "#2864D5")
    red = mat("Supply ink", "#E52F57")
    # Recessed channel leaves three 0.1-inch pitches between e and f.
    box("DIP channel", (0, 0, 3.8), (82.05, 4.76, 6.0), trench, 0.18)
    for y in (-1.50, 1.50):
        box("Molded rib", (0, y, 6.89), (81.8, 0.32, 0.2), case, 0.075)
    box("Foam · terminal field", (0, 0, BODY / 2), (81.95, 34.35, BODY), pad, 0.22)

    xs = [(i - 14.5) * PITCH for i in range(30)]
    for side, letters in [(-1, "abcde"), (1, "fghij")]:
        ys = sorted(side * (j + 1.5) * PITCH for j in range(5))
        lo, hi = sorted((side * 2.14, side * 17.5))
        _bank("Terminals " + letters, xs, ys, lo, hi, colors,
              lambda i, j: (f"{letters[j]}{i + 1}", f"{letters}:{i + 1}", "tie"))
        for y, letter in zip(ys, letters):
            for x in (-39.53, 39.53):
                label(letter, (x, y, DECK + 0.016), 1.98, ink)
        for col, x in enumerate(xs, 1):
            # Use a prominent marker every fifth column.
            label(str(col), (x, side * 15.89, DECK + 0.016), 1.49, ink)
            if col % 5 == 0 or col == 1:
                box("Index", (x, side * 16.80, DECK + 0.012), (0.90, 0.16, 0.024), ink)

    # Five blocks of five holes. Each horizontal bus is continuous over the gaps.
    buses = [(i + i // 5 - 14) * PITCH for i in range(25)]
    for side, bank in [(-1, "south"), (1, "north")]:
        ys = [side * 22.55 + shift for shift in (-PITCH / 2, PITCH / 2)]
        rails = (bank + "-", bank + "+")
        lo, hi = sorted((side * 17.60, side * 27.50))
        _bank("Power " + bank, buses, ys, lo, hi, colors,
              lambda i, j: (f"{rails[j]}:{i + 1}", rails[j], "bus"))
        box("Foam · " + bank, (0, side * 22.55, BODY / 2),
            (81.95, 9.32, BODY), pad, 0.22)
        for mark, y, stripe, tint in [("-", ys[0], ys[0] - 1.83, blue),
                                     ("+", ys[1], ys[1] + 1.83, red)]:
            box("Bus " + bank + mark, (0, stripe, DECK + 0.013),
                (76, 0.57, 0.026), tint)
            for x in (-39.30, 39.30):
                box("Polarity bar", (x, y, DECK + 0.013), (1.62, 0.34, 0.026), tint)
                if mark == "+":
                    box("Polarity stem", (x, y, DECK + 0.013), (0.34, 1.62, 0.026), tint)


# Each entry is one electrical interface, not a count of selectable colors.
LEADS = {"mm": ("1957", "red"), "mf": ("1954", "blue"), "ff": ("1950", "amber")}
PALETTE = {
    "red": "#ED314B", "blue": "#2983FF", "amber": "#FFB220",
    "green": "#13BE90", "black": "#24283C", "white": "#F8F8FB",
    "purple": "#AC6FF4", "pink": "#FC75B7", "orange": "#FF662B",
    "yellow": "#FFE452", "cyan": "#19DCE5",
}
GENDER = {"m": "male", "f": "female"}
PIN_HEIGHT = 6.0
SHELL_HEIGHT = 12.0
RADIUS = 0.71
SEGMENTS = 48
RING_SIDES = 10


def _connector(end, contact, gender, shell, edge, metal, gold, cavity):
    """Build from the mating plane upwards. A female opening faces -Z."""
    start_objects = set(bpy.context.scene.objects)
    x, y, z = contact
    pin(end, tuple(contact), "terminal", group="conductor", connector=GENDER[gender],
        node=end, insertion_mm=PIN_HEIGHT if gender == "m" else 0)
    if gender == "m":
        box(end + " pin", (x, y, z + PIN_HEIGHT / 2), (0.64, 0.64, PIN_HEIGHT),
            metal, 0.08)
        z += PIN_HEIGHT
    else:
        # Real flared square opening and inset spring contacts.
        grid = _Surface()
        outer = _square(x, y, 1.13, z)
        lip = _square(x, y, 0.74, z)
        bore = _square(x, y, 0.44, z + 0.45)
        seat = _square(x, y, 0.44, z + 1.54)
        grid.join(lip, outer, shell)
        grid.join(bore, lip, edge)
        grid.join(seat, bore, gold)
        grid.face(seat[::-1], cavity)
        side = _square(x, y, 1.22, z + 0.09)
        cuff = _square(x, y, 1.22, z + 1.75)
        grid.join(outer, side, shell)
        grid.join(side, cuff, shell)
        grid.face(cuff, shell)
        grid.finish(end + " receptacle")
    offset = 1.70 if gender == "f" else 0
    h = SHELL_HEIGHT - offset
    box(end + " housing", (x, y, z + offset + h / 2), (2.44, 2.44, h), shell, 0.11)
    box(end + " guide", (x, y, z + 2.45), (2.49, 2.49, 0.48), edge, 0.06)
    box(end + " backstop", (x, y, z + 11.55), (2.49, 2.49, 0.85), edge, 0.09)
    box(end + " window", (x, y - 1.22, z + 7.25), (1.43, 0.07, 3.4), cavity, 0.03)
    box(end + " latch", (x, y - 1.26, z + 7.36), (1.14, 0.09, 2.5), edge, 0.04)
    box(end + " crimp", (x, y - 1.25, z + 5.82), (1.05, 0.07, 0.38), gold, 0.03)
    # A service ridge on the opposite face.
    box(end + " key", (x, y + 1.22, z + 7.25), (0.83, 0.09, 6.5), edge, 0.04)
    cyl(end + " bushing", (x, y, z + SHELL_HEIGHT + 0.31), 0.91, 0.66, shell, 0.09, n=16)
    # Keep each plug movable relative to its own contact anchor in the GLB.
    for obj in set(bpy.context.scene.objects) - start_objects:
        obj["group"] = end
        for mod in obj.modifiers:
            if mod.type == "BEVEL":
                mod.segments = 1
    return Vector((x, y, z + SHELL_HEIGHT))


def _route(a, b, length, bend):
    """Fit a tapered arch to the available insulated length in the rest pose."""
    span = b - a
    lateral = Vector((-span.y, span.x, 0))
    if lateral.length < PITCH - 1e-5:
        raise ValueError("Connector axes must be at least one header pitch apart")
    lateral.normalize()

    def sample(height):
        route = []
        for i in range(SEGMENTS + 1):
            t = i / SEGMENTS
            # Vertical end tangents flow out of the two collars without kinks.
            ease = t * t * (3 - 2 * t)
            arch = 4 * t * (1 - t)
            p = a + ease * span + lateral * (bend * arch * arch)
            p.z += height * arch
            route.append(p)
        return route

    def distance(route):
        return sum((v - u).length for u, v in zip(route, route[1:]))

    lo, hi = 1.0, length
    if length <= distance(sample(lo)):
        raise ValueError("Cable too short for the requested connector positions and bend")
    for _ in range(23):
        mid = (lo + hi) / 2
        if distance(sample(mid)) < length:
            lo = mid
        else:
            hi = mid
    return sample((lo + hi) / 2)


def _jacket(route, color):
    """Sweep a circular section along the route with a parallel-transport frame."""
    mesh = _Surface()
    normal = Vector((1, 0, 0))
    prev = None
    for i, center in enumerate(route):
        tangent = (route[min(i + 1, len(route) - 1)] - route[max(i - 1, 0)]).normalized()
        normal = (normal - tangent.dot(normal) * tangent).normalized()
        binormal = tangent.cross(normal)
        circle = []
        for j in range(RING_SIDES):
            angle = j * math.tau / RING_SIDES
            circle.append(center + RADIUS * (normal * math.cos(angle) + binormal * math.sin(angle)))
        if prev:
            mesh.join(prev, circle, color)
        else:
            mesh.face(circle[::-1], color)
        prev = circle
    mesh.face(prev, color)
    obj = mesh.finish("Insulation")
    obj["group"] = "Insulation"
    for face in obj.data.polygons:
        face.use_smooth = len(face.vertices) == 4


def jumper(ends, *, color=None, start=(-34, 3, 0), end=(34, -3, 0), bend=7, length_mm=150):
    """Parametric jumper. Pass a palette key or custom hex color and two tip positions."""
    sku, default = LEADS[ends]
    tint = PALETTE.get(color or default, color)
    shell = mat("Graphite nylon", "#23283B", roughness=0.35)
    edge = mat("Socket detail", "#394056", roughness=0.45)
    metal = mat("Tinned pin", "#DFE4EB", metallic=0.84, roughness=0.24)
    gold = mat("Crimp", "#E5B16B", metallic=0.70, roughness=0.32)
    cavity = mat("Socket depth", "#0B1022")
    jacket = mat("Jacket", tint, roughness=0.31)
    name = " / ".join(GENDER[g].title() for g in ends)
    part("jumper-" + ends, name + " jumper", "prototyping", BASE_URL + sku,
         notes="One ribbon lead, nominal end-to-end length in the default pose. "
               "Connector housings and crimp detail are approximate. Both ends face down.",
         pitch_mm=PITCH, connectivity="A and B share one conductor.",
         cable=dict(length_mm=length_mm, jacket_radius_mm=RADIUS, material="Jacket",
                    color=tint, palette=PALETTE, bend_mm=bend, ends=["A", "B"],
                    node="Insulation", segments=SEGMENTS, ring_sides=RING_SIDES,
                    shell_mm=SHELL_HEIGHT, male_pin_mm=PIN_HEIGHT))
    materials = (shell, edge, metal, gold, cavity)
    a = _connector("A", start, ends[0], *materials)
    b = _connector("B", end, ends[1], *materials)
    free_length = length_mm - 2 * SHELL_HEIGHT - ends.count("m") * PIN_HEIGHT
    _jacket(_route(a, b, free_length, bend), jacket)


MODELS = {
    "breadboard-400": _breadboard,
    **{"jumper-" + pair: partial(jumper, pair) for pair in LEADS},
}
