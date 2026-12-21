from machine import Pin, PWM, time_pulse_us
import tm1637
import time

trig = Pin(13, Pin.OUT)  # 1번 칸: 초음파 Trig 13번, Echo 12번
echo = Pin(12, Pin.IN)
obstacle = Pin(17, Pin.IN)  # 2번 칸: 장애물 감지 센서 17번 (차가 있으면 0)
tm = tm1637.TM1637(clk=Pin(18), dio=Pin(19))  # 숫자 화면 (CLK 18번, DIO 19번)
red = PWM(Pin(27))  # RGB LED 모듈 (빨강 27, 초록 25, 파랑 26)
green = PWM(Pin(25))
blue = PWM(Pin(26))
red.freq(1000)
green.freq(1000)
blue.freq(1000)


def get_distance():
    trig.value(1)
    time.sleep_us(10)
    trig.value(0)
    t = time_pulse_us(echo, 1, 30000)
    if t < 0:
        cm = 999
    else:
        cm = t // 58
    return cm


def set_color(r, g, b):
    red.duty(r * 10)
    green.duty(g * 10)
    blue.duty(b * 10)


def count_free():
    free = 2
    if get_distance() < 10:
        free = free - 1
    if obstacle.value() == 0:
        free = free - 1
    return free


def show_sign(free):
    tm.number(free)
    if free > 0:
        set_color(0, 100, 0)
    else:
        set_color(100, 0, 0)


time.sleep(2)
while True:
    spots = count_free()  # 두 칸을 살펴 빈자리 수 세기
    print("FREE", spots)
    show_sign(spots)  # 숫자 화면과 색 바꾸기
    time.sleep_ms(500)
