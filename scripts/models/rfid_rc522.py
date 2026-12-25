"""
RFID 리더 RC522 → public/blocklab/models/rfid_rc522.glb

실물 크기 그대로: 파란 기판 40 × 60 × 1.6mm (세로로 긴 꼴), 핀 쪽 짧은 변이 −y.
배선 그림(scripts/wiring/parts.mjs rfid)의 판은 130 × 110 이지만 실물 비율을 지키려고 높이(110 → 60mm, 1.833 px/mm)에 맞춘다
→ 화면에서는 폭 73 쯤으로, 그림 판 가운데에 놓인다.

치수(mm), 기판 가운데가 원점:
  - 핀 이름 자리(비워 둔 띠): 핀 쪽 가장자리에서 4.4 ~ 9.8 (y −25.6 ~ −20.2). 부품 · 실크는 y > −20 에만
  - MFRC522 (QFN32 5 × 5 × 0.85): 가운데 (3.5, −13.5). 윗면에 글자(텍스처)
  - 수정 27.12MHz (HC-49S 눕힌 꼴, 10.6 × 4.4, 받침까지 높이 2.9): 가운데 (−8.5, −13.5)
  - 전원 불(RFID_LED_PWR): (9, −17.6)
  - 안테나: 네모 코일 4바퀴, 바깥 36 × 30.2 (x ±18, y −6 ~ 24.2) — 카드를 대는 곳. 가운데 (0, 9.1)
  - 구멍 넷: (±17, −17) · (±16.5, 27.3), 지름 3
  - 가장 높은 곳: 수정 윗면 z = 4.5 (기판 위 2.9). 카드가 그 위에 뜬다
  - 핀 헤더(RFID_Header · RFID_Pin1~8, ㄱ자 8핀)는 화면에서는 빼고 그림 핀 자리(4핀)에 따로 그린다
"""
import os
import sys

sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import blk  # noqa: E402

W, H, T = 40.0, 60.0, 1.6
NAME = "rfid_rc522"
a = blk.args()
blk.reset()

PCB, TRACE, COIL, SILK, PAD = "#1759b0", "#2c74cf", "#5c9cea", "#f1f3f5", "#c9ced6"
CHIP = "#1c1d21"

# ── 텍스처: 기판 윗면(x −20 ~ 20) + 칩 윗면 글자(x 22 ~ 29) ──
art = blk.Art(-W / 2, -H / 2, 50.0, H, 10, PCB)
UX = 25.5  # 칩 글자 구역 가운데 x

# 안테나 코일 4바퀴 (바깥부터) + 칩으로 내려오는 두 가닥
TURNS, PITCH, CW = 4, 1.5, 0.8
CX0, CY0, CWID, CHEI = 0.0, 9.1, 36.0, 30.2
for k in range(TURNS):
    art.line(blk.rounded_rect(CWID - 2 * k * PITCH, CHEI - 2 * k * PITCH, 2.2 - k * 0.35, 4, CX0, CY0), CW, COIL, closed=True)
art.line([(-3.0, -6.0), (-3.0, -8.2), (1.6, -10.2)], 0.8, COIL)
art.line([(1.5, -1.5), (1.5, -4.6)], 0.8, COIL)
art.line([(6.5, -6.0), (6.5, -8.0), (5.4, -10.2)], 0.8, COIL)
# 가는 배선 몇 가닥
for pts in (
    [(-8.5, -16.6), (-8.5, -18.6), (0.5, -18.6), (1.6, -16.6)],
    [(-3.6, -13.5), (0.6, -13.5)],
    [(6.4, -13.5), (9.2, -13.5), (9.2, -11.0), (13.0, -11.0)],
    [(9.0, -17.6), (5.0, -17.6), (4.6, -16.6)],
    [(13.8, -17.6), (14.6, -19.4), (10.0, -19.6)],
):
    art.line(pts, 0.45, TRACE)
# 칩 둘레 납땜 자리 · 구멍 둘레
sq = lambda h: [(3.5 - h, -13.5 - h), (3.5 + h, -13.5 - h), (3.5 + h, -13.5 + h), (3.5 - h, -13.5 + h)]  # noqa: E731
art.poly(sq(3.15), PAD, holes=[sq(2.45)])
for hx, hy in ((-17, -17), (17, -17), (-16.5, 27.3), (16.5, 27.3)):
    art.ring(hx, hy, 2.3, 1.5, PAD)
# 실크 글자
art.text("RFID-RC522", 0, 11.2, 2.7, SILK, bold=True)
art.text("13.56 MHz", 0, 6.4, 1.6, SILK)
art.line([(-9, 3.6), (9, 3.6)], 0.22, SILK)
for s, x, y in (("Y1", -8.5, -9.4), ("U1", 3.5, -9.0), ("D1", 9.0, -15.4), ("R1", 12.8, -15.4), ("L1", 10.4, -7.4), ("L2", 15.2, -7.4), ("C1", -12.4, -7.6), ("C2", -4.6, -7.6)):
    art.text(s, x, y, 1.05, SILK, bold=True)
art.line(blk.rounded_rect(12.4, 5.6, 0.5, 3, -8.5, -13.5), 0.22, SILK, closed=True)
# 칩 윗면: 어두운 바탕 · 회색 글자 · 1번 핀 점
art.rect(UX, 0, 7.0, 7.0, CHIP)
art.text("MFRC522", UX, 0.7, 0.78, "#b9bec7", bold=True)
art.text("TX1908", UX, -0.9, 0.62, "#8d939c")
art.disc(UX - 1.9, 1.9, 0.28, "#8d939c", 10)
tex = art.render(blk.tex_path(NAME))

m_pcb = blk.mat("RFID_PCB", PCB, 0.55, image=tex)
m_chip = blk.mat("RFID_Chip", CHIP, 0.45, image=tex)
m_black = blk.mat("Plastic_Black", "#17181b", 0.5)
m_metal = blk.mat("Metal_Tin", "#c4c8cf", 0.3, 1.0)
m_can = blk.mat("Metal_Can", "#d5d8dd", 0.22, 1.0)
m_gold = blk.mat("Metal_Gold", "#d4a72c", 0.3, 1.0)
m_cap = blk.mat("Cap_Tan", "#b08a5c", 0.6)
m_led = blk.mat("LED_Red", "#f2b8b8", 0.3, emit="#ff2d2d", emit_strength=0.5)

# ── 기판 (구멍 넷) ──
holes = [blk.circle(1.5, 14, hx, hy) for hx, hy in ((-17, -17), (17, -17), (-16.5, 27.3), (16.5, 27.3))]
pcb = blk.prism("RFID_PCB", blk.rounded_rect(W, H, 1.5, 4), 0, T, m_pcb, holes)
blk.plane_uv(pcb, art, only_up=True)

# ── MFRC522 (QFN32) ──
UXY = (3.5, -13.5)
chip = blk.box("RFID_Chip", (5.0, 5.0, 0.85), (UXY[0], UXY[1], T + 0.425), m_chip)
blk.plane_uv(chip, art, only_up=True, blank=(UX - 3.3, -3.3), offset=(UX - UXY[0], -UXY[1]))

# ── 수정 27.12MHz (HC-49S 를 눕힌 꼴): 검은 받침 + 은색 통 ──
YX, YY = -8.5, -13.5
xtal = [blk.box("y0", (11.4, 4.8, 0.5), (YX, YY, T + 0.25), m_black)]
can = blk.prism("y1", blk.rounded_rect(10.6, 4.4, 2.15, 5, YX, YY), T + 0.5, T + 2.9, m_can)
xtal.append(can)
xtal += [blk.box("y2", (0.9, 1.6, 0.35), (YX + s * 6.0, YY, T + 0.18), m_metal) for s in (-1, 1)]
blk.join("RFID_Crystal", xtal)

# ── 전원 불 (칩 LED) ──
led = blk.box("RFID_LED_PWR", (2.0, 1.25, 0.8), (9.0, -17.6, T + 0.4), m_led, bevel=0.15)

# ── 칩 부품: 콘덴서(황토색) · 코일(검정) · 저항(검정) ──
small = [blk.box("de", (0.5, 1.25, 0.6), (9.0 + s * 1.2, -17.6, T + 0.3), m_metal) for s in (-1, 1)]
for nm, x, y, ax in (("C1", -12.4, -9.6, "x"), ("C2", -4.6, -9.6, "x"), ("C4", 7.6, -9.2, "y"), ("C5", -0.6, -9.6, "x"), ("C6", 14.0, -13.4, "x")):
    small += blk.smd(nm, (x, y, T), (2.0, 1.25, 0.9) if ax == "x" else (1.25, 2.0, 0.9), m_cap, m_metal, axis=ax)
for nm, x, y in (("L1", 10.4, -9.6), ("L2", 15.2, -9.6)):
    small += blk.smd(nm, (x, y, T), (1.8, 3.0, 1.3), m_black, m_metal, axis="y", end=0.18)
small += blk.smd("R1", (12.8, -17.6, T), (2.0, 1.25, 0.55), m_black, m_metal)
small += blk.smd("R2", (-1.6, -17.0, T), (2.0, 1.25, 0.55), m_black, m_metal)
blk.join("RFID_Parts", small)

# ── 핀 헤더: ㄱ자 8핀 (화면에서는 그림 핀 자리에 따로 그린다) ──
blk.side_header("RFID", 8, 2.54, -8.89, -H / 2, T, m_black, m_gold)

if "thumb" in a:
    blk.thumbnail(a["thumb"], target=(0, 0, 2), dist=150, elev=40, azim=-28)
    blk.thumbnail(a["thumb"].replace(".png", "-top.png"), target=(0, 0, 0), dist=165, elev=89.9, azim=0)
blk.export_glb(NAME, a.get("out"))
