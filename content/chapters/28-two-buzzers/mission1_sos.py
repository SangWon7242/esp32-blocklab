from machine import Pin
import time

buzzer = Pin(25, Pin.OUT)  # 능동 부저

pattern = [0.1, 0.1, 0.1, 0.4, 0.4, 0.4, 0.1, 0.1, 0.1]  # SOS: 짧게 셋, 길게 셋, 짧게 셋
while True:
    for sec in pattern:
        buzzer.value(1)
        time.sleep(sec)
        buzzer.value(0)
        time.sleep(0.15)
    time.sleep(1)
