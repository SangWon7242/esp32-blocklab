from machine import Pin, PWM
import time

ds = Pin(23, Pin.OUT)  # 74HC595: DS 23, SHCP 5, STCP 2
shcp = Pin(5, Pin.OUT)
stcp = Pin(2, Pin.OUT)
beeper = PWM(Pin(25))  # 수동 부저를 25번 핀에, 처음에는 조용히
beeper.freq(440)
beeper.duty(0)


def show_bits(n):
    stcp.value(0)
    for k in range(7, -1, -1):
        bit = (n >> k) & 1
        shcp.value(0)
        ds.value(bit)
        shcp.value(1)
    stcp.value(1)


def show_bar(k):
    show_bits(2 ** k - 1)


def on_label(label):
    global claps
    print("AI 가 들은 소리:", label)
    if label == "박수":
        claps = claps + 1
        if claps > 8:
            claps = 0
        show_bar(claps)
        beeper.freq(262)
        beeper.duty(512)
        time.sleep(0.2)
        beeper.duty(0)
    elif label == "휘파람":
        claps = 0
        show_bar(0)
        beeper.freq(1047)
        beeper.duty(512)
        time.sleep(0.2)
        beeper.duty(0)


claps = 0  # 지금까지 친 박수 수 (막대 칸 수)
show_bar(0)
print("AI 를 기다려요")
