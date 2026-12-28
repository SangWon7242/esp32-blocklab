"""Kenney 의 공개(CC0) 모형에서 체험 월드가 쓰는 것만 골라 world_props.glb 하나로 묶는다.

실행: Blender --background --factory-startup --python scripts/blender_props.py -- <원본 폴더>
원본 폴더: Kenney Train Kit 1.1 · Nature Kit 2.1 의 GLB (아래 ITEMS 의 이름) 와 Textures/colormap.png
출처와 라이선스는 public/blocklab/models/CREDITS.md.

- 크기는 월드 단위(cm)로 맞추고 바닥을 y = 0 에 둔다
- 색 그림(텍스처)은 면마다 색을 읽어 단색 재질로 바꾼다 (월드의 다른 물건과 같은 결)
- 색은 COLORS 로 월드의 색에 맞춘다
"""
import sys
from pathlib import Path

import bpy
from mathutils import Matrix

src = Path(sys.argv[sys.argv.index("--") + 1])
out = Path(__file__).resolve().parents[1] / "public/blocklab/models/world_props.glb"

# 이름: (원본, 배율)
ITEMS = {
    "Track": ("track-detailed", 84),
    "Tent": ("tent_detailedOpen", 250),
    "FireLogs": ("campfire_logs", 170),
    "FireStones": ("campfire_stones", 170),
    "Log": ("log", 130),
    "LogStack": ("log_stack", 120),
    "Stump": ("stump_round", 150),
}
# 원본의 재질 이름 → 월드의 색
NAMED = {
    "colorRed": "f2a03d", "colorRedDark": "db6545", "wood": "b57447", "woodDark": "7c4a2c",
    "woodBark": "94603c", "woodInner": "e8c79c", "stone": "9aa5ad",
}


def tone(hex_):
    """선로 색 그림의 잔 색(그러데이션)을 침목 · 쇠 두 가지로 모은다"""
    r, _, b = (int(hex_[i:i + 2], 16) for i in (0, 2, 4))
    return "94603c" if r > b else "8d99a3"


def linear(hex_):
    return [((c / 12.92) if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4) for c in (int(hex_[i:i + 2], 16) / 255 for i in (0, 2, 4))] + [1]


def material(hex_):
    m = bpy.data.materials.get(hex_)
    if m:
        return m
    m = bpy.data.materials.new(hex_)
    m.use_nodes = True
    s = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    s.inputs["Base Color"].default_value = linear(hex_)
    s.inputs["Roughness"].default_value = 0.6
    return m


bpy.ops.wm.read_factory_settings(use_empty=True)
for name, (file, scale) in ITEMS.items():
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=str(src / f"{file}.glb"))
    new = [o for o in bpy.data.objects if o not in before]
    bpy.context.view_layer.update()
    meshes = [o for o in new if o.type == "MESH"]
    empties = [o.name for o in new if o.type != "MESH"]
    for o in meshes:
        me = o.data = o.data.copy()
        me.transform(o.matrix_world)
        old = list(me.materials)
        uv = me.uv_layers.active
        tex = next((n.image for m in old if m and m.use_nodes for n in m.node_tree.nodes if n.type == "TEX_IMAGE" and n.image), None)
        px = tex.pixels[:] if tex else None
        faces = []
        for f in me.polygons:
            if tex:
                u = sum(uv.data[i].uv[0] for i in f.loop_indices) / len(f.loop_indices)
                v = sum(uv.data[i].uv[1] for i in f.loop_indices) / len(f.loop_indices)
                w, h = tex.size
                k = (min(h - 1, int((v % 1) * h)) * w + min(w - 1, int((u % 1) * w))) * 4
                hex_ = "".join(f"{round(c * 255):02x}" for c in px[k:k + 3])
                hex_ = tone(hex_)
            else:
                hex_ = NAMED[old[f.material_index].name.split(".")[0]]
            faces.append(hex_)
        me.materials.clear()
        order = sorted(set(faces))
        for c in order:
            me.materials.append(material(c))
        for f, c in zip(me.polygons, faces):
            f.material_index = order.index(c)
        while me.uv_layers:
            me.uv_layers.remove(me.uv_layers[0])
        o.parent = None
        o.matrix_world = Matrix.Identity(4)
    bpy.ops.object.select_all(action="DESELECT")
    for o in meshes:
        o.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]
    if len(meshes) > 1:
        bpy.ops.object.join()
    ob = bpy.context.view_layer.objects.active
    ob.name = ob.data.name = name
    low = min(v.co.z for v in ob.data.vertices)
    ob.data.transform(Matrix.Scale(scale, 4) @ Matrix.Translation((0, 0, -low)))
    for e in empties:
        bpy.data.objects.remove(bpy.data.objects[e])
bpy.context.view_layer.update()
for o in bpy.data.objects:
    print("ITEM", o.name, [round(x) for x in o.dimensions], len(o.data.polygons), len(o.data.materials))
bpy.ops.export_scene.gltf(filepath=str(out), export_format="GLB", export_yup=True, export_apply=True, export_texcoords=False, export_animations=False, export_cameras=False, export_lights=False)
