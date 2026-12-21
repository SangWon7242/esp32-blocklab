from machine import Pin, time_pulse_us
import time

trig = Pin(13, Pin.OUT)  # 1번 칸: 초음파 Trig 13번, Echo 12번
echo = Pin(12, Pin.IN)
obstacle = Pin(17, Pin.IN)  # 2번 칸: 장애물 감지 센서 17번 (차가 있으면 0)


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


time.sleep(2)
while True:
    d = get_distance()
    cars = 0  # 차가 몇 대인지 0 부터 세기
    if d < 10:
        cars = cars + 1
    if obstacle.value() == 0:
        cars = cars + 1
    free = 2 - cars  # 빈자리 = 전체 2칸 - 차
    print("FREE", free)
    time.sleep_ms(500)
