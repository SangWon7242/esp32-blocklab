from machine import Pin, time_pulse_us    # 핀 기능 가져오기
import time                               # 시간 기능 가져오기

trig = Pin(13, Pin.OUT)                   # 13번 = 초음파를 쏘는 핀
echo = Pin(12, Pin.IN)                    # 12번 = 메아리를 듣는 핀


def get_distance():                       # 거리를 재서 알려 주는 함수
    trig.value(1)                         # 초음파 쏘기 시작
    time.sleep_us(10)                     # 아주 짧게 10마이크로초만
    trig.value(0)                         # 그만 쏘기
    t = time_pulse_us(echo, 1, 30000)     # 다녀온 시간 (0.03초까지만 기다리기)
    if t < 0:                             # 메아리를 못 들었으면
        cm = 999                          # 아주 멀다고 치기
    else:                                 # 들었으면
        cm = t // 58                      # 1cm 를 다녀오는 데 58마이크로초
    return cm                             # 거리 알려 주기


time.sleep(2)                             # 센서가 깨어날 시간 2초

while True:                               # 계속 반복
    print(get_distance(), "cm")           # 거리를 재서 창에 찍기
    time.sleep_ms(500)                    # 0.5초 쉬고 다시
