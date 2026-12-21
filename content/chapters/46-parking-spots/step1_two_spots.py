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


time.sleep(2)  # 센서가 깨어날 시간 2초
while True:
    d = get_distance()  # 1번 칸 벽에서 차까지 거리
    if d < 10:  # 10cm 보다 가까우면 차가 있어요
        print("1: CAR")
    else:
        print("1: EMPTY")
    if obstacle.value() == 0:  # 센서 앞에 물건(차)이 있으면
        print("2: CAR")
    else:
        print("2: EMPTY")
    time.sleep_ms(500)  # 0.5초마다 다시
