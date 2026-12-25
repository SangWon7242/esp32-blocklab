"""
블록랩 3D 부품 모델을 Blender(머리 없이, -b)로 만드는 작은 도우미.

쓰는 법 (부품마다 스크립트 하나):
    /Applications/Blender.app/Contents/MacOS/Blender -b -P scripts/models/relay_module.py -- [--thumb 그림.png]

약속 (public/blocklab/models/ 의 다른 모듈 모델 · src/app/track/wiring3d/moduleGlb.tsx 와 같다):
  - 단위 mm, Z 가 위. 기판 가운데가 원점, 기판 밑면이 z = 0.
  - GLB 뿌리 노드 하나(모듈 이름, X −90° · 0.001 배) 아래에 이름 붙은 메시를 나란히 둔다.
    화면(moduleGlb.tsx)은 뿌리의 변환을 무시하고 자식 메시를 이름으로 골라 mm 좌표 그대로 쓴다.
  - 글자 · 배선 무늬는 스크립트가 직접 그린 작은 텍스처 한 장(Art)에 모은다. 밖에서 받아 오는 그림은 없다.
"""
import math
import os
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
OUT_DIR = os.path.join(ROOT, "public", "blocklab", "models")


def tex_path(name):
    """텍스처를 찍어 둘 임시 자리 (GLB 안에 넣으므로 저장소에는 남기지 않는다)"""
    import tempfile
    d = os.path.join(tempfile.gettempdir(), "blocklab_models")
    os.makedirs(d, exist_ok=True)
    return os.path.join(d, name + ".png")


def args():
    """`--` 뒤의 인자: --thumb <png> (미리보기 그림), --out <glb>"""
    a = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    out = {}
    for k in range(0, len(a) - 1, 2):
        out[a[k].lstrip("-")] = a[k + 1]
    return out


# ───────────── 색 · 재질 ─────────────

def lin(c):
    c = c / 255.0
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def rgba(hexstr, alpha=1.0):
    """#rrggbb (sRGB) → 선형 RGBA"""
    h = hexstr.lstrip("#")
    return (lin(int(h[0:2], 16)), lin(int(h[2:4], 16)), lin(int(h[4:6], 16)), alpha)


_mats = {}


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    _mats.clear()
    _font.clear()
    s = bpy.context.scene
    s.unit_settings.system = "NONE"
    return s


def mat(name, color, rough=0.5, metal=0.0, emit=None, emit_strength=1.0, alpha=1.0, image=None):
    """PBR 재질(같은 이름은 나눠 쓴다). image: 바탕색 텍스처(bpy 이미지)"""
    if name in _mats:
        return _mats[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = rgba(color)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    if emit:
        b.inputs["Emission Color"].default_value = rgba(emit)
        b.inputs["Emission Strength"].default_value = emit_strength
    if alpha < 1.0:
        b.inputs["Alpha"].default_value = alpha
        try:
            m.surface_render_method = "BLENDED"
        except Exception:
            m.blend_method = "BLEND"
    if image is not None:
        t = m.node_tree.nodes.new("ShaderNodeTexImage")
        t.image = image
        m.node_tree.links.new(t.outputs["Color"], b.inputs["Base Color"])
    m.diffuse_color = rgba(color, alpha)
    _mats[name] = m
    return m


# ───────────── 메시 만들기 ─────────────

def _finish(name, bm, material, smooth=None):
    """bmesh → 물체. smooth: 이 각도(도)보다 완만한 모서리는 매끈하게"""
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    if smooth:
        for p in me.polygons:
            p.use_smooth = True
        me.set_sharp_from_angle(angle=math.radians(smooth))
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    if material is not None:
        me.materials.append(material)
    return ob


def box(name, size, at, material, bevel=0.0, seg=1):
    """상자: size (x, y, z), at 은 가운데. bevel: 모서리 깎기(mm)"""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=Vector(size), verts=bm.verts)
    if bevel > 0:
        bmesh.ops.bevel(bm, geom=bm.edges[:], offset=bevel, segments=seg, profile=0.5, affect="EDGES")
    bmesh.ops.translate(bm, vec=Vector(at), verts=bm.verts)
    return _finish(name, bm, material, smooth=40 if bevel > 0 and seg > 1 else None)


def cyl(name, r, h, at, material, axis="z", seg=20, r2=None, smooth=True):
    """원통(또는 원뿔대): at 은 가운데, axis 방향으로 h. r2 를 주면 윗면 반지름"""
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=seg, radius1=r, radius2=r if r2 is None else r2, depth=h)
    if axis == "x":
        bmesh.ops.rotate(bm, cent=(0, 0, 0), matrix=Matrix.Rotation(math.pi / 2, 3, "Y"), verts=bm.verts)
    elif axis == "y":
        bmesh.ops.rotate(bm, cent=(0, 0, 0), matrix=Matrix.Rotation(-math.pi / 2, 3, "X"), verts=bm.verts)
    bmesh.ops.translate(bm, vec=Vector(at), verts=bm.verts)
    return _finish(name, bm, material, smooth=50 if smooth else None)


def dome(name, r, at, material, seg=16, rings=6, squash=1.0, flat=False):
    """반구(위쪽 절반): at 은 밑면 가운데. flat: 면마다 각지게(프레넬 렌즈)"""
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=rings * 2, radius=r)
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.z < -1e-5], context="VERTS")
    bmesh.ops.scale(bm, vec=(1, 1, squash), verts=bm.verts)
    bmesh.ops.translate(bm, vec=Vector(at), verts=bm.verts)
    return _finish(name, bm, material, smooth=None if flat else 60)


def rounded_rect(w, h, r, seg=4, cx=0.0, cy=0.0):
    """모서리 둥근 사각형 꼭짓점(반시계)"""
    pts = []
    for (sx, sy, a0) in ((1, 1, 0), (-1, 1, 90), (-1, -1, 180), (1, -1, 270)):
        ox, oy = cx + sx * (w / 2 - r), cy + sy * (h / 2 - r)
        for k in range(seg + 1):
            a = math.radians(a0 + 90 * k / seg)
            pts.append((ox + r * math.cos(a), oy + r * math.sin(a)))
    return pts


def circle(r, seg=12, cx=0.0, cy=0.0):
    return [(cx + r * math.cos(2 * math.pi * k / seg), cy + r * math.sin(2 * math.pi * k / seg)) for k in range(seg)]


def prism(name, outline, z0, z1, material, holes=()):
    """평면 꼴(outline, 구멍 holes)을 z0 ~ z1 로 세운 기둥 — 기판 · 받침처럼 구멍 난 판"""
    bm = bmesh.new()
    loops = [list(outline)] + [list(h) for h in holes]
    for z, flip in ((z1, False), (z0, True)):
        edges = []
        for lp in loops:
            vs = [bm.verts.new((x, y, z)) for x, y in lp]
            edges += [bm.edges.new((vs[k], vs[(k + 1) % len(vs)])) for k in range(len(vs))]
        bmesh.ops.triangle_fill(bm, use_beauty=True, use_dissolve=False, edges=edges)
    bm.verts.ensure_lookup_table()
    n = sum(len(lp) for lp in loops)
    base = 0
    for lp in loops:
        m = len(lp)
        for k in range(m):
            a, b = bm.verts[base + k], bm.verts[base + (k + 1) % m]
            c, d = bm.verts[n + base + (k + 1) % m], bm.verts[n + base + k]
            bm.faces.new((a, b, c, d))
        base += m
    # 평평한 면을 다시 모아 삼각형 수를 줄인다
    bmesh.ops.dissolve_limit(bm, angle_limit=math.radians(1), verts=bm.verts, edges=bm.edges)
    return _finish(name, bm, material, smooth=40)


def prism_x(name, profile, x0, x1, material):
    """옆에서 본 꼴 profile [(y, z)...] 을 x0 ~ x1 로 늘인 기둥 (나사 단자 · 헤더처럼 단면이 같은 것)"""
    ob = prism(name, profile, x0, x1, material)
    # (a, b, c) → (c, a, b)
    ob.data.transform(Matrix(((0, 0, 1, 0), (1, 0, 0, 0), (0, 1, 0, 0), (0, 0, 0, 1))))
    ob.data.update()
    return ob


def join(name, objs):
    """여러 물체를 한 메시로 (재질 칸은 그대로 — glTF 에서는 재질마다 프리미티브)"""
    objs = [o for o in objs if o is not None]
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    if len(objs) > 1:
        bpy.ops.object.join()
    ob = bpy.context.view_layer.objects.active
    ob.name = name
    ob.data.name = name
    return ob


def move(ob, by):
    ob.data.transform(Matrix.Translation(Vector(by)))
    return ob


def rotate_z(ob, deg, about=(0, 0, 0)):
    c = Vector(about)
    ob.data.transform(Matrix.Translation(c) @ Matrix.Rotation(math.radians(deg), 4, "Z") @ Matrix.Translation(-c))
    return ob


def plane_uv(ob, art, only_up=False, blank=None, offset=(0.0, 0.0)):
    """
    위에서 내려다본 자리(x, y)로 UV 를 준다 → Art 텍스처의 그 자리 그림이 입혀진다.
    only_up: 윗면만 그림을 입히고 옆 · 아랫면은 blank 자리의 한 점(바탕색)으로. offset: 그림이 Art 의 다른 구역에 있으면 그만큼 민다(mm)
    """
    me = ob.data
    uv = me.uv_layers.new(name="UVMap") if not me.uv_layers else me.uv_layers[0]
    bx, by = blank or art.blank
    for p in me.polygons:
        for li in p.loop_indices:
            v = me.vertices[me.loops[li].vertex_index].co
            x, y = v.x + offset[0], v.y + offset[1]
            if only_up and p.normal.z < 0.9:
                x, y = bx, by
            uv.data[li].uv = ((x - art.x0) / art.w, (y - art.y0) / art.h)
    return ob


# ───────────── 텍스처 그리기 (글자 · 배선 · 패드) ─────────────

_font = []


def font():
    """실크 글자 글꼴: Blender 에 함께 든 Inter (없으면 기본 글꼴)"""
    if not _font:
        f = None
        try:
            path = os.path.join(bpy.utils.system_resource("DATAFILES"), "fonts", "Inter.woff2")
            f = bpy.data.fonts.load(path)
        except Exception as e:  # noqa: BLE001
            print("BLK 글꼴을 못 읽어 기본 글꼴로:", e)
        _font.append(f)
    return _font[0]


class Art:
    """
    mm 좌표로 납작한 그림을 쌓아 위에서 찍은 텍스처 한 장. (x0, y0) ~ (x0 + w, y0 + h) 구역을 px_per_mm 로 찍는다.
    나중에 그린 것이 위에 온다. 색은 #rrggbb 그대로 나온다(빛 없이 제 색).
    """

    def __init__(self, x0, y0, w, h, px_per_mm, bg, blank=None):
        self.x0, self.y0, self.w, self.h, self.ppm, self.bg = x0, y0, w, h, px_per_mm, bg
        self.blank = blank or (x0 + 0.2, y0 + 0.2)
        self.z = 0.0
        self.objs = []
        self._flat = {}

    def _m(self, color):
        if color not in self._flat:
            m = bpy.data.materials.new("art" + color)
            m.use_nodes = True
            nt = m.node_tree
            nt.nodes.clear()
            e = nt.nodes.new("ShaderNodeEmission")
            e.inputs["Color"].default_value = rgba(color)
            o = nt.nodes.new("ShaderNodeOutputMaterial")
            nt.links.new(e.outputs["Emission"], o.inputs["Surface"])
            self._flat[color] = m
        return self._flat[color]

    def _add(self, ob):
        self.z += 0.01
        ob.location.z = self.z
        self.objs.append(ob)
        return ob

    def poly(self, pts, color, holes=()):
        ob = prism("art", pts, 0, 0.001, self._m(color), holes)
        return self._add(ob)

    def rect(self, x, y, w, h, color, r=0.0):
        """가운데 (x, y)"""
        pts = rounded_rect(w, h, r, 4, x, y) if r > 0 else [(x - w / 2, y - h / 2), (x + w / 2, y - h / 2), (x + w / 2, y + h / 2), (x - w / 2, y + h / 2)]
        return self.poly(pts, color)

    def disc(self, x, y, r, color, seg=20):
        return self.poly(circle(r, seg, x, y), color)

    def ring(self, x, y, r_out, r_in, color, seg=20):
        return self.poly(circle(r_out, seg, x, y), color, holes=[circle(r_in, seg, x, y)])

    def line(self, pts, width, color, closed=False):
        """꺾은선(끝 · 꺾이는 곳이 둥글다)"""
        cu = bpy.data.curves.new("artline", "CURVE")
        cu.dimensions = "3D"
        sp = cu.splines.new("POLY")
        sp.points.add(len(pts) - 1)
        for p, (x, y) in zip(sp.points, pts):
            p.co = (x, y, 0, 1)
        sp.use_cyclic_u = closed
        cu.bevel_depth = width / 2
        cu.bevel_resolution = 2
        cu.use_fill_caps = True
        cu.materials.append(self._m(color))
        ob = bpy.data.objects.new("artline", cu)
        bpy.context.scene.collection.objects.link(ob)
        ob.scale.z = 0.001
        for (x, y) in ([] if closed else (pts[0], pts[-1])):
            self.disc(x, y, width / 2, color, 12)
        return self._add(ob)

    def text(self, s, x, y, size, color, align="CENTER", rot=0.0, bold=False):
        """글자: 가운데 높이가 y 에 오게. size 는 대문자 높이쯤(mm)"""
        cu = bpy.data.curves.new("arttext", "FONT")
        cu.body = s
        f = font()
        if f:
            cu.font = f
        cu.size = size * 1.38
        cu.align_x = align
        cu.align_y = "CENTER"
        if bold:
            cu.offset = size * 0.035
        cu.materials.append(self._m(color))
        ob = bpy.data.objects.new("arttext", cu)
        bpy.context.scene.collection.objects.link(ob)
        ob.location = (x, y, 0)
        ob.rotation_euler.z = math.radians(rot)
        return self._add(ob)

    def render(self, path):
        """그림을 PNG 로 찍고, 그림 물체를 지운 뒤 bpy 이미지를 돌려준다"""
        s = bpy.context.scene
        cam_d = bpy.data.cameras.new("artcam")
        cam_d.type = "ORTHO"
        px_w, px_h = round(self.w * self.ppm), round(self.h * self.ppm)
        cam_d.ortho_scale = max(self.w, self.h)
        cam = bpy.data.objects.new("artcam", cam_d)
        s.collection.objects.link(cam)
        cam.location = (self.x0 + self.w / 2, self.y0 + self.h / 2, 50)
        s.camera = cam
        w = bpy.data.worlds.new("artworld")
        w.use_nodes = True
        bgn = w.node_tree.nodes["Background"]
        bgn.inputs["Color"].default_value = rgba(self.bg)
        bgn.inputs["Strength"].default_value = 1.0
        s.world = w
        r = s.render
        r.engine = "CYCLES"
        s.cycles.samples = 24
        s.cycles.use_denoising = False
        s.cycles.max_bounces = 0
        s.cycles.pixel_filter_type = "BLACKMAN_HARRIS"
        s.cycles.filter_width = 1.2
        r.resolution_x, r.resolution_y, r.resolution_percentage = px_w, px_h, 100
        r.film_transparent = False
        s.view_settings.view_transform = "Standard"
        s.view_settings.look = "None"
        r.image_settings.file_format = "PNG"
        r.image_settings.color_mode = "RGB"
        r.image_settings.compression = 100
        r.dither_intensity = 0.0
        r.filepath = path
        bpy.ops.render.render(write_still=True)
        for ob in self.objs + [cam]:
            data = ob.data
            bpy.data.objects.remove(ob, do_unlink=True)
            if data and data.users == 0:
                (bpy.data.curves if isinstance(data, bpy.types.Curve) else bpy.data.cameras if isinstance(data, bpy.types.Camera) else bpy.data.meshes).remove(data)
        self.objs = []
        img = bpy.data.images.load(path)
        img.pack()
        return img


# ───────────── 자주 쓰는 부품 ─────────────

def header_pins(prefix, n, pitch, x0, y, z, m_plastic, m_pin, pin_len=6.0, below=2.8):
    """곧은 핀 헤더(받침 하나 + 핀 n 개). 받침 밑면이 z(기판 윗면), 핀은 위로 pin_len · 기판 아래로 below. 돌려주는 값: [받침, 핀...]"""
    out = [box(f"{prefix}_Header", (n * pitch, 2.54, 2.54), (x0 + (n - 1) * pitch / 2, y, z + 1.27), m_plastic, bevel=0.2)]
    z0, z1 = z - below, z + 2.54 + pin_len
    for i in range(n):
        out.append(box(f"{prefix}_Pin{i + 1}", (0.64, 0.64, z1 - z0), (x0 + i * pitch, y, (z0 + z1) / 2), m_pin))
    return out


def side_header(prefix, n, pitch, x0, y_edge, z, m_plastic, m_pin, out_dir=-1, pin_len=6.0):
    """ㄱ자 핀 헤더: 받침은 기판 끝 안쪽, 핀은 y_edge 밖(out_dir)으로 눕는다. 받침 밑면이 z"""
    hy = y_edge - out_dir * 1.5
    out = [box(f"{prefix}_Header", (n * pitch, 2.54, 2.54), (x0 + (n - 1) * pitch / 2, hy, z + 1.27), m_plastic, bevel=0.2)]
    for i in range(n):
        out.append(box(f"{prefix}_Pin{i + 1}", (0.64, pin_len + 1.27, 0.64), (x0 + i * pitch, hy + out_dir * (1.27 + pin_len) / 2 + out_dir * 0.6, z + 1.27), m_pin))
    return out


def smd(name, at, size, m_body, m_end, axis="x", end=0.22):
    """칩 저항 · 콘덴서: 몸통 + 양 끝 은색 단자. at 은 밑면 가운데"""
    sx, sy, sz = size
    x, y, z = at
    parts = [box(name, (sx * (1 - 2 * end) if axis == "x" else sx, sy if axis == "x" else sy * (1 - 2 * end), sz), (x, y, z + sz / 2), m_body)]
    for sgn in (-1, 1):
        if axis == "x":
            parts.append(box(name + "e", (sx * end, sy, sz), (x + sgn * sx * (1 - end) / 2, y, z + sz / 2), m_end))
        else:
            parts.append(box(name + "e", (sx, sy * end, sz), (x, y + sgn * sy * (1 - end) / 2, z + sz / 2), m_end))
    return parts


def soic(name, at, m_body, m_lead, pins=8, w=3.9, l=4.9, h=1.5, axis="x", pitch=1.27):
    """SOIC 칩(다리는 양쪽 띠 하나씩으로 줄여 그린다). at 은 밑면 가운데, axis: 다리가 늘어선 방향"""
    x, y, z = at
    n = pins // 2
    out = []
    if axis == "x":
        out.append(box(name, (l, w, h), (x, y, z + h / 2 + 0.1), m_body, bevel=0.12))
        for sgn in (-1, 1):
            for k in range(n):
                out.append(box(name + "l", (0.42, 1.05, 0.55), (x + (k - (n - 1) / 2) * pitch, y + sgn * (w / 2 + 0.5), z + 0.28), m_lead))
    else:
        out.append(box(name, (w, l, h), (x, y, z + h / 2 + 0.1), m_body, bevel=0.12))
        for sgn in (-1, 1):
            for k in range(n):
                out.append(box(name + "l", (1.05, 0.42, 0.55), (x + sgn * (w / 2 + 0.5), y + (k - (n - 1) / 2) * pitch, z + 0.28), m_lead))
    return out


def trimmer(name, at, m_body, m_screw, size=6.8, h=4.8):
    """네모난 가변저항(3362 꼴): 몸통 + 위의 십자 나사. at 은 밑면 가운데"""
    x, y, z = at
    out = [box(name, (size, size, h), (x, y, z + h / 2), m_body, bevel=0.35)]
    out.append(cyl(name + "s", size * 0.3, 0.5, (x, y, z + h + 0.25), m_screw, seg=14))
    out.append(box(name + "x", (size * 0.5, size * 0.1, 0.24), (x, y, z + h + 0.56), m_body))
    out.append(box(name + "y", (size * 0.1, size * 0.5, 0.24), (x, y, z + h + 0.56), m_body))
    return out


# ───────────── 미리보기 · 내보내기 ─────────────

def thumbnail(path, target=(0, 0, 4), dist=90, elev=42, azim=-35, size=(900, 700), lens=60):
    """모델을 비스듬히 본 미리보기 그림 (EEVEE, 안 되면 Cycles)"""
    s = bpy.context.scene
    cam_d = bpy.data.cameras.new("thumbcam")
    cam_d.lens = lens
    cam_d.clip_start, cam_d.clip_end = 1, 2000
    cam = bpy.data.objects.new("thumbcam", cam_d)
    s.collection.objects.link(cam)
    e, a = math.radians(elev), math.radians(azim)
    t = Vector(target)
    cam.location = t + Vector((dist * math.cos(e) * math.sin(a), -dist * math.cos(e) * math.cos(a), dist * math.sin(e)))
    cam.rotation_euler = (t - cam.location).to_track_quat("-Z", "Y").to_euler()
    s.camera = cam
    extra = [cam]
    for (loc, energy, sz) in (((-60, -70, 110), 2.2e6, 80), ((90, -20, 60), 0.9e6, 100), ((0, 90, 80), 0.7e6, 100)):
        ld = bpy.data.lights.new("thumblight", "AREA")
        ld.energy, ld.size = energy * 0.012, sz
        lo = bpy.data.objects.new("thumblight", ld)
        lo.location = loc
        lo.rotation_euler = (t - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
        s.collection.objects.link(lo)
        extra.append(lo)
    floor = prism("thumbfloor", [(-400, -400), (400, -400), (400, 400), (-400, 400)], -0.4, -0.3, mat("thumbfloor", "#f3efe6", 0.9))
    extra.append(floor)
    w = bpy.data.worlds.new("thumbworld")
    w.use_nodes = True
    w.node_tree.nodes["Background"].inputs["Color"].default_value = rgba("#f4f1ea")
    w.node_tree.nodes["Background"].inputs["Strength"].default_value = 0.55
    s.world = w
    r = s.render
    r.engine = "CYCLES"
    s.cycles.samples = 48
    s.cycles.use_denoising = True
    s.cycles.max_bounces = 4
    r.resolution_x, r.resolution_y, r.resolution_percentage = size[0], size[1], 100
    s.view_settings.view_transform = "Standard"
    r.image_settings.file_format = "PNG"
    r.filepath = path
    bpy.ops.render.render(write_still=True)
    for ob in extra:
        data = ob.data
        bpy.data.objects.remove(ob, do_unlink=True)
        if isinstance(data, bpy.types.Mesh):
            bpy.data.meshes.remove(data)


def export_glb(root_name, path=None):
    """장면의 모든 메시를 뿌리 노드(root_name, X −90° · 0.001 배) 아래에 두고 GLB 로 내보낸다. 크기 · 삼각형 수를 찍는다"""
    path = path or os.path.join(OUT_DIR, root_name + ".glb")
    s = bpy.context.scene
    root = bpy.data.objects.new(root_name, None)
    s.collection.objects.link(root)
    tris = 0
    for ob in list(s.collection.objects):
        if ob.type != "MESH":
            continue
        ob.parent = root
        ob.data.calc_loop_triangles()
        tris += len(ob.data.loop_triangles)
    root.rotation_euler = (-math.pi / 2, 0, 0)
    root.scale = (0.001, 0.001, 0.001)
    bpy.ops.export_scene.gltf(
        filepath=path, export_format="GLB", export_yup=False, export_apply=True, export_texcoords=True, export_normals=True,
        export_materials="EXPORT", export_cameras=False, export_lights=False, export_animations=False, export_skins=False,
        export_morph=False, export_extras=False, use_selection=False,
    )
    kb = os.path.getsize(path) / 1024
    print(f"BLK {os.path.basename(path)}: {kb:.0f} KB, {tris} triangles, {len([o for o in root.children])} nodes")
    return path
