"""
1채널 5V 릴레이 모듈 → public/blocklab/models/relay_module.glb

배선 그림(scripts/wiring/parts.mjs relay)의 판 110 × 80 에 맞춘 모양이다: 한쪽 긴 변에 입력 핀 셋, 반대쪽 긴 변에 나사 단자.
(실물 1채널 모듈은 17 × 43mm 쯤으로 핀 · 단자가 짧은 변에 있지만, 그림의 핀 · 단자 자리에 선이 닿아야 해서 판 비율은 그림을 따른다.)

치수(mm): 기판 48 × 34.9 × 1.6 (그림 110 × 80 → 2.292 px/mm), 가운데가 원점, 핀 쪽 가장자리가 −y.
  - 릴레이 통 SRD-05VDC-SL-C: 19 × 15.5 × 15.3 (데이터시트), 가운데 (0, −2.15)
  - 나사 단자 3칸: 칸 간격 6.545 (그림의 COM · NO 자리 = 첫 칸 · 셋째 칸: x = 2.18 · 15.27), 몸통 19.6 × 7.6 × 10, y 9.7 ~ 17.3
  - 신호 불(Relay_LED_IN): (16.8, −7.85) — parts.tsx RelayLamp 자리. 전원 불(Relay_LED_PWR): (16.8, −1.6)
  - 다이오드 1N4007(축 방향) · 트랜지스터 S8050(TO-92) · 칩 저항 둘은 릴레이 통 왼쪽
  - 입력 핀 헤더(Relay_Header · Relay_Pin1~3)는 화면에서는 빼고 그림 핀 자리에 따로 그린다
"""
import os
import sys

sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import blk  # noqa: E402

W, H, T = 48.0, 34.9, 1.6
NAME = "relay_module"
a = blk.args()
blk.reset()

# ── 텍스처: 기판 윗면(−24 ~ 24) + 릴레이 통 윗면 글자(26 ~ 45) ──
PCB, TRACE, SILK, PAD = "#1759b0", "#2c74cf", "#f1f3f5", "#c9ced6"
CASE = "#1f66d1"
art = blk.Art(-W / 2, -H / 2, 71.0, H, 11, PCB)
LX = 35.5  # 릴레이 글자 구역의 가운데 x
# 배선 무늬: 단자 → 릴레이, 핀 → 트랜지스터 · 불
for pts, wd in (
    ([(2.18, 13.5), (2.18, 7.5), (-4, 7.5), (-4, 5)], 2.2),
    ([(15.27, 13.5), (15.27, 8.2), (7, 8.2), (7, 5)], 2.2),
    ([(8.73, 13.5), (8.73, 9.8)], 2.2),
    ([(-13.09, -15.8), (-13.09, -9), (-17, -6)], 0.9),
    ([(-4.36, -15.8), (-4.36, -11.2), (12, -11.2), (16.8, -9.6)], 0.9),
    ([(4.36, -15.8), (4.36, -12.6), (-10.5, -12.6), (-14.5, -9.5), (-14.5, -2)], 0.9),
    ([(16.8, -6), (16.8, -3.4)], 0.9),
    ([(16.8, 0.2), (16.8, 5), (21, 8)], 0.9),
    ([(-17, 2), (-17, 6.5), (-12, 9)], 0.9),
):
    art.line(pts, wd, TRACE)
# 릴레이 자리 테두리 · 부품 이름
art.line(blk.rounded_rect(19.8, 16.3, 0.6, 3, 0, -2.15), 0.3, SILK, closed=True)
for s, x, y in (("K1", -11.4, 6.6), ("D1", -20.3, 4.4), ("Q1", -20.3, -9.3), ("R1", -11.6, -1.0), ("R2", 21.6, -4.6), ("R3", 21.6, 1.6), ("PWR", 12.6, -1.6), ("IN", 12.9, -7.85)):
    art.text(s, x, y, 1.5, SILK, bold=True)
art.text("RELAY 5V", -9.4, 13.4, 1.9, SILK, bold=True)
# 납땜 자리: 핀 셋 · 구멍 둘레
for x in (-13.09, -4.36, 4.36):
    art.ring(x, -15.8, 1.25, 0.45, PAD)
for sx in (-1, 1):
    for sy in (-1, 1):
        art.ring(sx * 21, sy * 14.45, 2.3, 1.5, PAD)
# 릴레이 통 윗면
art.rect(LX, 0, 20.5, 17, CASE)
art.text("SRD-05VDC-SL-C", LX, 3.4, 1.45, SILK, bold=True)
art.text("10A 250VAC  10A 125VAC", LX, 0.4, 0.95, SILK)
art.text("10A  30VDC  10A  28VDC", LX, -1.6, 0.95, SILK)
art.line([(LX - 8, 5.6), (LX + 8, 5.6)], 0.18, SILK)
art.text("5V  COIL", LX, -4.6, 1.1, SILK, bold=True)
tex = art.render(blk.tex_path(NAME))

m_pcb = blk.mat("Relay_PCB", PCB, 0.55, image=tex)
m_case = blk.mat("Relay_Case", CASE, 0.35, image=tex)
m_black = blk.mat("Plastic_Black", "#17181b", 0.5)
m_metal = blk.mat("Metal_Tin", "#c4c8cf", 0.3, 1.0)
m_gold = blk.mat("Metal_Gold", "#d4a72c", 0.3, 1.0)
m_green = blk.mat("Terminal_Green", "#2f9e44", 0.45)
m_dark = blk.mat("Hole_Dark", "#0c0d0f", 0.7)
m_led_in = blk.mat("LED_Red", "#f2b8b8", 0.3)
m_led_pwr = blk.mat("LED_Green", "#8fe3a0", 0.3, emit="#2fdd5a", emit_strength=0.6)
m_white = blk.mat("Silk_White", "#eef0f2", 0.6)

# ── 기판 (구멍 넷) ──
holes = [blk.circle(1.5, 14, sx * 21, sy * 14.45) for sx in (-1, 1) for sy in (-1, 1)]
pcb = blk.prism("Relay_PCB", blk.rounded_rect(W, H, 1.6, 4), 0, T, m_pcb, holes)
blk.plane_uv(pcb, art, only_up=True)

# ── 릴레이 통 ──
CX, CY = 0.0, -2.15
base = blk.box("b", (18.6, 15.1, 0.9), (CX, CY, T + 0.45), m_black)
case = blk.box("Relay_Case", (19.0, 15.5, 14.5), (CX, CY, T + 0.8 + 7.25), m_case, bevel=0.7, seg=2)
blk.plane_uv(case, art, only_up=True, blank=(LX - 9.9, -8.2), offset=(LX - CX, -CY))
nib = blk.cyl("n", 0.9, 0.25, (CX - 7.3, CY + 5.6, T + 15.3 + 0.1), m_case, seg=12)
blk.plane_uv(nib, art, blank=(LX - 9.9, -8.2), only_up=True, offset=(LX - 9.9 - (CX - 7.3), -8.2 - (CY + 5.6)))
for d in nib.data.uv_layers[0].data:
    d.uv = ((LX - 9.9 - art.x0) / art.w, (-8.2 - art.y0) / art.h)
blk.join("Relay_Body", [case, base, nib])

# ── 나사 단자 3칸 ──
TX, PITCH, TY0, TY1 = 8.727, 6.545, 9.7, 17.3
prof = [(TY0, T), (TY1, T), (TY1, T + 10), (TY0 + 2.6, T + 10), (TY0, T + 6.8)]
parts = [blk.prism_x("t", prof, TX - 1.5 * PITCH, TX + 1.5 * PITCH, m_green)]
for k in (-1, 0, 1):
    x = TX + k * PITCH
    parts.append(blk.cyl("tr", 2.25, 0.3, (x, TY0 + 5.0, T + 10 + 0.02), m_dark, seg=16))
    parts.append(blk.cyl("ts", 1.85, 0.5, (x, TY0 + 5.0, T + 10 + 0.2), m_metal, seg=16))
    parts.append(blk.box("tl", (3.2, 0.55, 0.3), (x, TY0 + 5.0, T + 10 + 0.46), m_dark))
    # 선이 들어가는 네모 구멍(바깥쪽 면) · 안의 쇠 집게
    parts.append(blk.box("th", (4.2, 0.3, 4.2), (x, TY1 + 0.02, T + 3.3), m_dark))
    parts.append(blk.box("tc", (3.4, 0.3, 1.0), (x, TY1 + 0.1, T + 1.9), m_metal))
    if k < 1:
        parts.append(blk.box("tg", (0.25, 7.62, 10.02), (x + PITCH / 2, (TY0 + TY1) / 2 + 0.02, T + 5.0), m_dark))
blk.join("Relay_Terminal", parts)

# ── 불 둘 (칩 LED) + 저항 ──
def chip_led(name, x, y, m_lens):
    lens = blk.box(name, (2.0, 1.7, 1.0), (x, y, T + 0.5), m_lens, bevel=0.2)
    ends = [blk.box(name + "e", (0.7, 1.7, 0.7), (x + s * 1.3, y, T + 0.35), m_metal) for s in (-1, 1)]
    return lens, ends

led_in, e1 = chip_led("Relay_LED_IN", 16.8, -7.85, m_led_in)
led_pwr, e2 = chip_led("Relay_LED_PWR", 16.8, -1.6, m_led_pwr)
small = e1 + e2
small += blk.smd("R2", (21.4, -7.2, T), (1.7, 3.2, 0.6), m_black, m_metal, axis="y")
small += blk.smd("R3", (21.4, -1.0, T), (1.7, 3.2, 0.6), m_black, m_metal, axis="y")
small += blk.smd("R1", (-11.6, -3.6, T), (1.7, 3.2, 0.6), m_black, m_metal, axis="y")

# ── 다이오드 1N4007 (축 방향, 지름 2.7 · 길이 5.2) ──
DX, DY = -17.0, 4.2
small.append(blk.cyl("D1", 1.35, 5.2, (DX, DY, T + 1.6), m_black, axis="y", seg=12))
small.append(blk.cyl("D1b", 1.4, 0.9, (DX, DY + 1.8, T + 1.6), m_white, axis="y", seg=12))
for s in (-1, 1):
    small.append(blk.box("D1l", (0.6, 2.2, 0.6), (DX, DY + s * 3.6, T + 1.6), m_metal))
    small.append(blk.box("D1v", (0.6, 0.6, 1.9), (DX, DY + s * 4.6, T + 0.95), m_metal))

# ── 트랜지스터 S8050 (TO-92: 지름 4.6 반원 기둥, 높이 4.6, 다리 셋) ──
QX, QY = -17.0, -5.6
import math  # noqa: E402
d_shape = [(QX + 2.3 * math.cos(math.radians(t)), QY + 2.3 * math.sin(math.radians(t))) for t in range(-50, 231, 28)]
small.append(blk.prism("Q1", d_shape, T + 1.8, T + 6.4, m_black))
for k in (-1, 0, 1):
    small.append(blk.box("Q1l", (0.45, 0.45, 2.0), (QX + k * 1.27, QY - 0.3, T + 0.9), m_metal))
blk.join("Relay_Parts", small)

# ── 입력 핀 헤더 (화면에서는 그림 핀 자리에 따로 그린다) ──
blk.header_pins("Relay", 3, 2.54, -4.36 - 2.54, -15.9, T, m_black, m_gold)

if "thumb" in a:
    blk.thumbnail(a["thumb"], target=(0, 0, 5), dist=105, elev=38, azim=-32)
    blk.thumbnail(a["thumb"].replace(".png", "-top.png"), target=(0, 0, 0), dist=120, elev=89.9, azim=0, size=(900, 700))
blk.export_glb(NAME, a.get("out"))
