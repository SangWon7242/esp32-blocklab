from machine import Pin, PWM
import tm1637
import time

tm = tm1637.TM1637(clk=Pin(18), dio=Pin(19))  # 숫자 화면 (CLK 18번, DIO 19번)
red = PWM(Pin(27))  # RGB LED 모듈 (빨강 27, 초록 25, 파랑 26)
green = PWM(Pin(25))
blue = PWM(Pin(26))
red.freq(1000)
green.freq(1000)
blue.freq(1000)


def set_color(r, g, b):
    red.duty(r * 10)
    green.duty(g * 10)
    blue.duty(b * 10)


free = 2  # 연습용 빈자리 수 (센서 없이 2 → 1 → 0)
while True:
    tm.number(free)  # 빈자리 수를 숫자 화면에
    if free > 0:  # 한 자리라도 비어 있으면
        set_color(0, 100, 0)  # 초록: 들어와도 돼요
    else:
        set_color(100, 0, 0)  # 빨강: 꽉 찼어요
    time.sleep(2)
    free = free - 1
    if free < 0:  # 0 다음에는 다시 2 부터
        free = 2
