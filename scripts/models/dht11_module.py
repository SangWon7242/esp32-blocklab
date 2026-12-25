"""
온습도 센서 DHT11 모듈 → public/blocklab/models/dht11_module.glb

배선 그림(scripts/wiring/parts.mjs sensor3 "dht")의 판 76 × 70 에 맞춘 모양이다: 한쪽 변에 핀 셋(화면이 그림 자리에 따로 그린다).
(실물 모듈은 기판이 더 좁고 길지만, 그림의 핀 셋(간격 20px)이 한 변에 들어가야 해서 판 비율은 그림을 따른다.)

치수(mm): 기판 29 × 26.7 × 1.6 (그림 76 × 70 → 2.62 px/mm), 가운데가 원점, 핀 쪽 가장자리가 −y (y = −13.35).
  - DHT11 몸통(하늘색 창살 상자): 15.5 × 12 × 5.5 (데이터시트), 가운데 (0, 2.5), 윗면 z = 7.1. 다리 넷은 핀 쪽(−y)으로
  - 전원 불(DHT_LED_PWR): (−11.2, 3.6). 풀업 저항 R1(10kΩ): (−11.2, −1.4). 콘덴서 C1: (11.2, 1.0)
  - 구멍(지름 2.8): (0, 11.1)
  - 핀 이름 자리(화면이 쓴다): y = −10.3 ~ −6.5 는 비워 둔다
  - 핀 헤더(DHT_Header · DHT_Pin1~3)는 화면에서는 빼고 그림 핀 자리에 따로 그린다
"""
import os
import sys

sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import blk  # noqa: E402

W, H, T = 29.0, 26.7, 1.6
NAME = "dht11_module"
BX, BY = 0.0, 2.5  # DHT11 몸통 가운데
a = blk.args()
blk.reset()

# ── 텍스처: 기판 윗면(−14.5 ~ 14.5) + DHT11 윗면 창살(가운데 x = 25) ──
PCB, TRACE, SILK, PAD = "#1864ab", "#2c7fd0", "#f1f3f5", "#c9ced6"
BODY, SLOT, EDGE = "#4dabf7", "#17558f", "#74c0fc"
GX = 25.0
art = blk.Art(-W / 2, -H / 2, 48.5, H, 12, PCB)
PINX = (-7.63, 0.0, 7.63)  # 그림 핀 자리 (20px 간격)
for pts, wd in (
    ([(PINX[0], -11.8), (PINX[0], -10.6), (-12.4, -7.0), (-12.4, -3.4)], 0.7),
    ([(PINX[1], -11.8), (PINX[1], -5.6), (-1.27, -5.6)], 0.7),
    ([(PINX[2], -11.8), (PINX[2], -9.4), (3.81, -6.4), (3.81, -5.6)], 0.7),
    ([(-11.2, 0.4), (-11.2, 1.9)], 0.7),
    ([(-11.2, 5.2), (-11.2, 8.0), (-8.4, 10.2)], 0.7),
    ([(11.2, 3.0), (11.2, 8.0), (8.4, 10.2)], 0.7),
    ([(11.2, -1.0), (11.2, -4.2), (3.81, -5.6)], 0.7),
):
    art.line(pts, wd, TRACE)
# 몸통 자리 테두리 · 다리 납땜 자리 · 글자
art.line(blk.rounded_rect(16.3, 12.8, 0.5, 3, BX, BY), 0.25, SILK, closed=True)
for k in range(4):
    art.rect(BX + (k - 1.5) * 2.54, BY - 6.0 - 1.6, 1.3, 1.9, PAD, r=0.3)
for x in PINX:
    art.ring(x, -11.8, 1.1, 0.42, PAD)
art.ring(0, 11.1, 2.0, 1.4, PAD)
art.text("DHT11", -9.6, 11.0, 1.35, SILK, bold=True)
art.text("R1", -11.2, -4.4, 1.05, SILK, bold=True)
art.text("PWR", -11.2, 6.3, 0.95, SILK, bold=True)
art.text("C1", 11.2, 3.9, 1.05, SILK, bold=True)
art.text("TEMP", 9.6, 11.6, 1.0, SILK, bold=True)
art.text("HUMI", 9.6, 10.0, 1.0, SILK, bold=True)
# DHT11 윗면: 하늘색 바탕 + 네모 창살(4줄 × 7칸), 한 모서리는 칸 대신 둥근 점
art.rect(GX, 0, 17.5, 14.0, BODY)
art.line(blk.rounded_rect(14.3, 10.8, 0.9, 3, GX, 0), 0.22, EDGE, closed=True)
for row in range(4):
    for col in range(7):
        x, y = GX + (col - 3) * 1.9, (1.5 - row) * 2.35
        if row == 0 and col == 0:
            art.disc(x, y, 0.55, SLOT, 14)
        else:
            art.rect(x, y, 1.15, 1.6, SLOT, r=0.3)
tex = art.render(blk.tex_path(NAME))

m_pcb = blk.mat("DHT_PCB", PCB, 0.55, image=tex)
m_body = blk.mat("DHT_Body", BODY, 0.42, image=tex)
m_black = blk.mat("Plastic_Black", "#17181b", 0.5)
m_metal = blk.mat("Metal_Tin", "#c4c8cf", 0.3, 1.0)
m_gold = blk.mat("Metal_Gold", "#d4a72c", 0.3, 1.0)
m_tan = blk.mat("Cap_Tan", "#c9a06a", 0.5)
m_led = blk.mat("LED_Red", "#ff8787", 0.3, emit="#ff2d2d", emit_strength=0.8)

# ── 기판 (구멍 하나) ──
pcb = blk.prism("DHT_PCB", blk.rounded_rect(W, H, 1.4, 4), 0, T, m_pcb, [blk.circle(1.4, 14, 0, 11.1)])
blk.plane_uv(pcb, art, only_up=True)

# ── DHT11 몸통 + 다리 넷 ──
BLANK = (GX - 8.5, -6.8)
body = blk.box("DHT_Sensor", (15.5, 12.0, 5.5), (BX, BY, T + 2.75), m_body, bevel=0.5, seg=2)
blk.plane_uv(body, art, only_up=True, blank=BLANK, offset=(GX - BX, -BY))
legs = []
for k in range(4):
    x = BX + (k - 1.5) * 2.54
    legs.append(blk.box("l", (0.5, 1.5, 0.4), (x, BY - 6.0 - 0.7, T + 1.2), m_metal))
    legs.append(blk.box("l", (0.5, 0.4, 1.2), (x, BY - 6.0 - 1.4, T + 0.6), m_metal))
blk.join("DHT_Sensor", [body] + legs)

# ── 전원 불 · 풀업 저항 · 콘덴서 ──
blk.box("DHT_LED_PWR", (1.6, 2.0, 0.9), (-11.2, 3.6, T + 0.45), m_led, bevel=0.18)
small = [blk.box("le", (1.6, 0.6, 0.6), (-11.2, 3.6 + s * 1.25, T + 0.3), m_metal) for s in (-1, 1)]
small += blk.smd("R1", (-11.2, -1.4, T), (1.5, 2.8, 0.55), m_black, m_metal, axis="y")
small += blk.smd("C1", (11.2, 1.0, T), (1.5, 2.8, 0.9), m_tan, m_metal, axis="y")
blk.join("DHT_Parts", small)

# ── 핀 헤더 (화면에서는 그림 핀 자리에 따로 그린다) ──
blk.header_pins("DHT", 3, 2.54, -2.54, -11.8, T, m_black, m_gold)

if "thumb" in a:
    blk.thumbnail(a["thumb"], target=(0, 0, 3), dist=75, elev=38, azim=-30)
    blk.thumbnail(a["thumb"].replace(".png", "-top.png"), target=(0, 0, 0), dist=82, elev=89.9, azim=0)
blk.export_glb(NAME, a.get("out"))
