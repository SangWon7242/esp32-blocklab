"""
수위 센서 → public/blocklab/models/water_level_sensor.glb

배선 그림(scripts/wiring/parts.mjs sensor3 "water")의 판 76 × 110 에 맞춘 빨간 기판:
핀 쪽 끝에 트랜지스터 · 저항 · 전원 불, 반대쪽 60% 는 물에 잠그는 은빛 줄무늬(굵은 전원 줄과 가는 감지 줄이 번갈아 열 줄).
(실물은 20 × 62mm 쯤으로 더 길쭉하지만, 그림의 핀 셋 간격에 맞춰 폭을 그림 비율로 넓혔다.)

치수(mm): 기판 26 × 37.63 × 1.6 (그림 76 × 110 → 2.923 px/mm), 가운데가 원점, 핀 쪽 가장자리가 −y (y = −18.815).
  - 핀 이름 자리(비워 둔 띠): 핀 쪽 가장자리에서 2.74 ~ 6.16 (y −16.08 ~ −12.66)
  - 줄무늬(Water_Traces): x −10.35 ~ 10.35 에 2.3 간격 열 줄, 굵은 줄 폭 1.5 (y −1.8 ~ 17.4) · 가는 줄 폭 0.9 (y −3.6 ~ 16.6), 두께 0.07
    잠기는 구역: x ±11.1, y −3.6 ~ 17.4 (가운데 (0, 6.9))
  - 트랜지스터 SOT-23: (0.6, −9.2) · 저항: (−4.4, −9.2) · 전원 불 Water_LED_PWR: (5.2, −9.2)
  - 구멍 둘: (±10.4, −8.6), 지름 3
  - 가장 높은 곳: 트랜지스터 윗면 z = 2.7
  - 핀 헤더(Water_Header · Water_Pin1~3, ㄱ자 3핀)는 화면에서는 빼고 그림 핀 자리에 따로 그린다
"""
import os
import sys

sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import blk  # noqa: E402

W, H, T = 26.0, 37.63, 1.6
NAME = "water_level_sensor"
a = blk.args()
blk.reset()

PCB, TRACE, SILK, PAD = "#b9262a", "#d9494c", "#f1f3f5", "#c9ced6"
HY = H / 2
XS = [-10.35 + 2.3 * k for k in range(10)]

# ── 텍스처: 기판 윗면 ──
art = blk.Art(-W / 2, -HY, W, H, 12, PCB)
# 굵은 줄(전원)은 아래에서, 가는 줄(감지)은 그보다 아래에서 가로 줄로 묶여 부품으로 간다
art.line([(XS[1], -1.8), (XS[1], -2.6), (XS[9], -2.6), (XS[9], -1.8)], 0.5, TRACE)
art.line([(XS[0], -3.6), (XS[0], -4.5), (XS[8], -4.5), (XS[8], -3.6)], 0.5, TRACE)
for k in (3, 5, 7):
    art.line([(XS[k], -1.8), (XS[k], -2.6)], 0.5, TRACE)
for k in (2, 4, 6):
    art.line([(XS[k], -3.6), (XS[k], -4.5)], 0.5, TRACE)
# 묶음 줄 → 저항 → 트랜지스터 → 불 → 묶음 줄 (글자 자리는 피해서)
for pts in (
    [(-7.3, -4.5), (-7.3, -9.2), (-5.6, -9.2)],
    [(-3.2, -9.2), (-0.9, -9.2)],
    [(0.6, -8.2), (0.6, -7.5)],
    [(1.6, -10.2), (2.6, -10.2), (2.6, -9.2), (4.0, -9.2)],
    [(6.4, -9.2), (7.3, -9.2), (7.3, -2.6)],
):
    art.line(pts, 0.5, TRACE)
art.disc(0.6, -7.4, 0.45, PAD, 12)
for sx in (-1, 1):
    art.ring(sx * 10.4, -8.6, 2.2, 1.5, PAD)
art.text("Water Sensor", 0, -5.9, 1.25, SILK, bold=True)
for s_, x, y in (("R1", -4.4, -11.4), ("T1", 0.6, -11.6), ("PWR", 5.2, -11.4)):
    art.text(s_, x, y, 0.95, SILK, bold=True)
tex = art.render(blk.tex_path(NAME))

m_pcb = blk.mat("Water_PCB", PCB, 0.55, image=tex)
m_black = blk.mat("Plastic_Black", "#17181b", 0.5)
m_metal = blk.mat("Metal_Tin", "#c4c8cf", 0.3, 1.0)
# 주석 도금 줄: 방 안 빛에서 밝은 은빛으로 보이게 금속감을 조금 낮춘다
m_hasl = blk.mat("Tin_HASL", "#e6e9ed", 0.4, 0.6)
m_gold = blk.mat("Metal_Gold", "#d4a72c", 0.3, 1.0)
m_led = blk.mat("LED_Red", "#f2b8b8", 0.3, emit="#ff2d2d", emit_strength=0.5)

# ── 기판 (구멍 둘) ──
holes = [blk.circle(1.5, 14, sx * 10.4, -8.6) for sx in (-1, 1)]
pcb = blk.prism("Water_PCB", blk.rounded_rect(W, H, 1.5, 4), 0, T, m_pcb, holes)
blk.plane_uv(pcb, art, only_up=True)

# ── 은빛 줄무늬: 굵은 줄(전원) · 가는 줄(감지) 번갈아 ──
strips = []
for k, x in enumerate(XS):
    wide = k % 2 == 1
    w, y0, y1 = (1.5, -1.8, 17.4) if wide else (0.9, -3.6, 16.6)
    strips.append(blk.prism("s", blk.rounded_rect(w, y1 - y0, w / 2 - 0.02, 3, x, (y0 + y1) / 2), T, T + 0.07, m_hasl))
blk.join("Water_Traces", strips)

# ── 전원 불 · 트랜지스터(SOT-23) · 저항 ──
blk.box("Water_LED_PWR", (2.0, 1.25, 0.8), (5.2, -9.2, T + 0.4), m_led, bevel=0.15)
small = [blk.box("le", (0.5, 1.25, 0.6), (5.2 + s * 1.2, -9.2, T + 0.3), m_metal) for s in (-1, 1)]
small.append(blk.box("Q1", (2.9, 1.3, 1.0), (0.6, -9.2, T + 0.6), m_black, bevel=0.1))
for lx, ly in ((0.6 - 0.95, -9.2 - 1.0), (0.6 + 0.95, -9.2 - 1.0), (0.6, -9.2 + 1.0)):
    small.append(blk.box("ql", (0.45, 0.8, 0.4), (lx, ly, T + 0.2), m_metal))
small += blk.smd("R1", (-4.4, -9.2, T), (2.0, 1.25, 0.55), m_black, m_metal)
blk.join("Water_Parts", small)

# ── 핀 헤더: ㄱ자 3핀 (화면에서는 그림 핀 자리에 따로 그린다) ──
blk.side_header("Water", 3, 2.54, -2.54, -HY, T, m_black, m_gold)

if "thumb" in a:
    blk.thumbnail(a["thumb"], target=(0, 0, 2), dist=100, elev=40, azim=-28)
    blk.thumbnail(a["thumb"].replace(".png", "-top.png"), target=(0, 0, 0), dist=110, elev=89.9, azim=0)
blk.export_glb(NAME, a.get("out"))
