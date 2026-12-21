from machine import Pin
import time

buzzer = Pin(25, Pin.OUT)  # 능동 부저

pattern = [0.1, 0.1, 0.6]  # 켜 둘 시간: 짧게, 짧게, 길게
while True:
    for sec in pattern:
        buzzer.value(1)  # 켜기
        time.sleep(sec)  # 목록에서 꺼낸 시간만큼 울리기
        buzzer.value(0)  # 끄기
        time.sleep(0.15)  # 소리와 소리 사이 쉼
    time.sleep(1)  # 한 묶음이 끝나면 1초 쉼
