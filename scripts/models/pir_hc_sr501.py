"""
PIR 사람 감지 센서 HC-SR501 → public/blocklab/models/pir_hc_sr501.glb

배선 그림(scripts/wiring/parts.mjs sensor3 "pir")의 판 76 × 70 에 맞춘 모양이다: 한쪽 변에 핀 셋(화면이 그림 자리에 따로 그린다).
(실물은 기판 32 × 24mm 이고 가변저항 둘 · 핀이 뒷면에 있다. 눕혀 놓은 그림에서도 "주황 가변저항 둘"이 보이도록
 가변저항을 앞면의 돔 양옆으로 옮겼고, 그 자리를 내려고 기판을 넓혔다.)

치수(mm): 기판 42 × 38.7 × 1.6 (그림 76 × 70 → 1.81 px/mm), 가운데가 원점, 핀 쪽 가장자리가 −y (y = −19.35).
  - 프레넬 돔: 지름 23 (실물), 가운데 (0, 1.5) — 네모 받침 23 × 23 × 3 위에 반지름 11.2 · 높이 11.8 의 각진 돔. 꼭대기 z = 16.4
  - 주황 가변저항 둘(3362 꼴 6.8 × 6.8 × 4.8): (−16.4, −4) 감도 · (16.4, −4) 시간
  - 구멍 둘(지름 2.2): (±17, 13.4)
  - 핀 이름 자리(화면이 쓴다): y = −14.9 ~ −9.4 (핀 쪽 가장자리에서 8 ~ 18px). 부품 · 글자 없음 — 돔 받침 끝(y = −10)만 0.6mm 걸친다
  - 핀 헤더(PIR_Header · PIR_Pin1~3)는 화면에서는 빼고 그림 핀 자리에 따로 그린다
"""
import math
import os
import sys

sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bmesh  # noqa: E402
from mathutils import Vector  # noqa: E402

import blk  # noqa: E402

W, H, T = 42.0, 38.7, 1.6
NAME = "pir_hc_sr501"
DY = 1.5  # 돔 가운데 y
a = blk.args()
blk.reset()

# ── 텍스처: 기판 윗면 ──
PCB, TRACE, SILK, PAD = "#237a36", "#37a04e", "#f1f3f5", "#c9ced6"
art = blk.Art(-W / 2, -H / 2, W, H, 12, PCB)
PINX = (-11.05, 0.0, 11.05)  # 그림 핀 자리 (20px 간격)
for pts, wd in (
    ([(PINX[0], -17.4), (PINX[0], -15.6), (-19.2, -12.5), (-19.2, -8.2)], 0.8),
    ([(PINX[1], -17.4), (PINX[1], -9.2)], 0.8),
    ([(PINX[2], -17.4), (PINX[2], -15.6), (19.2, -12.5), (19.2, -8.2)], 0.8),
    ([(-16.4, -0.2), (-16.4, 6.5), (-12.5, 8.5)], 0.8),
    ([(16.4, -0.2), (16.4, 6.5), (12.5, 8.5)], 0.8),
    ([(-17, 13.4), (-12.4, 13.4)], 1.2),
    ([(17, 13.4), (12.4, 13.4)], 1.2),
):
    art.line(pts, wd, TRACE)
# 돔 받침 자리 테두리 · 가변저항 자리 · 글자
art.line([(-12.1, -9.2), (-12.1, DY + 12.1), (12.1, DY + 12.1), (12.1, -9.2)], 0.3, SILK)  # 핀 쪽 변은 핀 이름 자리라 뺀다
for sx in (-1, 1):
    art.line(blk.rounded_rect(7.8, 7.8, 0.5, 2, sx * 16.4, -4.0), 0.25, SILK, closed=True)
art.text("SENS", -16.4, 2.0, 1.25, SILK, bold=True)
art.text("TIME", 16.4, 2.0, 1.25, SILK, bold=True)
art.text("HC-SR501", 0, 16.6, 1.7, SILK, bold=True)
for x in PINX:
    art.ring(x, -17.4, 1.2, 0.45, PAD)
for sx in (-1, 1):
    art.ring(sx * 17, 13.4, 1.9, 1.1, PAD)
tex = art.render(blk.tex_path(NAME))

m_pcb = blk.mat("PIR_PCB", PCB, 0.55, image=tex)
m_white = blk.mat("PIR_Lens", "#f4f4ef", 0.28)
m_white2 = blk.mat("PIR_Lens_Shade", "#dcdfdb", 0.28)  # 한 칸 걸러 조금 어두운 면 — 밝은 빛에서도 각진 면이 보이게
m_base = blk.mat("PIR_LensBase", "#e3e4de", 0.5)
m_orange = blk.mat("Trimmer_Orange", "#f76707", 0.45)
m_orange_l = blk.mat("Trimmer_Orange_Light", "#ffa94d", 0.4)
m_orange_d = blk.mat("Trimmer_Orange_Dark", "#9c3f00", 0.6)
m_black = blk.mat("Plastic_Black", "#17181b", 0.5)
m_metal = blk.mat("Metal_Tin", "#c4c8cf", 0.3, 1.0)
m_gold = blk.mat("Metal_Gold", "#d4a72c", 0.3, 1.0)

# ── 기판 (구멍 둘) ──
holes = [blk.circle(1.1, 12, sx * 17, 13.4) for sx in (-1, 1)]
pcb = blk.prism("PIR_PCB", blk.rounded_rect(W, H, 1.5, 4), 0, T, m_pcb, holes)
blk.plane_uv(pcb, art, only_up=True)

# ── 돔 받침: 네모 판 + 둥근 턱 ──
base = blk.box("b", (23.0, 23.0, 3.0), (0, DY, T + 1.5), m_base, bevel=0.6, seg=2)
rim = blk.cyl("r", 11.5, 0.7, (0, DY, T + 3.0 + 0.3), m_base, seg=28)
blk.join("PIR_Base", [base, rim])


# ── 프레넬 돔: 고리마다 반 칸씩 어긋난 세모 면(면마다 각지게) ──
def fresnel_dome(name, r, height, at, material, shade, seg=12, rings=4):
    """위로 선 세모 면은 material, 거꾸로 선 세모 면은 shade (재질 칸 0 · 1)"""
    bm = bmesh.new()
    rows = []
    for k in range(rings):
        phi = (math.pi / 2) * k / rings  # 0 = 밑동, 위로 갈수록 꼭대기
        off = 0.5 if k % 2 else 0.0
        rows.append([bm.verts.new((r * math.cos(phi) * math.cos(2 * math.pi * (j + off) / seg),
                                   r * math.cos(phi) * math.sin(2 * math.pi * (j + off) / seg),
                                   height * math.sin(phi))) for j in range(seg)])
    top = bm.verts.new((0, 0, height))
    for k in range(rings - 1):
        lo, hi = rows[k], rows[k + 1]
        for j in range(seg):
            j1 = (j + 1) % seg
            if k % 2 == 0:  # 위 고리가 반 칸 앞
                bm.faces.new((lo[j], lo[j1], hi[j]))
                bm.faces.new((lo[j1], hi[j1], hi[j])).material_index = 1
            else:
                bm.faces.new((lo[j], hi[j1], hi[j])).material_index = 1
                bm.faces.new((lo[j], lo[j1], hi[j1]))
    last = rows[-1]
    for j in range(seg):
        bm.faces.new((last[j], last[(j + 1) % seg], top)).material_index = j % 2
    bmesh.ops.translate(bm, vec=Vector(at), verts=bm.verts)
    ob = blk._finish(name, bm, material, smooth=None)
    ob.data.materials.append(shade)
    return ob


fresnel_dome("PIR_Dome", 11.2, 11.8, (0, DY, T + 3.0), m_white, m_white2, seg=12, rings=4)


# ── 주황 가변저항 둘 (3362 꼴: 네모 몸통 + 둥근 머리 + 십자 홈) ──
def pot(name, x, y):
    out = [blk.box(name, (6.8, 6.8, 4.8), (x, y, T + 2.4), m_orange, bevel=0.35)]
    out.append(blk.cyl(name + "s", 2.3, 0.5, (x, y, T + 4.8 + 0.25), m_orange_l, seg=16))
    # 십자 홈: 두 막대의 높이를 조금 달리해 겹친 면이 깜빡이지 않게
    out.append(blk.box(name + "x", (3.6, 0.7, 0.2), (x, y, T + 5.3 + 0.1), m_orange_d))
    out.append(blk.box(name + "y", (0.7, 3.6, 0.22), (x, y, T + 5.3 + 0.11), m_orange_d))
    return blk.join(name, out)


pot("PIR_Pot_Sens", -16.4, -4.0)
pot("PIR_Pot_Time", 16.4, -4.0)

# ── 작은 부품: 칩 저항 · 콘덴서 (먼 쪽 모서리) ──
small = []
small += blk.smd("R1", (-8.5, 15.6, T), (2.6, 1.4, 0.55), m_black, m_metal)
small += blk.smd("R2", (8.5, 15.6, T), (2.6, 1.4, 0.55), m_black, m_metal)
small += blk.smd("C1", (-18.6, 7.6, T), (1.4, 2.6, 0.9), blk.mat("Cap_Tan", "#c9a06a", 0.5), m_metal, axis="y")
small += blk.smd("C2", (18.6, 7.6, T), (1.4, 2.6, 0.9), blk.mat("Cap_Tan", "#c9a06a", 0.5), m_metal, axis="y")
blk.join("PIR_Parts", small)

# ── 핀 헤더 (화면에서는 그림 핀 자리에 따로 그린다) ──
blk.header_pins("PIR", 3, 2.54, -2.54, -17.7, T, m_black, m_gold)

if "thumb" in a:
    blk.thumbnail(a["thumb"], target=(0, 0, 5), dist=105, elev=36, azim=-30)
    blk.thumbnail(a["thumb"].replace(".png", "-top.png"), target=(0, 0, 0), dist=115, elev=89.9, azim=0)
blk.export_glb(NAME, a.get("out"))
