"""
토양 수분 센서 → public/blocklab/models/soil_moisture_sensor.glb

배선 그림(scripts/wiring/parts.mjs sensor3 "soil")의 판 76 × 110 에 맞춘 한 장짜리 빨간 기판:
핀 쪽 끝에 비교기(LM393) · 파란 가변저항 · 불 둘, 반대쪽 끝은 기판을 두 갈래로 파낸 금빛 탐침(흙에 꽂는 쪽).
(실물은 포크 탐침 YL-69 20 × 60mm 와 비교기 판 YL-38 이 따로지만, 그림이 판 하나에 핀 셋이라 한 장으로 합치고 폭을 그림 비율로 넓혔다.)

치수(mm): 기판 26 × 37.63 × 1.6 (그림 76 × 110 → 2.923 px/mm), 가운데가 원점, 핀 쪽 가장자리가 −y (y = −18.815).
  - 핀 이름 자리(비워 둔 띠): 핀 쪽 가장자리에서 2.74 ~ 6.16 (y −16.08 ~ −12.66)
  - 가변저항(3362 꼴 6.8 × 6.8 × 4.8): 가운데 (−7.6, −7.8), 나사 윗면 z = 7.1 (가장 높은 곳)
  - LM393 (SOIC-8): 가운데 (2.2, −7.8)
  - 전원 불 Soil_LED_PWR (9.6, −5.4) · 감지 불 Soil_LED_DO (9.6, −10.2), 칩 LED 2.0 × 1.25 × 0.8
  - 탐침 두 갈래: 폭 9 (x ±4 ~ ±13), 갈래 사이 홈 폭 8 (뿌리는 (0, 2) 가운데 반지름 4 의 반원), 끝은 (±8.5, 18.815) 로 뾰족
    금도금 면(Soil_Prongs): x ±4.6 ~ ±12.4, y 1 ~ 17.9
  - 핀 헤더(Soil_Header · Soil_Pin1~3, ㄱ자 3핀)는 화면에서는 빼고 그림 핀 자리에 따로 그린다
"""
import math
import os
import sys

sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import blk  # noqa: E402

W, H, T = 26.0, 37.63, 1.6
NAME = "soil_moisture_sensor"
a = blk.args()
blk.reset()

PCB, TRACE, SILK, PAD = "#b9262a", "#d9494c", "#f1f3f5", "#c9ced6"
HY = H / 2
TIP_Y0 = 14.2  # 여기서부터 뾰족해진다
SLOT = (0.0, 2.0, 4.0)  # 갈래 사이 홈 뿌리: 가운데 x, y, 반지름

# ── 텍스처: 기판 윗면 ──
art = blk.Art(-W / 2, -HY, W, H, 12, PCB)
for pts in (
    [(8.5, 1.4), (8.5, -1.8), (4.6, -3.4), (3.5, -4.8)],
    [(-8.5, 1.4), (-8.5, -2.4), (-1.2, -2.4), (0.9, -4.8)],
    [(-4.2, -7.8), (-0.4, -7.8)],
    [(4.8, -5.6), (6.6, -5.6)],
    [(4.8, -10.0), (6.6, -10.0)],
    [(2.2, -10.9), (2.2, -12.2), (-2.6, -12.2)],
):
    art.line(pts, 0.55, TRACE)
# 가변저항 · 칩 자리 테두리 · 글자
art.line(blk.rounded_rect(7.6, 7.6, 0.5, 3, -7.6, -7.8), 0.22, SILK, closed=True)
for s, x, y, sz in (("PWR", 9.6, -3.7, 1.0), ("DO", 9.6, -11.9, 1.0)):
    art.text(s, x, y, sz, SILK, bold=True)
art.disc(-0.6, -10.6, 0.3, SILK, 10)
tex = art.render(blk.tex_path(NAME))

m_pcb = blk.mat("Soil_PCB", PCB, 0.55, image=tex)
m_black = blk.mat("Plastic_Black", "#17181b", 0.5)
m_metal = blk.mat("Metal_Tin", "#c4c8cf", 0.3, 1.0)
m_gold = blk.mat("Metal_Gold", "#d4a72c", 0.3, 1.0)
# 금도금 면: 방 안 빛에서 누렇게 밝아 보이게 금속감을 조금 낮춘다 (완전 금속이면 화면에서 어두운 갈색으로 보인다)
m_enig = blk.mat("Gold_ENIG", "#f2c443", 0.42, 0.55)
m_blue = blk.mat("Trimmer_Blue", "#2f7fe0", 0.45)
m_brass = blk.mat("Trimmer_Screw", "#e9dfc8", 0.4)
m_cap = blk.mat("Cap_Tan", "#b08a5c", 0.6)
m_led_pwr = blk.mat("LED_Red", "#f2b8b8", 0.3, emit="#ff2d2d", emit_strength=0.5)
m_led_do = blk.mat("LED_Green", "#8fe3a0", 0.3)


def arc(cx, cy, r, a0, a1, n):
    return [(cx + r * math.cos(math.radians(a0 + (a1 - a0) * k / n)), cy + r * math.sin(math.radians(a0 + (a1 - a0) * k / n))) for k in range(n + 1)]


def prong(sx, inset):
    """한쪽 갈래의 꼴(반시계). sx: −1 왼쪽 · 1 오른쪽, inset: 가장자리에서 들여 넣기"""
    x0, x1, xc = 4.0 + inset, 13.0 - inset, 8.5
    pts = [(x0, 1.0), (x1, 1.0), (x1, TIP_Y0 - inset * 0.4), (xc, HY - inset * 1.5), (x0, TIP_Y0 - inset * 0.4)]
    return pts if sx > 0 else [(-x, y) for x, y in reversed(pts)]


# ── 기판: 아래는 둥근 모서리, 위는 두 갈래 (홈 뿌리는 반원) ──
R = 1.5
outline = arc(-W / 2 + R, -HY + R, R, 180, 270, 4) + arc(W / 2 - R, -HY + R, R, 270, 360, 4)
outline += [(13.0, TIP_Y0), (8.5, HY), (4.0, TIP_Y0)]
outline += arc(SLOT[0], SLOT[1], SLOT[2], 0, -180, 10)
outline += [(-4.0, TIP_Y0), (-8.5, HY), (-13.0, TIP_Y0)]
pcb = blk.prism("Soil_PCB", outline, 0, T, m_pcb)
blk.plane_uv(pcb, art, only_up=True)

# ── 금도금 탐침 면 (기판 윗면 바로 위의 얇은 판) ──
blk.join("Soil_Prongs", [blk.prism("pr", prong(sx, 0.6), T, T + 0.07, m_enig) for sx in (-1, 1)])

# ── 파란 가변저항 ──
blk.join("Soil_Trimmer", blk.trimmer("tr", (-7.6, -7.8, T), m_blue, m_brass))

# ── LM393 · 불 둘 · 저항 · 콘덴서 ──
small = blk.soic("U1", (2.2, -7.8, T), m_black, m_metal)
led_pwr = blk.box("Soil_LED_PWR", (2.0, 1.25, 0.8), (9.6, -5.4, T + 0.4), m_led_pwr, bevel=0.15)
led_do = blk.box("Soil_LED_DO", (2.0, 1.25, 0.8), (9.6, -10.2, T + 0.4), m_led_do, bevel=0.15)
for ly in (-5.4, -10.2):
    small += [blk.box("le", (0.5, 1.25, 0.6), (9.6 + s * 1.2, ly, T + 0.3), m_metal) for s in (-1, 1)]
small += blk.smd("R1", (6.7, -5.6, T), (1.25, 2.0, 0.55), m_black, m_metal, axis="y")
small += blk.smd("R2", (6.7, -10.0, T), (1.25, 2.0, 0.55), m_black, m_metal, axis="y")
small += blk.smd("C1", (-2.2, -4.3, T), (2.0, 1.25, 0.9), m_cap, m_metal)
blk.join("Soil_Parts", small)

# ── 핀 헤더: ㄱ자 3핀 (화면에서는 그림 핀 자리에 따로 그린다) ──
blk.side_header("Soil", 3, 2.54, -2.54, -HY, T, m_black, m_gold)

if "thumb" in a:
    blk.thumbnail(a["thumb"], target=(0, 0, 2), dist=100, elev=40, azim=-28)
    blk.thumbnail(a["thumb"].replace(".png", "-top.png"), target=(0, 0, 0), dist=110, elev=89.9, azim=0)
blk.export_glb(NAME, a.get("out"))
