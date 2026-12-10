from machine import Pin, PWM
import time

red = PWM(Pin(27))  # 세 핀을 모두 PWM으로 (빨강 27, 초록 25, 파랑 26)
green = PWM(Pin(25))
blue = PWM(Pin(26))
red.freq(1000)
green.freq(1000)
blue.freq(1000)


def set_color(r, g, b):
    red.duty(r * 10)
    green.duty(g * 10)
    blue.duty(b * 10)


while True:
    set_color(100, 0, 0)  # 빨강
    time.sleep(1)
    set_color(0, 100, 0)  # 초록
    time.sleep(1)
    set_color(0, 0, 100)  # 파랑
    time.sleep(1)
    set_color(100, 100, 0)  # 노랑
    time.sleep(1)
    set_color(100, 0, 100)  # 보라
    time.sleep(1)
    set_color(0, 100, 100)  # 하늘
    time.sleep(1)
    set_color(100, 100, 100)  # 흰색
    time.sleep(1)
