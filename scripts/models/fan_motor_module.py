"""
팬 모듈 (L9110 모터 드라이버 + 130 모터 + 날개) → public/blocklab/models/fan_motor_module.glb

배선 그림(scripts/wiring/parts.mjs fan)의 판 110 × 92 에 맞춘 모양이다: 한쪽 변에 핀 넷(화면이 그림 자리에 따로 그린다).
(실물은 모터가 기판 끝에 누워 날개가 세로로 돌지만, 책상에 눕힌 그림에서는 날개가 바닥에 걸린다.
 그래서 모터를 세워 날개가 위에서 수평으로 돌게 했다 — 화면이 Fan_Propeller 를 제 Z 축으로 돌린다.)

치수(mm): 기판 55 × 46 × 1.6 (그림 110 × 92 → 2 px/mm), 가운데가 원점, 핀 쪽 가장자리가 −y (y = −23).
  - 모터 축: (0, 6) — 그림의 팬 가운데(먼 쪽 가장자리에서 34px = 17mm)
  - 130 모터(지름 20.4 · 납작한 쪽 15.4, 세워 놓음 · 길이는 실물 25 대신 17 — 화면에서 뒤쪽 핀을 가리지 않게): z 2.6 ~ 19.6, 베어링 턱 ~ 21.4, 축(지름 2) ~ 29.9
  - 모터 받침(검은 틀 25 × 20 × 9)
  - 날개(Fan_Propeller): 물체 원점이 축 위 (0, 6, 23.6), 반지름 17(기판 먼 쪽 가장자리 안), 높이 0 ~ 7.7 (제 좌표). 날개 셋
  - L9110 칩(SOIC-8): (−19.5, −6.5). 전원 불(Fan_LED_PWR): (19.5, −8.2)
  - 구멍 넷(지름 3): (±24, 19.6) · (±24.4, −19.9)
  - 핀 이름 자리(화면이 쓴다): y = −19 ~ −14 는 비워 둔다
  - 핀 헤더(Fan_Header · Fan_Pin1~4)는 화면에서는 빼고 그림 핀 자리에 따로 그린다
"""
import math
import os
import sys

sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bmesh  # noqa: E402
from mathutils import Vector  # noqa: E402

import blk  # noqa: E402

W, H, T = 55.0, 46.0, 1.6
NAME = "fan_motor_module"
HX, HY = 0.0, 6.0  # 모터 축
a = blk.args()
blk.reset()

# ── 텍스처: 기판 윗면 ──
PCB, TRACE, SILK, PAD = "#1864ab", "#2c7fd0", "#f1f3f5", "#c9ced6"
art = blk.Art(-W / 2, -H / 2, W, H, 10, PCB)
PINX = (-15.0, -5.0, 5.0, 15.0)  # 그림 핀 자리 (20px 간격)
HOLES = [(-24.0, 19.6), (24.0, 19.6), (-24.4, -19.9), (24.4, -19.9)]
for pts, wd in (
    ([(PINX[0], -21.0), (PINX[0], -19.6), (-22.8, -13.0), (-22.8, -9.0)], 0.9),
    ([(PINX[1], -21.0), (PINX[1], -19.8), (-9.0, -19.8), (-9.0, -12.0), (-16.9, -12.0), (-16.9, -9.6)], 0.9),
    ([(PINX[2], -21.0), (PINX[2], -12.6), (-14.0, -12.6), (-18.2, -10.4), (-18.2, -9.6)], 0.9),
    ([(PINX[3], -21.0), (PINX[3], -13.2), (19.5, -11.4), (19.5, -9.8)], 0.9),
    ([(-20.8, -3.4), (-20.8, 2.0), (-14.5, 6.0)], 1.5),
    ([(-18.2, -3.4), (-18.2, -0.5), (-14.5, 2.5)], 1.5),
    ([(19.5, -6.6), (19.5, -3.6)], 0.9),
    ([(19.5, 0.0), (19.5, 4.0), (14.5, 6.0)], 0.9),
):
    art.line(pts, wd, TRACE)
# 모터 자리 테두리 · 부품 이름
art.line(blk.rounded_rect(26.6, 21.6, 2.2, 3, HX, HY), 0.3, SILK, closed=True)
for s, x, y, sz in (("U1", -19.5, -1.4, 1.5), ("L9110", -19.6, 12.6, 1.7), ("C1", -13.2, -9.2, 1.3), ("R1", 23.2, -1.8, 1.3), ("PWR", 14.6, -8.2, 1.3),
                    ("C2", 19.6, 9.0, 1.3), ("M1", 8.6, -6.4, 1.5), ("FAN", 19.6, 13.6, 1.9)):
    art.text(s, x, y, sz, SILK, bold=True)
for x in PINX:
    art.ring(x, -21.0, 1.3, 0.48, PAD)
for sx in (-1, 1):  # 모터 선 납땜 자리
    art.disc(sx * 2.6, -7.4, 1.25, PAD, 16)
for hx, hy in HOLES:
    art.ring(hx, hy, 2.3, 1.5, PAD)
tex = art.render(blk.tex_path(NAME))

m_pcb = blk.mat("Fan_PCB", PCB, 0.55, image=tex)
m_black = blk.mat("Plastic_Black", "#17181b", 0.5)
m_metal = blk.mat("Metal_Tin", "#c4c8cf", 0.3, 1.0)
m_can = blk.mat("Motor_Can", "#cfd3d9", 0.34, 1.0)
m_gold = blk.mat("Metal_Gold", "#d4a72c", 0.3, 1.0)
m_dark = blk.mat("Hole_Dark", "#0c0d0f", 0.7)
m_white = blk.mat("Plastic_White", "#eceeee", 0.5)
m_tan = blk.mat("Cap_Tan", "#c9a06a", 0.5)
m_blade = blk.mat("Fan_Blade", "#74c0fc", 0.4)
m_led = blk.mat("LED_Red", "#ff8787", 0.3, emit="#ff2d2d", emit_strength=0.8)

# ── 기판 (구멍 넷) ──
pcb = blk.prism("Fan_PCB", blk.rounded_rect(W, H, 1.8, 4), 0, T, m_pcb, [blk.circle(1.5, 14, hx, hy) for hx, hy in HOLES])
blk.plane_uv(pcb, art, only_up=True)


# ── 130 모터: 양쪽이 납작한 원통(지름 20.4 · 납작한 쪽 15.4)을 세운다 ──
def can_outline(r, half, cx, cy, step=10):
    """원을 y = ±half 에서 자른 꼴 (모터 통 단면)"""
    lim = math.degrees(math.asin(half / r))
    pts = []
    for a0, a1 in ((-lim, lim), (180 - lim, 180 + lim)):
        n = max(2, round((a1 - a0) / step))
        for k in range(n + 1):
            t = math.radians(a0 + (a1 - a0) * k / n)
            pts.append((cx + r * math.cos(t), cy + r * math.sin(t)))
    return pts


Z0 = T + 1.0  # 모터 밑(플라스틱 끝 뚜껑)
CAN = 17.0  # 모터 길이 — 실물 130 모터(25)보다 짧게: 화면에서 모터가 뒤쪽 핀 · 선을 가리지 않게
motor = [
    blk.prism("mcap", can_outline(10.0, 7.5, HX, HY), Z0, Z0 + 5.0, m_white),
    blk.prism("mcan", can_outline(10.2, 7.7, HX, HY), Z0 + 5.0, Z0 + CAN, m_can),
    blk.cyl("mbush", 3.1, 1.8, (HX, HY, Z0 + CAN + 0.9), m_can, seg=18),
    blk.cyl("mshaft", 1.0, 8.6, (HX, HY, Z0 + CAN + 6.0), m_metal, seg=10),
]
# 통 옆의 바람 구멍(납작한 면마다 둘) · 받침 틀
for sy in (-1, 1):
    for sx in (-1, 1):
        motor.append(blk.box("mvent", (3.2, 0.2, 5.0), (HX + sx * 3.6, HY + sy * 7.72, Z0 + 5.0 + (CAN - 5.0) / 2 + 1.0), m_dark))
motor.append(blk.prism("mbracket", blk.rounded_rect(25.0, 20.0, 2.0, 3, HX, HY), T, T + 9.0, m_black, [can_outline(10.35, 7.85, HX, HY)]))
for sx in (-1, 1):
    motor.append(blk.cyl("mscrew", 1.3, 0.5, (HX + sx * 10.9, HY - 8.4, T + 9.2), m_metal, seg=10))
    motor.append(blk.cyl("mscrew", 1.3, 0.5, (HX + sx * 10.9, HY + 8.4, T + 9.2), m_metal, seg=10))
# 모터 선 둘(빨강 · 검정): 받침 앞면을 타고 내려와 기판에 납땜
for sx, m_wire in ((-1, blk.mat("Wire_Red", "#e03131", 0.5)), (1, m_black)):
    motor.append(blk.box("mwire", (1.1, 1.1, 6.6), (HX + sx * 2.6, HY - 10.5, T + 3.9), m_wire))
    motor.append(blk.box("mwire", (1.1, 3.4, 1.1), (HX + sx * 2.6, HY - 11.65, T + 0.6), m_wire))
    motor.append(blk.cyl("msolder", 0.9, 0.7, (HX + sx * 2.6, -7.4, T + 0.35), m_metal, seg=10, r2=0.5))
blk.join("Fan_Motor", motor)


# ── 날개: 축이 제 Z 축, 밑이 z = 0 (물체 원점을 축 위에 둔다 — 화면이 돌린다) ──
def propeller(name, material, radius=17.0, blades=3, hub_r=3.4, hub_h=6.5, thick=0.55):
    bm = bmesh.new()
    # (반지름, 날개 폭, 기울기°, 뒤로 휜 정도)
    stations = [(2.6, 4.4, 34, 0.0), (5.0, 7.6, 29, 0.5), (8.0, 10.0, 24, 1.2), (11.0, 10.8, 20, 2.0), (13.8, 9.6, 17, 2.7), (15.7, 6.8, 16, 3.2), (16.6, 3.7, 16, 3.4), (radius, 1.2, 16, 3.5)]
    zc = hub_h * 0.5
    for b in range(blades):
        a0 = 2 * math.pi * b / blades
        er = Vector((math.cos(a0), math.sin(a0), 0))
        et = Vector((-math.sin(a0), math.cos(a0), 0))
        up = Vector((0, 0, 1))
        rings = []
        for (r, chord, pitch, sweep) in stations:
            p = math.radians(pitch)
            c = et * math.cos(p) + up * math.sin(p)
            n = -et * math.sin(p) + up * math.cos(p)
            mid = er * r - et * sweep + up * zc
            rings.append([bm.verts.new(mid + c * (sc * chord / 2) + n * (sn * thick / 2)) for sc, sn in ((1, 1), (-1, 1), (-1, -1), (1, -1))])
        for i in range(len(rings) - 1):
            for k in range(4):
                bm.faces.new((rings[i][k], rings[i][(k + 1) % 4], rings[i + 1][(k + 1) % 4], rings[i + 1][k]))
        bm.faces.new(rings[0])
        bm.faces.new(list(reversed(rings[-1])))
    ob = blk._finish(name + "b", bm, material, smooth=50)
    hub = blk.cyl(name + "h", hub_r, hub_h, (0, 0, hub_h / 2), material, seg=16)
    nose = blk.cyl(name + "n", hub_r, 1.2, (0, 0, hub_h + 0.6), material, seg=16, r2=hub_r * 0.55)
    return blk.join(name, [hub, nose, ob])


prop = propeller("Fan_Propeller", m_blade)
prop.location = (HX, HY, Z0 + CAN + 4.0)

# ── L9110 칩 · 콘덴서 · 저항 · 전원 불 ──
small = blk.soic("U1", (-19.5, -6.5, T), m_black, m_metal)
small += blk.smd("C1", (-13.2, -6.4, T), (1.6, 3.0, 1.0), m_tan, m_metal, axis="y")
small += blk.smd("C2", (19.6, 6.2, T), (1.6, 3.0, 1.0), m_tan, m_metal, axis="y")
small += blk.smd("R1", (19.5, -1.8, T), (1.6, 3.0, 0.6), m_black, m_metal, axis="y")
blk.box("Fan_LED_PWR", (1.8, 2.2, 1.0), (19.5, -8.2, T + 0.5), m_led, bevel=0.2)
small += [blk.box("le", (1.8, 0.7, 0.65), (19.5, -8.2 + s * 1.4, T + 0.33), m_metal) for s in (-1, 1)]
blk.join("Fan_Parts", small)

# ── 핀 헤더 (화면에서는 그림 핀 자리에 따로 그린다) ──
blk.header_pins("Fan", 4, 2.54, -3.81, -21.0, T, m_black, m_gold)

if "thumb" in a:
    blk.thumbnail(a["thumb"], target=(0, 2, 14), dist=150, elev=34, azim=-30)
    blk.thumbnail(a["thumb"].replace(".png", "-top.png"), target=(0, 0, 0), dist=150, elev=89.9, azim=0)
blk.export_glb(NAME, a.get("out"))
