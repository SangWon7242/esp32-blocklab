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


time.sleep(2)
while True:
    d = get_distance()
    free = 2  # 두 칸 모두 비었다고 놓고 시작
    if d < 10:  # 1번 칸에 차가 있으면 하나 빼기
        free = free - 1
    if obstacle.value() == 0:  # 2번 칸에 차가 있으면 하나 더 빼기
        free = free - 1
    print("FREE", free)
    tm.number(free)  # 두 칸을 다 센 다음 빈자리 수를 숫자 화면에
    if free > 0:  # 한 자리라도 비어 있으면 초록
        set_color(0, 100, 0)
    else:  # 꽉 찼으면 빨강
        set_color(100, 0, 0)
    time.sleep_ms(500)
