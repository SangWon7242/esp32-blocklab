"""Common Y-up modelling primitives for the two headless Blender exports."""
import bpy, bmesh, random, math
from pathlib import Path
from mathutils import Matrix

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
