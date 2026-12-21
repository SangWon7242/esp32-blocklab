from machine import Pin, PWM
import time

button = Pin(14, Pin.IN, Pin.PULL_UP)
buzzer = Pin(25, Pin.OUT)
beeper = PWM(Pin(32))
beeper.freq(440)
beeper.duty(0)

while True:
    if button.value() == 0:  # 누르고 있는 동안 사이렌
        beeper.freq(960)  # 높은 소리 0.3초
        beeper.duty(512)
        time.sleep(0.3)
        beeper.duty(0)
        beeper.freq(770)  # 낮은 소리 0.3초
        beeper.duty(512)
        time.sleep(0.3)
        beeper.duty(0)
    else:
        beeper.duty(0)  # 떼면 조용히
    time.sleep(0.01)
