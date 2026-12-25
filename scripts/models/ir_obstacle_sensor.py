"""
적외선 장애물 감지 센서 모듈(LM393 · 3핀) → public/blocklab/models/ir_obstacle_sensor.glb

배선 그림(scripts/wiring/parts.mjs irObstacle)의 판 64 × 150 과 같은 비율이다: 실물(FC-51 꼴, 14 × 32mm)과 거의 같다.

치수(mm): 기판 14 × 32.8 × 1.6 (그림 64 × 150 → 4.571 px/mm), 가운데가 원점, 핀 쪽 가장자리가 −y (y = −16.4).
  - 핀 이름 자리(그림 8 ~ 18px = y −14.65 ~ −12.46)와 핀 받침 자리(y < −14.76)는 비워 둔다 — 화면이 핀 이름을 쓴다
  - 칩 저항 · 콘덴서 줄 y = −10.8, 비교 칩 LM393(SOIC-8) 가운데 (0, −6.6), 그 양옆 칩 저항
  - 파란 가변저항 3362 (6.8 × 6.8 × 4.8) 가운데 (0, 0.3)
  - 구멍 지름 3 가운데 (0, 6.6), 그 양옆 불: 전원(Obstacle_LED_PWR, 빨강) (−4.6, 6.6) · 감지(Obstacle_LED_OUT, 초록) (4.6, 6.6)
  - 5mm 적외선 LED 둘은 다리를 꺾어 앞(+y)으로 눕혔다: 축 높이 z = 4.5, 받침 y 10.1 ~ 11.1, 몸통 ~ 17.2, 둥근 끝 y = 19.7
    (기판 끝 16.4 밖으로 3.3mm). 핀을 내 쪽으로 두면 왼쪽(x = −3.3)이 투명(쏘는 쪽 Obstacle_IR_TX), 오른쪽(x = 3.3)이 검정(받는 쪽 Obstacle_IR_RX)
  - ㄱ자 핀 헤더(Obstacle_Header · Obstacle_Pin1~3)는 화면에서는 빼고 그림 핀 자리에 따로 그린다
"""
import math
import os
import sys

sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import blk  # noqa: E402
from mathutils import Matrix  # noqa: E402

W, H, T = 14.0, 32.8, 1.6
NAME = "ir_obstacle_sensor"
a = blk.args()
blk.reset()

# ── 텍스처: 기판 윗면 ──
PCB, TRACE, SILK, PAD = "#1759b0", "#2c74cf", "#f1f3f5", "#c9ced6"
art = blk.Art(-W / 2, -H / 2, W, H, 16, PCB)
LED_X, LEG_Y, HOLE_Y, POT_Y, IC_Y, ROW_Y = 3.3, 9.2, 6.6, 0.3, -6.6, -10.8
for pts, wd in (
    ([(-6.2, -12.0), (-6.2, 5.0), (-5.6, 5.8)], 0.45),
    ([(6.2, -12.0), (6.2, 5.0), (5.6, 5.8)], 0.45),
    ([(0, -12.0), (0, -9.4)], 0.45),
    ([(-LED_X - 1.27, LEG_Y), (-LED_X - 1.27, 8.0), (-3.0, 7.4)], 0.45),
    ([(LED_X + 1.27, LEG_Y), (LED_X + 1.27, 8.0), (3.0, 7.4)], 0.45),
    ([(-LED_X + 1.27, LEG_Y), (-0.9, LEG_Y), (0.9, LEG_Y), (LED_X - 1.27, LEG_Y)], 0.45),
):
    art.line(pts, wd, TRACE)
# 실크: 가변저항 · 칩 자리 테두리, 부품 이름
art.line(blk.rounded_rect(7.3, 7.3, 0.4, 3, 0, POT_Y), 0.2, SILK, closed=True)
art.line(blk.rounded_rect(5.3, 4.2, 0.2, 2, 0, IC_Y), 0.18, SILK, closed=True)
art.disc(-3.1, IC_Y - 2.9, 0.28, SILK, 10)
for s, x, y in (("R1", -5.3, -4.0), ("R2", 5.3, -4.0), ("PWR", -4.6, 4.95), ("OUT", 4.6, 4.95)):
    art.text(s, x, y, 0.85, SILK, bold=True)
# 납땜 자리: 적외선 LED 다리 넷 · 구멍 둘레
for sx in (-1, 1):
    for dx in (-1.27, 1.27):
        art.ring(sx * LED_X + dx, LEG_Y, 0.8, 0.3, PAD, 14)
art.ring(0, HOLE_Y, 2.15, 1.5, PAD)
tex = art.render(blk.tex_path(NAME))

m_pcb = blk.mat("Obstacle_PCB", PCB, 0.55, image=tex)
m_black = blk.mat("Plastic_Black", "#17181b", 0.5)
m_metal = blk.mat("Metal_Tin", "#c4c8cf", 0.3, 1.0)
m_gold = blk.mat("Metal_Gold", "#d4a72c", 0.3, 1.0)
m_brass = blk.mat("Metal_Brass", "#d9c489", 0.35, 1.0)
m_blue = blk.mat("Trimmer_Blue", "#2f7fe0", 0.4)
m_dark = blk.mat("Hole_Dark", "#0c0d0f", 0.7)
m_tan = blk.mat("Cap_Tan", "#b58a55", 0.55)
m_clear = blk.mat("IR_Clear", "#eaf3fb", 0.12, alpha=0.5)
m_smoke = blk.mat("IR_Black", "#121318", 0.2)
m_led_pwr = blk.mat("LED_Red", "#ff8787", 0.3, emit="#ff2d2d", emit_strength=1.0)
m_led_out = blk.mat("LED_Green", "#b9efc4", 0.3)

# ── 기판 (구멍 하나) ──
pcb = blk.prism("Obstacle_PCB", blk.rounded_rect(W, H, 1.0, 4), 0, T, m_pcb, [blk.circle(1.5, 16, 0, HOLE_Y)])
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
led5("Obstacle_IR_TX", -LED_X, 10.1, AXIS_Z, m_clear)
led5("Obstacle_IR_RX", LED_X, 10.1, AXIS_Z, m_smoke)

small = []
for sx in (-1, 1):
    for dx in (-1.27, 1.27):
        x = sx * LED_X + dx
        # 다리: 받침 뒤에서 뒤로 나와 아래로 꺾여 기판에 꽂힌다
        small.append(blk.box("leg", (0.5, 1.3, 0.5), (x, LEG_Y + 0.45, AXIS_Z), m_metal))
        small.append(blk.box("leg", (0.5, 0.5, AXIS_Z - T + 0.25), (x, LEG_Y, (AXIS_Z + T + 0.25) / 2), m_metal))
# 투명 LED 안의 쇠 받침(칩이 앉는 쪽 · 맞은쪽)
small.append(blk.box("anvil", (1.5, 2.6, 1.7), (-LED_X - 0.75, 12.6, AXIS_Z), m_metal))
small.append(blk.box("post", (0.6, 2.2, 1.5), (-LED_X + 1.1, 12.4, AXIS_Z), m_metal))

# ── 가변저항 3362 ──
pot = [blk.box("pot", (6.8, 6.8, 4.8), (0, POT_Y, T + 2.4), m_blue, bevel=0.4)]
pot.append(blk.cyl("pots", 2.1, 0.5, (0, POT_Y, T + 4.8 + 0.15), m_brass, seg=18))
pot.append(blk.box("potx", (3.4, 0.55, 0.2), (0, POT_Y, T + 4.8 + 0.42), m_dark))
pot.append(blk.box("poty", (0.55, 3.4, 0.2), (0, POT_Y, T + 4.8 + 0.42), m_dark))
blk.join("Obstacle_Trimmer", pot)

# ── 비교 칩 · 칩 저항 · 콘덴서 ──
small += blk.soic("U1", (0, IC_Y, T), m_black, m_metal)
small += blk.smd("R1", (-5.3, IC_Y, T), (1.3, 2.4, 0.6), m_black, m_metal, axis="y")
small += blk.smd("R2", (5.3, IC_Y, T), (1.3, 2.4, 0.6), m_black, m_metal, axis="y")
small += blk.smd("C1", (-3.7, ROW_Y, T), (2.4, 1.3, 0.9), m_tan, m_metal)
small += blk.smd("R3", (0, ROW_Y, T), (2.4, 1.3, 0.6), m_black, m_metal)
small += blk.smd("R4", (3.7, ROW_Y, T), (2.4, 1.3, 0.6), m_black, m_metal)


# ── 불 둘 (칩 LED) ──
def chip_led(name, x, y, m_lens):
    lens = blk.box(name, (2.0, 1.7, 1.0), (x, y, T + 0.5), m_lens, bevel=0.2)
    return lens, [blk.box(name + "e", (0.7, 1.55, 0.7), (x + s * 1.3, y, T + 0.35), m_metal) for s in (-1, 1)]


_, e1 = chip_led("Obstacle_LED_PWR", -4.6, HOLE_Y, m_led_pwr)
_, e2 = chip_led("Obstacle_LED_OUT", 4.6, HOLE_Y, m_led_out)
small += e1 + e2
blk.join("Obstacle_Parts", small)

# ── ㄱ자 핀 헤더 (화면에서는 그림 핀 자리에 따로 그린다) ──
blk.side_header("Obstacle", 3, 2.54, -2.54, -H / 2, T, m_black, m_gold)

if "thumb" in a:
    blk.thumbnail(a["thumb"], target=(0, 1.5, 3), dist=78, elev=36, azim=-38)
    blk.thumbnail(a["thumb"].replace(".png", "-top.png"), target=(0, 1.5, 0), dist=95, elev=89.9, azim=0)
blk.export_glb(NAME, a.get("out"))
