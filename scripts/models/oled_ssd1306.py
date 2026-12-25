"""
0.96인치 SSD1306 OLED 모듈 (I2C · 4핀) → public/blocklab/models/oled_ssd1306.glb

배선 그림(scripts/wiring/parts.mjs oled)의 판 108 × 112 와 같은 비율 — 실물(27.3 × 27.8mm)과 거의 같다.

치수(mm): 기판 27.3 × 28.3 × 1.6 (그림 108 × 112 → 3.956 px/mm), 가운데가 원점, 핀 쪽 가장자리가 −y (y = −14.15).
  - 구멍 넷 Ø2.2: (±11.4, −11.9) · (±11.4, 12.2)
  - 유리판(OLED_Glass) 26.7 × 19.3 × 1.45: y −8.3 ~ 11.0, 윗면 z = 3.05
  - 빛나는 화면(OLED_Screen) 21.74 × 10.86 (128 × 64 점): 가운데 (0, −0.77), y −6.2 ~ 4.66, 윗면 z = 3.07
    — 화면 글자는 parts.tsx OledScreen 이 이 자리에 따로 그린다 (실물처럼 핀이 위일 때 바로 읽힌다)
  - 유리 아래쪽(핀 반대쪽)의 구동 칩 띠 · 기판 끝으로 넘어가는 갈색 필름선(OLED_Flex)
  - 핀 이름 자리(비워 둔 띠): 핀 쪽 가장자리에서 2.0 ~ 5.5 (y −12.1 ~ −8.6)
  - 핀 헤더(OLED_Header · OLED_Pin1~4)는 화면에서는 빼고 그림 핀 자리에 따로 그린다
"""
import os
import sys

sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import blk  # noqa: E402

W, H, T = 27.3, 28.3, 1.6
NAME = "oled_ssd1306"
a = blk.args()
blk.reset()

m_pcb = blk.mat("OLED_PCB", "#1d4fc4", 0.55)
m_pad = blk.mat("Pad_Tin", "#d5d9df", 0.35, 0.6)
m_glass = blk.mat("OLED_Glass", "#0a0c10", 0.08)
m_screen = blk.mat("OLED_Screen", "#030a1c", 0.12)
m_frame = blk.mat("OLED_Frame", "#1b1e24", 0.3)
m_chip = blk.mat("OLED_Driver", "#3a3324", 0.3, 0.4)
m_flex = blk.mat("OLED_Flex", "#b5651d", 0.45)
m_flex_line = blk.mat("OLED_FlexLine", "#d99a4e", 0.4, 0.3)
m_black = blk.mat("Plastic_Black", "#17181b", 0.5)
m_gold = blk.mat("Metal_Gold", "#d4a72c", 0.3, 1.0)
m_silk = blk.mat("Silk_White", "#eef0f2", 0.6)

HOLES = [(sx * 11.4, y) for sx in (-1, 1) for y in (-11.9, 12.2)]

# ── 기판 (구멍 넷 · 구멍 둘레 은빛 고리) ──
blk.prism("OLED_PCB", blk.rounded_rect(W, H, 1.2, 4), 0, T, m_pcb, [blk.circle(1.1, 14, x, y) for x, y in HOLES])
rings = [blk.prism("r", blk.circle(1.75, 16, x, y), T, T + 0.05, m_pad, [blk.circle(1.1, 14, x, y)]) for x, y in HOLES]
# 유리 자리 실크 테두리(모서리 ㄱ자 넷)
GX, GY0, GY1 = 13.35, -8.3, 11.0
for sx in (-1, 1):
    for gy, sy in ((GY0, 1), (GY1, -1)):
        rings.append(blk.box("s", (1.6, 0.16, 0.05), (sx * (GX - 0.65), gy - sy * 0.22, T + 0.025), m_silk))
blk.join("OLED_Marks", rings)

# ── 유리판: 검은 유리 + 안쪽 테두리 + 구동 칩 띠 ──
GZ = 1.45
SW, SH, SY = 21.74, 10.86, -0.77  # 빛나는 화면 크기 · 가운데 y
glass = blk.box("OLED_Glass", (2 * GX, GY1 - GY0, GZ), (0, (GY0 + GY1) / 2, T + GZ / 2), m_glass, bevel=0.12)
extra = [
    # 화면 둘레의 옅은 테두리 (유리 안의 은빛 배선 자리)
    blk.prism("f", blk.rounded_rect(23.3, 12.4, 0.4, 3, 0, SY), T + GZ, T + GZ + 0.012, m_frame, [blk.rounded_rect(21.9, 11.0, 0.2, 2, 0, SY)]),
    # 유리에 붙은 구동 칩(COG)
    blk.box("c", (15.5, 0.9, 0.012), (0, 7.5, T + GZ + 0.006), m_chip),
]
blk.join("OLED_Glass", [glass] + extra)

# ── 빛나는 화면 자리 (화면 글자는 앱이 그 위에 그린다) ──
blk.box("OLED_Screen", (SW, SH, 0.02), (0, SY, T + GZ + 0.012), m_screen)

# ── 필름선: 유리 끝에서 기판 끝을 넘어 뒷면으로 ──
FW = 12.0
flex = [
    blk.box("OLED_Flex", (FW, H / 2 - GY1 + 0.3, 0.14), (0, (GY1 + H / 2 + 0.3) / 2, T + 0.5), m_flex),
    blk.box("fl", (FW, 0.14, T + 0.6), (0, H / 2 + 0.3, (T + 0.5) / 2 - 0.05), m_flex),
    blk.box("fs", (FW * 1.1, 0.5, 0.5), (0, GY1 + 0.15, T + 0.35), m_glass),
]
for k in range(-4, 5):
    flex.append(blk.box("fc", (0.35, H / 2 - GY1, 0.02), (k * 1.2, (GY1 + H / 2) / 2 + 0.1, T + 0.58), m_flex_line))
blk.join("OLED_Flex", flex)

# ── 핀 헤더 (화면에서는 그림 핀 자리에 따로 그린다) ──
blk.header_pins("OLED", 4, 2.54, -3.81, -12.55, T, m_black, m_gold)

if "thumb" in a:
    blk.thumbnail(a["thumb"], target=(0, 0, 2), dist=80, elev=42, azim=-30)
    blk.thumbnail(a["thumb"].replace(".png", "-top.png"), target=(0, 0, 0), dist=95, elev=89.9, azim=0)
blk.export_glb(NAME, a.get("out"))
