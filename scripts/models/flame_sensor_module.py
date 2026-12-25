"""
불꽃 센서 모듈(적외선 수광 LED + LM393 · 3핀) → public/blocklab/models/flame_sensor_module.glb

배선 그림(scripts/wiring/parts.mjs sensor3 "flame")의 판 76 × 70 에 맞춘 모양이다.
(실물은 14 × 32mm 쯤으로 핀이 짧은 변에 있지만, 그림의 핀 셋(간격 20)이 판 폭 안에 들어와야 해서 판은 그림처럼 넓적하다. 부품 크기는 실물 그대로.)

치수(mm): 기판 24.5 × 22.5 × 1.6 (그림 폭 76 → 3.102 px/mm, 깊이 69.8px), 가운데가 원점, 핀 쪽 가장자리가 −y (y = −11.25).
  - 핀 이름 자리(그림 8 ~ 18px = y −8.67 ~ −5.45)와 핀 받침 자리(y < −8.83)는 비워 둔다 — 화면이 핀 이름을 쓴다
  - 검은 5mm 적외선 수광 LED(Flame_Eye): 다리를 꺾어 앞(+y)으로 눕혔다. x = 0, 축 높이 z = 4.5, 받침 y 6.45 ~ 7.45,
    몸통 ~ 13.55, 둥근 끝 y = 16.05 (기판 끝 11.25 밖으로 4.8mm = 그림 15px)
  - 파란 가변저항 3362 (Flame_Trimmer, 6.8 × 6.8 × 4.8) 가운데 (−6.6, −1.4), 구멍 지름 3 가운데 (0, −1.9)
  - 비교 칩 LM393(SOIC-8) 가운데 (6.2, −1.9)
  - 불: 전원(Flame_LED_PWR, 빨강) (−9.2, 7.0) · 불꽃 감지(Flame_LED_OUT, 초록) (9.2, 7.0)
  - ㄱ자 핀 헤더(Flame_Header · Flame_Pin1~3)는 화면에서는 빼고 그림 핀 자리에 따로 그린다
"""
import math
import os
import sys

sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import blk  # noqa: E402
from mathutils import Matrix  # noqa: E402

W, H, T = 24.5, 22.5, 1.6
NAME = "flame_sensor_module"
a = blk.args()
blk.reset()

# ── 텍스처: 기판 윗면 ──
PCB, TRACE, SILK, PAD = "#c22b2b", "#dc5050", "#fbf1f1", "#d3d6db"
art = blk.Art(-W / 2, -H / 2, W, H, 14, PCB)
POT = (-6.6, -1.4)
IC = (6.2, -1.9)
HOLE = (0.0, -1.9)
EYE_Y0, LEG_Y = 6.45, 5.4
for pts, wd in (
    ([(-11.5, -5.0), (-11.5, 5.6), (-10.9, 6.4)], 0.5),
    ([(11.6, -5.0), (11.6, 5.6), (10.9, 6.4)], 0.5),
    ([(-2.6, -5.0), (-2.6, 1.2), (-1.27, 3.0), (-1.27, LEG_Y)], 0.5),
    ([(2.9, -5.0), (2.9, 1.6), (1.27, 3.2), (1.27, LEG_Y)], 0.5),
    ([(8.1, 0.9), (8.1, 2.6), (7.3, 3.4)], 0.5),
    ([(-7.6, 9.6), (-5.2, 9.6)], 0.5),
    ([(7.6, 9.6), (5.2, 9.6)], 0.5),
):
    art.line(pts, wd, TRACE)
# 실크: 수광 LED · 가변저항 · 칩 자리 테두리, 부품 이름
art.line([(-3.2, 11.0), (-3.2, 6.1), (3.2, 6.1), (3.2, 11.0)], 0.22, SILK)
art.line(blk.rounded_rect(7.4, 7.4, 0.4, 3, POT[0], POT[1]), 0.22, SILK, closed=True)
art.line(blk.rounded_rect(5.3, 4.2, 0.2, 2, IC[0], IC[1]), 0.2, SILK, closed=True)
art.disc(IC[0] - 3.1, IC[1] - 2.9, 0.3, SILK, 10)
for s, x, y in (("PWR", -9.2, 4.9), ("OUT", 9.2, 4.9), ("R1", 10.6, 0.5), ("C1", 9.2, 3.2), ("IR", -5.6, 3.6)):
    art.text(s, x, y, 1.05, SILK, bold=True)
for dx in (-1.27, 1.27):
    art.ring(dx, LEG_Y, 0.85, 0.3, PAD, 14)
art.ring(HOLE[0], HOLE[1], 2.2, 1.5, PAD)
tex = art.render(blk.tex_path(NAME))

m_pcb = blk.mat("Flame_PCB", PCB, 0.55, image=tex)
m_black = blk.mat("Plastic_Black", "#17181b", 0.5)
m_metal = blk.mat("Metal_Tin", "#c4c8cf", 0.3, 1.0)
m_gold = blk.mat("Metal_Gold", "#d4a72c", 0.3, 1.0)
m_brass = blk.mat("Metal_Brass", "#d9c489", 0.35, 1.0)
m_blue = blk.mat("Trimmer_Blue", "#2f7fe0", 0.4)
m_dark = blk.mat("Hole_Dark", "#0c0d0f", 0.7)
m_smoke = blk.mat("IR_Black", "#121318", 0.2)
m_tan = blk.mat("Cap_Tan", "#b58a55", 0.55)
m_led_pwr = blk.mat("LED_Red", "#ff8787", 0.3, emit="#ff2d2d", emit_strength=1.0)
m_led_out = blk.mat("LED_Green", "#b9efc4", 0.3)

# ── 기판 (구멍 하나) ──
pcb = blk.prism("Flame_PCB", blk.rounded_rect(W, H, 1.2, 4), 0, T, m_pcb, [blk.circle(1.5, 16, HOLE[0], HOLE[1])])
blk.plane_uv(pcb, art, only_up=True)


# ── 앞으로 눕힌 5mm LED: 받침 · 몸통 · 둥근 끝 (축이 +y) ──
def led5(name, x, y0, z, material):
    """y0: 받침 뒷면. 받침 지름 5.8 · 두께 1, 몸통 지름 5 · 길이 6.1, 끝은 반지름 2.5 반구"""
    flange = blk.cyl(name + "f", 2.9, 1.0, (x, y0 + 0.5, z), material, axis="y", seg=20)
    body = blk.cyl(name, 2.5, 6.1, (x, y0 + 1.0 + 3.05, z), material, axis="y", seg=20)
    tip = blk.dome(name + "d", 2.5, (0, 0, 0), material, seg=20, rings=5)
    tip.data.transform(Matrix.Translation((x, y0 + 7.1, z)) @ Matrix.Rotation(-math.pi / 2, 4, "X"))
    return blk.join(name, [body, flange, tip])


AXIS_Z = T + 2.9
led5("Flame_Eye", 0.0, EYE_Y0, AXIS_Z, m_smoke)
small = []
for dx in (-1.27, 1.27):
    # 다리: 받침 뒤에서 뒤로 나와 아래로 꺾여 기판에 꽂힌다
    small.append(blk.box("leg", (0.5, EYE_Y0 - LEG_Y + 0.35, 0.5), (dx, (EYE_Y0 + LEG_Y) / 2 - 0.05, AXIS_Z), m_metal))
    small.append(blk.box("leg", (0.5, 0.5, AXIS_Z - T + 0.25), (dx, LEG_Y, (AXIS_Z + T + 0.25) / 2), m_metal))

# ── 가변저항 3362 ──
px, py = POT
pot = [blk.box("pot", (6.8, 6.8, 4.8), (px, py, T + 2.4), m_blue, bevel=0.4)]
pot.append(blk.cyl("pots", 2.1, 0.5, (px, py, T + 4.8 + 0.15), m_brass, seg=18))
pot.append(blk.box("potx", (3.4, 0.55, 0.2), (px, py, T + 4.8 + 0.42), m_dark))
pot.append(blk.box("poty", (0.55, 3.4, 0.2), (px, py, T + 4.8 + 0.42), m_dark))
blk.join("Flame_Trimmer", pot)

# ── 비교 칩 · 칩 저항 · 콘덴서 ──
small += blk.soic("U1", (IC[0], IC[1], T), m_black, m_metal)
small += blk.smd("R1", (10.6, -1.9, T), (1.3, 2.4, 0.6), m_black, m_metal, axis="y")
small += blk.smd("C1", (6.2, 3.2, T), (2.4, 1.3, 0.9), m_tan, m_metal)
small += blk.smd("R2", (-9.2, 9.6, T), (2.4, 1.3, 0.6), m_black, m_metal)
small += blk.smd("R3", (9.2, 9.6, T), (2.4, 1.3, 0.6), m_black, m_metal)


# ── 불 둘 (칩 LED) ──
def chip_led(name, x, y, m_lens):
    lens = blk.box(name, (2.0, 1.7, 1.0), (x, y, T + 0.5), m_lens, bevel=0.2)
    return lens, [blk.box(name + "e", (0.7, 1.55, 0.7), (x + s * 1.3, y, T + 0.35), m_metal) for s in (-1, 1)]


_, e1 = chip_led("Flame_LED_PWR", -9.2, 7.0, m_led_pwr)
_, e2 = chip_led("Flame_LED_OUT", 9.2, 7.0, m_led_out)
small += e1 + e2
blk.join("Flame_Parts", small)

# ── ㄱ자 핀 헤더 (화면에서는 그림 핀 자리에 따로 그린다) ──
blk.side_header("Flame", 3, 2.54, -2.54, -H / 2, T, m_black, m_gold)

if "thumb" in a:
    blk.thumbnail(a["thumb"], target=(0, 1.5, 3), dist=82, elev=40, azim=-32)
    blk.thumbnail(a["thumb"].replace(".png", "-top.png"), target=(0, 1.5, 0), dist=90, elev=89.9, azim=0)
blk.export_glb(NAME, a.get("out"))
