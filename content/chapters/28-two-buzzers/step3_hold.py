from machine import Pin, PWM
import time

button = Pin(14, Pin.IN, Pin.PULL_UP)  # 풀업 버튼: 떼면 1, 누르면 0
buzzer = Pin(25, Pin.OUT)  # 능동 부저
beeper = PWM(Pin(32))  # 수동 부저 (미션에서 써요)
beeper.freq(440)
beeper.duty(0)

while True:
    if button.value() == 0:  # 누르고 있으면
        buzzer.value(1)  # 삑
        time.sleep(0.1)
        buzzer.value(0)
        time.sleep(0.1)
    else:
        buzzer.value(0)  # 떼면 조용히
    time.sleep(0.01)
