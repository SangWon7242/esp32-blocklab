"""blender --background --factory-startup --python-exit-code 1 --python scripts/blender_settings.py"""
import bpy, sys, math
from pathlib import Path
sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from lesson_parts import (begin, part, oval, finish, shelf, root, ink, teal, gold,
                          wood, oak, cream, blue, red, glass, metal)
if not bpy.app.background:
    raise RuntimeError("Run as a separate background process")
bpy.ops.wm.read_factory_settings(use_empty=True)
sides = (-1, 1)
# The centre is reserved for the interactive apparatus and its overhead meter.
def wall(name, body, trim):
    begin(name)
    part(body, 0, 142, -230, 1040, 292, 12)
    part(trim, 0, 25, -220, 1040, 55, 8)
    for y in [55, 258]:
        part(oak, 0, y, -214, 1040, 5, 9)
    for x in [-420, -295, -130, 130, 295, 420]:
        part(trim, x, 157, -220, 8, 201, 9)
    for k in sides:
        x = k*209
        part(ink,x,246,-208,112,7,20)
        part('fff5cf',x,242,-203,101,3,12)
        for j in range(9):
            part(trim,k*(310+j*13),147,-214,5,172,8)

def window(x):
    part(cream,x,151,-212,128,132,7)
    part(glass,x,152,-207,117,120,4)
    for i in [-1,1]:part(cream,x+i*20,152,-204,4,120,4)
    part(cream,x,176,-204,117,5,4)
    part(oak,x,86,-204,140,6,24)

wall('Archive','456274','203542')
for k in sides:
    x=k*190
    # archival plinth, brass exhibit rails and a turned ceramic vessel
    part(ink,x,39,-75,72,78,66,2)
    part(gold,x,78,-75,75,4,68,1)
    part(cream,x,82,-75,73,5,65,1)
    part(cream,x,63,-41,34,14,2)
    for y in [60,65]:part(wood,x,y,-39,23,2,1)
    col='76b6aa' if k==1 else 'c77246'
    for y,w,h in [(89,29,9),(108,48,42),(125,29,14),(135,18,21),(145,29,6)]:
        oval(col,x,y,-75,w,h,w)
    for y,w in [(103,48),(112,48),(144,29)]:oval(gold,x,y,-75,w,3,w)
    for side in sides:part(gold,x+side*32,122,-103,2,79,2)
    part(ink,x,162,-75,70,4,64)
    for j in range(6):
        part(wood,x,16+32*j,-190,113,29,43)
        part(oak,x,16+32*j,-167,47,4,5)
finish()

wall('Council','efdfbf','84513c')
for k in sides:
    for row in range(3):
        z=-144+row*93
        for i in range(2):
            x=k*(221+55*i)
            part('286365',x,44,z-16,43,62,13,4)
            part('286365',x,26,z,43,11,40,3)
            part(wood,x,13,z,33,26,28)
            part(wood,x,25,z+29,55,50,12)
            part(oak,x,51,z+26,55,5,25)
            part(ink,x,61,z+24,2,18,2)
            part(ink,x,71,z+24,5,6,6,2)
    for i in range(7):
        part('347078',k*(156+i*18),150,-209,12,151,14,2)
    part(gold,k*210,146,-197,32,32,4,angle=math.pi/4)
finish()

wall('Parcel','d8e4e2','396971')
for k in sides:
    x=k*217
    part(ink,x,94,-148,145,188,64,2)
    for j in range(5):
        for i in range(3):
            xx=x+(i-1)*47
            y=20+j*37
            part([cream,teal,'8bb4b6',cream,gold][(i+2*j)%5],xx,y,-114,45,35,5,1)
            part(ink,xx+15,y,-110,5,11,3)
            part('ffffff',xx-11,y+9,-111,13,5,1)
    part(oak,x,191,-148,149,7,68)
finish()

wall('Playroom','fee5bb','78aca7')
for k in sides:
    window(k*213)
    for j in range(3):
        for i in range(3-j):
            x=k*(169+i*43+j*21)
            part([red,gold,teal,blue][(j+i)%4],x,21+41*j,-108,42,41,48,5)
            oval(cream,x,21+41*j,-84,20,20,3)
    for j in range(4):
        part([red,gold,teal,blue][j],k*212,6+j*11,0,77-j*13,11,60-j*8,4)
finish()

wall('Stacks','e8dec7','486456')
for k in sides:
    window(211*k)
    for j in range(2):
        shelf(k*(153+66*j),0,-163)
finish()

for name,accent in [('Security','396888'),('Science','168783')]:
    wall(name,'c4d5dc',accent)
    for k in sides:
        x=201*k
        part(ink,x,89,-152,129,178,25)
        for i in [-1,1]:
            xx=x+30*i
            part(accent,xx,86,-138,58,164,5)
            part(glass,xx,120,-134,49,69,4)
            part(metal,xx,72,-130,46,4,6,1)
            part(ink,xx,14,-134,56,15,4)
        part(ink,x,193,-153,142,13,63)
        part('fff0cf',x,189,-121,125,4,4)
        for j in range(3):
            part(accent,k*(162+42*j),28,-35,12,56,12,2)
            part(cream,k*(162+42*j),48,-35,13,6,13)
    finish()

begin('Skyline')
for i in range(15):
    x=(i-7)*92
    h=114+((i*67)%148)
    part(['7695a6','9cb2bb','668799'][i%3],x,h/2-46,-520,88,h+92,81)
    part('dce3de',x,h,-520,90,6,85)
    part('587384',x+9,h+10,-517,48,14,39)
    for j in range(4):
        for a in [-1,0,1]:
            part(['cde4ee','395978','f5cd92'][(i+a+j)%3],x+a*25,h-20-j*26,-478,17,13,3)
finish()
bpy.ops.export_scene.gltf(filepath=str(root/'public/blocklab/models/venues.glb'),export_format='GLB',export_yup=True,export_cameras=False,export_animations=False)
