"""Run with Blender --background --factory-startup --python scripts/blender_lessons.py.
Coordinates in lesson units, Y up, front +Z. Each assembly has its own pivot.
"""
import bpy, bmesh, random, math
from pathlib import Path
from mathutils import Matrix
bpy.ops.wm.read_factory_settings(use_empty=True)
root=Path(__file__).resolve().parents[1]
rng=random.Random(56)
ink='233548'; teal='197574'; gold='f5ae40'; wood='b16c42'; oak='e1ac6d'; cream='fff0cc'; blue='3978ba'; red='df5841'; leaf='559551'; glass='84c7da'; metal='94a6af'
def begin(name):
    global bm, colors, label
    label=name
    bm=bmesh.new()
    colors=[]
def part(c,x,y,z,w,h,d,r=0,ball=False,angle=0):
    old=set(bm.verts)
    if c not in colors: colors.append(c)
    if ball:
        vs=bmesh.ops.create_uvsphere(bm,u_segments=14,v_segments=9,radius=.5)['verts']
    else:
        vs=bmesh.ops.create_cube(bm,size=1)['verts']
    bmesh.ops.scale(bm,vec=(w,d,h),verts=vs)
    edges=list({e for v in vs for e in v.link_edges})
    if r:
        bmesh.ops.bevel(bm,geom=edges,offset=min(r,min(w,h,d)*.42),segments=2,affect='EDGES')
    # New geometry is separate from previously completed pieces.
    vs=[v for v in bm.verts if v not in old]
    transform=Matrix.Translation((x,-z,y)) @ Matrix.Rotation(angle,4,'Y')
    for v in vs:
        v.co=transform @ v.co
        for f in v.link_faces:
            f.material_index=colors.index(c)
            f.smooth=ball
def oval(c,x,y,z,w,h,d,angle=0):
    part(c,x,y,z,w,h,d,ball=True,angle=angle)
def finish():
    mesh=bpy.data.meshes.new(label)
    bm.to_mesh(mesh);bm.free()
    ob=bpy.data.objects.new(label,mesh)
    bpy.context.collection.objects.link(ob)
    for c in colors:
        mat=bpy.data.materials.get(c) or bpy.data.materials.new(c)
        mat.use_nodes=True
        shader=next(n for n in mat.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
        shader.inputs['Base Color'].default_value=[(int(c[i:i+2],16)/255)**2.2 for i in (0,2,4)]+[1]
        shader.inputs['Roughness'].default_value=.54
        if c==metal: shader.inputs['Metallic'].default_value=.55
        mesh.materials.append(mat)
def shelf(x,y,z):
    part(wood,x,y+41,z,63,82,19,1)
    for j in range(4):
        part(oak,x,y+j*19+3,z+1,64,3,21)
        for i in range(9):
            h=rng.randrange(11,17)
            part(rng.choice([red,teal,blue,cream,gold]),x-24+i*6,y+j*19+4+h/2,z+5,5,h,13)
def plant(x,z):
    part(wood,x,10,z,36,20,34,3)
    for i in range(9):
        oval(rng.choice([leaf,'367859','83ae56']),x+rng.uniform(-12,12),29,z+rng.uniform(-9,9),14,rng.uniform(25,44),12,rng.uniform(-.8,.8))
begin('Library')
for x in (-204,-68,68,204):
    part('c68663',x,69,-190,136,138,14)
    part(ink,x,73,-181,112,93,5)
    for i in (-1,1):
        part(glass,x+i*27,73,-178,51,85,2)
        part(cream,x+i*27,98,-176,52,3,2)
    part(teal,x,126,-159,136,7,56,1)
    for j in range(6): part(cream,x-61+j*23,126,-159,8,7.4,56)
    part(ink,x,10,-180,136,20,8)
for x in (-193,193):
    plant(x,-62)
    part(oak,x,24,-110,76,5,29,1)
    part(oak,x,40,-123,76,23,4,1)
    for k in [-26,26]:part(ink,x+k,12,-110,5,24,24)
finish()
begin('Chick')
oval('ffcb42',0,18,0,31,29,33)
oval('ffdc56',0,35,6,29,27,28)
for k in (-1,1):
    oval('ef9a23',k*14,19,0,9,17,22,k*.18)
    oval(ink,k*6,37,18,4,5,4)
    oval('ffffff',k*6-0.6,38,19.7,1.35,1.35,1)
    oval('ff9864',k*9,33,16,5,2,3)
    oval('ec7a27',k*6,4,1,3,8,3)
    for j in (-1,0,1):oval('ed8326',k*6+j*2,1.6,4,3,3,9)
    oval('ffc536',k*2,48,4,5,9,5,k*.55)
oval('f68623',0,32,20,10,5,9)
oval('c24c20',0,30,20,7,2,6)
finish()
begin('Nursery')
for x in (-99,99):
    for z in range(-70,75,15): part(oak,x,21,z,6,34,10,2)
for x in range(-92,96,14): part(oak,x,21,-80,10,34,6,2)
for i in range(75):part('e9bc69',rng.uniform(-93,93),4.3,rng.uniform(-73,73),rng.uniform(3,9),.5,1)
part(ink,85,59,-60,4,110,4,1)
part(ink,57,113,-60,60,4,4,1)
part(ink,29,100,-60,3,24,3)
oval(red,29,86,-60,39,21,39)
oval('ffe19a',29,79,-60,32,11,32)
part(teal,72,8,16,30,8,24,3)
part('74cfe1',72,12,16,25,2,19,1)
for x in (-162,181):plant(x,-99)
finish()
begin('Harbor')
part('566674',0,-2,111,436,3,100)
for x in range(-195,200,40):part(cream,x,.1,144,22,.5,2)
for k in (-1,1):
    part(cream,176*k,36,-42,57,72,76,2)
    part(teal,176*k,76,-42,63,9,83,2)
    part(glass,176*k,46,-3,49,29,3)
    part(ink,176*k,46,-1,3,30,2)
    for j in (0,1,2):
        part(gold,k*144,13,26+j*31,6,26,6,1)
        part(ink,k*144,18,26+j*31,6.3,5,6.3)
for x in range(-240,241,40):
    part(metal,x,21,-117,3,42,3)
for y in [16,41]:part(ink,0,y,-117,482,3,3)
part(teal,0,12,-270,352,28,72,9)
part(cream,0,37,-270,310,32,67,6)
part(cream,44,61,-270,175,24,60,4)
part(red,-60,72,-269,23,42,28,2)
part(ink,-60,93,-269,24,8,29)
for i in range(17):part(ink,-138+i*17,40,-236,11,10,2,1)
for i in range(9):part(blue,-25+i*17,62,-239,13,11,2)
finish()
for name in ['Classroom','Gym','Reading']:
    begin(name)
    for k in [-1,1]:
        x=k*184
        part('e4d9ba',x,75,-132,117,150,8)
        if name=='Reading':shelf(x,0,-116);shelf(x,0,16)
        elif name=='Classroom':
            part(teal,x,92,-125,102,70,6,2)
            for z in (-49,36):
                part(oak,x,48,z,75,5,42,2)
                for side in [-1,1]:part(ink,x+side*31,24,z,4,48,36)
                part(blue,x,29,z+32,38,5,33,2)
                part(blue,x,42,z+48,38,32,4,2)
                for side in [-1,1]:part(ink,x+side*15,14,z+32,4,28,27)
        else:
            part(glass,x,97,-126,102,85,6)
            part(cream,x,97,-122,5,86,3)
            part(cream,x,90,-116,67,44,5,2)
            part(red,x,82,-112,31,21,3)
            part(cream,x,82,-110,25,15,2)
            part(ink,x,84,-123,6,11,15)
            for i in range(16):
                a=i*math.pi/8
                part(red,x+14*math.cos(a),72,-95+14*math.sin(a),6,3,6,1)
                if i%2==0:part(cream,x+14*math.cos(a),63,-95+14*math.sin(a),1,18,1)
            part(blue,x,3,19,85,6,100,2)
            part(oak,x,24,-48,82,6,32,2)
            for j in [-1,1]:part(ink,x+j*32,11,-48,6,22,30)
            for j in [-1,0,1]:
                oval('df722b',x+j*24,37,-48,20,20,20)
                part(ink,x+j*24,37,-48,20.1,1,1)
    finish()
for i,name in enumerate(['Memory','Orbit','Sprint','Reflex','Pulse']):
    begin(name)
    c=[gold,blue,leaf,red,teal][i]
    for k in [-1,1]:
        x=k*160
        part(ink,x,111,-80,34,222,41,5)
        part(c,x,108,-58,26,199,4,2)
        for n in range(4):
            y=37+n*48
            if i==1:oval(cream,x,y,-53,19,19,9)
            elif i==2:
                for j in [-1,1]:part(cream,x+j*5,y,-53,6,17,4,1,angle=j*.63)
            elif i==4:
                for j in range(4):part(ink,x,y+j*8,-54,19,4,4)
            else:part(ink,x,y,-54,20,23,5,3)
        part(c,x,9,-80,53,18,64,4)
    part(c,0,259,-106,303,9,25,3)
    part(ink,0,117,-105,297,11,24,3)
    finish()
begin('Hood')
oval('203246',0,83,-7,31,15,15)
part(metal,0,70,9,1,28,1)
part(ink,0,67,-9,19,20,6,2)
part(gold,0,69,-12,15,2,1)
for k in (-1,1):
    oval('d79b72',k*11,102,0,4,7,4)
    oval('372920',k*8,108,6,8,8,6)
    part(cream,k*6,78,8,1,11,1)
finish()
skin='d69869'
begin('WalkerCoat')
part('277773',0,68,0,30,42,21,7)
oval(ink,0,86,-2,31,15,24)
oval(skin,0,102,0,25,29,25)
oval('47322a',0,110,-2,27,17,27)
part(ink,0,103,11,25,6,4,2)
oval(skin,0,99,13,5,5,5)
part(gold,0,77,10,3,16,2)
part(wood,0,69,-13,24,30,12,4)
for k in (-1,1):
    oval(skin,12*k,102,0,5,7,4)
    oval(teal,k*16,72,0,11,29,12)
oval(teal,16,63,11,10,10,26)
oval(skin,16,63,24,10,10,11)
oval(teal,-16,55,1,9,23,10)
oval(skin,-16,42,2,9,11,10)
finish()
begin('Leg')
part(ink,0,-22,0,12,49,14,4)
part('583e34',0,-46,3,13,10,22,3)
part(cream,0,-51,3,13,3,23,1)
finish()
begin('Grip')
part(ink,0,0,0,8,9,23,3)
for j in range(-8,10,4):part(metal,0,0,j,8.3,9.4,1.2)
finish()
bpy.ops.export_scene.gltf(filepath=str(root/'public/blocklab/models/lesson_sets.glb'),export_format='GLB',export_yup=True,export_cameras=False,export_animations=False)
