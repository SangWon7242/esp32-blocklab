from machine import Pin
import time

ds = Pin(23, Pin.OUT)  # 74HC595 세 다리 (DS 23 · SHCP 5 · STCP 2)
shcp = Pin(5, Pin.OUT)
stcp = Pin(2, Pin.OUT)
button1 = Pin(13, Pin.IN, Pin.PULL_UP)  # 1번 버튼: 누르면 0


def show_bits(n):
    stcp.value(0)
    for k in range(7, -1, -1):
        bit = (n >> k) & 1
        shcp.value(0)
        ds.value(bit)
        shcp.value(1)
    stcp.value(1)


score = 0  # 맞힌 음표 수
combo = 0  # 쉬지 않고 이어 맞힌 수
while True:
    pressed_at = -1  # 누른 순간 음표가 있던 칸 (-1 은 아직 안 누름)
    for pos in range(7, -1, -1):  # 음표가 7번 칸(맨 위)에서 0번 칸(바닥)까지
        show_bits(2 ** pos)
        for i in range(10):  # 한 칸에서 0.02초씩 10번 버튼 살피기
            if button1.value() == 0 and pressed_at == -1:
                pressed_at = pos
            time.sleep(0.02)
    show_bits(0)
    if pressed_at == 0:  # 바닥에 왔을 때 눌렀으면
        combo = combo + 1
        score = score + combo  # 콤보가 길수록 점수를 더 많이
        print("HIT")
    else:
        combo = 0  # 놓치면 콤보는 처음부터
        print("MISS")
    print("SCORE " + str(score) + " COMBO " + str(combo))
    while button1.value() == 0:  # 손을 뗄 때까지 기다리기
        time.sleep(0.01)
    time.sleep(0.4)
