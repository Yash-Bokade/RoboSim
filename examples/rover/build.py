"""Rover mechanical QA fixture. Run in Blender 4.3 from the project root."""
import json
import sys
from pathlib import Path
from math import pi

import bpy
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
sys.path.insert(0, str(ROOT / 'tools'))
from build import bake
from kit import reset, mat, box, cyl, ring, sphere, label, drill, _mesh

reset()
ASSETS = ROOT / 'assets'
OUT = HERE / 'assembly.glb'
META = {key: json.loads((ASSETS/key/'part.json').read_text())
        for key in ('tt-motor', 'tt-wheel', 'uno-r3', 'hc-sr04')}
MOTOR = META['tt-motor']
AXLE = MOTOR['joint']
WHEEL = META['tt-wheel']
assert AXLE['profile'] == WHEEL['mountProfile']['mate']
GROUND_HEIGHT = WHEEL['diameterMm']/2
UNO = Matrix.Translation((0,12,58)) @ Matrix.Rotation(-pi/2,4,'Z')
SONAR = Matrix.Translation((0,-55,68)) @ Matrix.Rotation(pi/2,4,'X')


def mounts(key, matrix):
    return [matrix @ Vector(m['position']) for m in META[key]['mounts']]


def drive(side):
    # Gearbox noses point forward (-Y). Each shaft points outboard.
    return Matrix(((0,0,side,side*27), (-1,0,0,0),
                   (0,-side,0,GROUND_HEIGHT), (0,0,0,1)))


def wheel(side):
    x,y,_ = AXLE['pivot']
    return drive(side) @ Matrix.Translation((x,y,max(AXLE['seatsZ'])))


navy = mat('Basalt', '#1c273f', .15, .36)
slate = mat('Anodized cobalt', '#384665', .35, .35)
ivory = mat('Porcelain ABS', '#e9edf2', .0, .32)
amber = mat('Apricot ABS', '#ff8934', .05, .31)
mint = mat('Sea glass', '#45e5db', .10, .27)
steel = mat('Stainless', '#a8b6cd', .84, .22)
brass = mat('Standoffs', '#fcb354', .74, .28)
tire = mat('Rubber', '#10182a', .0, .67)


def deck(name, z, thick, w, front, rear, bevel, color, holes):
    # Original sloping shoulders, stepped waist and clipped tail.
    outline = [(w-14,-front), (w,-front+15), (w,36), (w-13,rear), (14-w,rear),
               (-w,36), (-w,-front+15), (14-w,-front)]
    verts = [(x,y,h) for h in (z,z+thick) for x,y in outline]
    faces = [tuple(reversed(range(8))),tuple(range(8,16))]
    faces.extend((i,(i+1)%8,(i+1)%8+8,i+8) for i in range(8))
    obj = _mesh(name,verts,faces,(0,0,0),color,(0,0,0))
    drill(obj,holes,bevel)


def bolt(x,y,z, radius=2):
    cyl("Fastener cap", (x,y,z+.48), radius,.96,steel,.23,n=20)
    cyl("Hex socket", (x,y,z+.972), radius*.51,.03,tire,n=6)


def chassis():
    anchors = mounts('uno-r3',UNO)
    vias = [(x,y,1.58) for x,y,_ in anchors]
    for side in (-1,1):
        vias += [(side*36,y,1.68) for y in range(-36,34,8)]
    deck('Chassis',46,2.7,44,62,64,.42,navy,vias)
    deck('Copper edge',48.7,.85,43.9,61.95,63.95,.15,amber,vias)
    deck('Shell',49.55,1.45,43.5,61.7,63.7,.33,ivory,vias)
    for side in (-1,1):
        for y in range(-36,34,8):
            ring('Accessory socket',(36*side,y,51.05),2.45,1.68,.10,slate)
        # Inboard clamp pairs restrain each TT gearbox via the two through-bores.
        box('Motor cradle', (side*24.5,1.5,32.6), (4,10,26.8),slate,.70)
        for _,y,z in mounts('tt-motor',drive(side))[:2]:
            cyl('Stud',(side*34.4,y,z),1.22,25,steel,.10,(0,90,0))
            cyl('Clamp nut',(side*21.2,y,z),2.45,2.2,brass,.2,(0,90,0),n=6)
            # Motor outer edge x45.6. Keep the head inside the wheel seat at 47.1.
            cyl('Clamp head',(side*46.43,y,z),2.04,1.16,steel,.18,(0,90,0))
        box('Rear scuff pad',(27*side,50,51.6),(6,12,1.2),slate,.55,(0,0,side*25))
        for y in (-40,34):
            bolt(side*36,y,51,1.65)
        box('Cowl',(side*30.8,0,51.47),(2,70,.94),navy,.38)
        box('Cowl inlay',(side*30.8,-21,51.98),(1.2,24,.12),mint,.05)
        # Bright inserts on the bumper are paint, with no electrical behavior.
        box('Guard',(side*21,-62.0,47.4),(16,5.8,8.7),tire,1.63)
        box('Reflector',(side*21,-64.82,47.5),(10,.35,3.7),amber,.16)
        for k in range(3):
            box('Chevron',(side*21+(k-1)*2.7,-65.05,47.5),(.8,.22,2.95),ivory,
                .08,(0,side*20,0))
        for q in range(3):
            box('Accent',(side*(26+q*2.3),-41,51.10),(1.1,5,.2),amber,.08,(0,0,side*24))
    box('Bumper',(0,-62.5,47.6),(42,4.4,7.1),slate,1.12)
    label('R O B O S I M', (0,-64.73,47.55),3.23,ivory,(90,0,0))
    box('Identification plate',(0,-33.3,51.45),(41,13.6,.9),navy,.42)
    label('S C O U T   /   0 1', (0,-32.6,51.925),4.1,ivory)
    box('Strip',(0,-37,51.938),(29,.55,.06),mint)
    for x,y,_ in anchors:
        ring('Hex standoff',(x,y,54.48),2.27,1.42,6.96,brass,n=6)
        cyl('Post',(x,y,54),1.19,12,steel,.08)
        bolt(x,y,59.66,1.89)
    for side in (-1,1):
        box('Sensor tower',(side*20.5,-50.25,64.3),(4.3,5.1,26.6),slate,.78)
        box('Tower shoe',(side*20.5,-50,52.9),(7.5,11,3.8),navy,.69)
        box('Alignment mark',(side*22.66,-51,66),(.10,2,14),amber)
    for x,y,z in mounts('hc-sr04',SONAR):
        ring('Sensor spacer',(x,y+1.15,z),1.27,.70,2.16,slate,(90,0,0))
        cyl('Sensor stud',(x,y+.59,z),.64,5,brass,.06,(90,0,0))
        cyl('Sensor head',(x,y-2,z),1.26,.72,brass,.18,(90,0,0))
        cyl('Torx recess',(x,y-2.37,z),.59,.04,tire,rot=(90,0,0),n=6)


def caster():
    # The ground datum is the south pole of the freely rolling ball.
    cyl('Foot',(0,46,43),15,6,navy,.75,n=48)
    cyl('Spacer',(0,46,32.2),10.7,16,slate,.7,n=48)
    ring('Cup',(0,46,20.1),13,10.6,11.8,navy,n=48)
    ring('Retaining collar',(0,46,14.6),12.8,10.57,1.87,amber,n=48)
    sphere('Ball',(0,46,10),(10,10,10),steel,n=48)['group']='caster-ball'
    cyl('Bearing plug',(0,46,22.4),10,4,slate,.4)


def install(slug, origin, prefix='', pivot=None):
    # Imported GLBs are in metres. Retain component normals and separate mesh nodes.
    bpy.ops.object.select_all(action='DESELECT')
    bpy.ops.import_scene.gltf(filepath=str(ASSETS/slug/'model.glb'))
    for obj in bpy.context.selected_objects:
        assert obj.type=='MESH' and obj.parent is None
        source = obj.name.split('.')[0]
        obj.name = prefix + source
        xform = origin.copy()
        xform.translation *= .001
        if pivot and source == AXLE['node']:
            # Shift the shaft origin onto the wheel seat for rotation about local Z.
            obj.data.transform(Matrix.Translation(-pivot * .001))
            xform.translation = (origin @ pivot) * .001
        obj.matrix_world = xform @ obj.matrix_world
        obj['catalogId'] = slug


def verify():
    """Cross-check the *exported* meshes, including placement transforms."""
    reset()
    bpy.ops.import_scene.gltf(filepath=str(OUT))
    models = {obj.name:obj for obj in bpy.context.scene.objects if obj.type=='MESH'}
    vertices = {key:[(obj.matrix_world @ v.co)*1000 for v in obj.data.vertices]
                for key,obj in models.items()}
    trees = {key:BVHTree.FromPolygons(vertices[key],[p.vertices[:] for p in obj.data.polygons])
             for key,obj in models.items()}
    for side, prefix in ((-1,'left-'),(1,'right-')):
        rim = prefix+'tt-wheel'
        shaft = prefix+AXLE['node']
        assert (models[rim].location-models[shaft].location).length<1e-6
        assert abs(min(v.z for v in vertices[rim]))<.03
        for other in trees.keys()-{rim}:
            assert not trees[rim].overlap(trees[other]), (rim,other)
        assert not trees[prefix+'tt-motor'].overlap(trees['chassis']), prefix+'case'
    assert abs(min(v.z for v in vertices['caster-ball'])) < .01
    for slug in ('uno-r3','hc-sr04'):
        hits = trees[slug].overlap(trees['chassis'])
        assert not hits, (slug, len(hits))
    print("Rover clearance and ground tests passed", sorted(models))


chassis()
caster()
bake("chassis")
install('uno-r3',UNO)
install('hc-sr04',SONAR)
for side,prefix in ((-1,'left-'),(1,'right-')):
    x,y,_ = AXLE['pivot']
    install('tt-motor',drive(side),prefix,Vector((x,y,max(AXLE['seatsZ']))))
    install('tt-wheel',wheel(side),prefix)

bpy.ops.export_scene.gltf(filepath=str(OUT),export_format='GLB',export_extras=True,
    export_animations=False,export_texcoords=False,
    export_copyright="RoboSim. Arduino UNO-TH Rev3e layout adapted from Arduino. CC BY-SA 4.0")
verify()
