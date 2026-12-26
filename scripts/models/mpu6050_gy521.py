"""
자이로 센서 모듈 GY-521(MPU6050) → public/blocklab/models/mpu6050_gy521.glb

배선 그림(scripts/wiring/parts.mjs gyro)의 판 168 × 126 과 같은 비율.

치수(mm): 기판 20.8 × 15.6 × 1.6 (그림 168 × 126 → 8.08 px/mm), 가운데가 원점, 핀 쪽 가장자리가 −y (y = −7.8).
  - 핀 여덟 개: 핀을 아래(−y)로 놓으면 왼→오 VCC GND SCL SDA XDA XCL AD0 INT (실물 사진과 같은 순서)
  - X 화살표는 핀 반대쪽(+y), Y 화살표는 VCC 쪽(−x) — 실물 기판의 표시와 같다. 화살표는 INT 쪽 모서리 가까이에 있다
  - MPU6050 칩 4 × 4 × 0.9: 가운데 (0, −0.2) · 전압 조정 칩: VCC 쪽 · 구멍(지름 3): (±7.7, 5.3)
  - 핀 이름 자리(화면이 쓴다): 핀 쪽 가장자리에서 1.0 ~ 2.4 (y −6.8 ~ −5.4) 는 비워 둔다
"""
import os
import sys

sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import blk  # noqa: E402

W, H, T = 20.8, 15.6, 1.6
NAME = "mpu6050_gy521"
a = blk.args()
blk.reset()
PCB, TRACE, SILK = "#1d4f91", "#2f69b3", "#f1f3f5"

art = blk.Art(-W / 2, -H / 2, W, H, 22, PCB)
for k in range(4):  # 쓰는 핀 넷에서 칩으로 가는 배선 무늬
    x = -8.89 + k * 2.54
    art.line([(x, -5.0), (x, -4.2), (-1.5 + k * 0.7, -2.4)], 0.28, TRACE)
for x, y in ((-7.7, 5.3), (7.7, 5.3)):
    art.ring(x, y, 2.1, 1.5, "#dbe4ff")


def arrow(x0, y0, x1, y1):
    art.line([(x0, y0), (x1, y1)], 0.28, SILK)
    dx, dy = (x1 > x0) - (x1 < x0), (y1 > y0) - (y1 < y0)
    for s in (-1, 1):
        art.line([(x1, y1), (x1 - dx * 0.7 + dy * s * 0.6, y1 - dy * 0.7 + dx * s * 0.6)], 0.28, SILK)


arrow(8.2, -3.6, 8.2, 0.2)
art.text("X", 9.4, -0.6, 1.3, SILK, bold=True)
arrow(6.6, 1.9, 3.6, 1.9)
art.text("Y", 3.5, 3.4, 1.3, SILK, bold=True)
art.text("MPU-6050", 0, 6.4, 1.25, SILK, bold=True)
tex = art.render(blk.tex_path(NAME))

m_pcb = blk.mat("GYRO_PCB", PCB, 0.55, image=tex)
m_black = blk.mat("Plastic_Black", "#17181b", 0.45)
m_metal = blk.mat("Metal_Tin", "#c4c8cf", 0.3, 1.0)
m_gold = blk.mat("Metal_Gold", "#d4a72c", 0.3, 1.0)
m_tan = blk.mat("Cap_Tan", "#c9a06a", 0.5)
m_yellow = blk.mat("Cap_Yellow", "#e8b93c", 0.5)
m_dot = blk.mat("Chip_Dot", "#868e96", 0.6)

pcb = blk.prism("GYRO_PCB", blk.rounded_rect(W, H, 0.6, 3), 0, T, m_pcb, [blk.circle(1.5, 16, x, 5.3) for x in (-7.7, 7.7)])
blk.plane_uv(pcb, art, only_up=True)

chip = [blk.box("c", (4, 4, 0.9), (0, -0.2, T + 0.5), m_black, bevel=0.1), blk.cyl("d", 0.25, 0.03, (-1.4, 1.2, T + 0.96), m_dot, seg=12)]
for k in range(6):
    o = (k - 2.5) * 0.55
    for s in (-1, 1):
        chip.append(blk.box("l", (0.26, 0.3, 0.12), (o, -0.2 + s * 2.08, T + 0.06), m_metal))
        chip.append(blk.box("l", (0.3, 0.26, 0.12), (s * 2.08, -0.2 + o, T + 0.06), m_metal))
blk.join("GYRO_Chip", chip)

small = [blk.box("reg", (1.6, 2.9, 1.1), (-7.6, -1.6, T + 0.6), m_black, bevel=0.1)]
small += [blk.box("rl", (0.9, 0.4, 0.15), (-7.6 + sx * 1.1, -1.6 + dy, T + 0.08), m_metal) for sx, dy in ((-1, -0.95), (-1, 0), (-1, 0.95), (1, -0.95), (1, 0.95))]
small += blk.smd("C", (0, 4.0, T), (3.2, 1.6, 1.3), m_yellow, m_metal, axis="x")
for x, y, m in ((-4.6, -1.4, m_tan), (-4.6, 0.4, m_black), (-4.6, 2.2, m_tan), (4.4, -1.4, m_black), (4.4, 0.2, m_tan)):
    small += blk.smd("r", (x, y, T), (1.6, 0.8, 0.5), m, m_metal, axis="x")
blk.join("GYRO_Parts", small)

blk.header_pins("GYRO", 8, 2.54, -8.89, -6.5, T, m_black, m_gold)

if "thumb" in a:
    blk.thumbnail(a["thumb"], target=(0, 0, 2), dist=52, elev=40, azim=-30)
    blk.thumbnail(a["thumb"].replace(".png", "-top.png"), target=(0, 0, 0), dist=52, elev=89.9, azim=0)
blk.export_glb(NAME, a.get("out"))
