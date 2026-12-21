from machine import Pin, PWM, SoftI2C
import ssd1306
import time

i2c = SoftI2C(scl=Pin(22), sda=Pin(21))  # OLED 두 선 (SCL 22번, SDA 21번)
oled = ssd1306.SSD1306_I2C(128, 64, i2c)
ds = Pin(23, Pin.OUT)  # 74HC595 세 다리 (DS 23 · SHCP 5 · STCP 2)
shcp = Pin(5, Pin.OUT)
stcp = Pin(2, Pin.OUT)
beeper = PWM(Pin(25))  # 수동 부저 (25번), 처음에는 조용히
beeper.freq(440)
beeper.duty(0)
button1 = Pin(13, Pin.IN, Pin.PULL_UP)  # 버튼 1 · 2 · 3 · 4: 누르면 0
button2 = Pin(14, Pin.IN, Pin.PULL_UP)
button3 = Pin(27, Pin.IN, Pin.PULL_UP)
button4 = Pin(26, Pin.IN, Pin.PULL_UP)


def show_bits(n):
    stcp.value(0)
    for k in range(7, -1, -1):
        bit = (n >> k) & 1
        shcp.value(0)
        ds.value(bit)
        shcp.value(1)
    stcp.value(1)


def show_screen(note):
    oled.fill(0)
    oled.text("PRESS " + str(note), 0, 0)
    oled.text("SCORE " + str(score), 0, 20)
    oled.text("COMBO " + str(combo), 0, 36)
    oled.text("BEST " + str(best), 0, 52)
    oled.show()


def beep(hz):
    beeper.freq(hz)
    beeper.duty(512)
    time.sleep(0.15)
    beeper.duty(0)


def read_key():
    num = 0
    if button1.value() == 0:
        num = 1
    elif button2.value() == 0:
        num = 2
    elif button3.value() == 0:
        num = 3
    elif button4.value() == 0:
        num = 4
    return num


pitch = [262, 294, 330, 392]  # 버튼 1 · 2 · 3 · 4 의 음: 도 레 미 솔
song = [3, 2, 1, 2, 3, 3, 3, 2, 2, 2, 3, 4, 4]  # 누를 버튼 차례 (떴다 떴다 비행기)
score = 0  # 맞힌 음표 수
combo = 0  # 쉬지 않고 이어 맞힌 수
best = 0  # 가장 길었던 콤보
while True:
    for note in song:
        show_screen(note)  # 누를 버튼 · 점수 · 콤보
        pressed_at = -1
        key = 0
        for pos in range(7, -1, -1):
            show_bits(2 ** pos)
            for i in range(10):
                k = read_key()
                if k > 0 and pressed_at == -1:  # 처음 누른 순간만 적어 두기
                    pressed_at = pos
                    key = k
                time.sleep(0.02)
        show_bits(0)
        if pressed_at == 0 and key == note:  # 바닥에서, 맞는 버튼을 눌렀으면
            score = score + 1
            combo = combo + 1
            if combo > best:  # 지금 콤보가 기록보다 길면 기록을 바꿔요
                best = combo
            beep(pitch[note - 1])
        else:
            combo = 0  # 놓치면 콤보는 처음부터
        while read_key() > 0:  # 손을 뗄 때까지 기다리기
            time.sleep(0.01)
        time.sleep(0.25)
