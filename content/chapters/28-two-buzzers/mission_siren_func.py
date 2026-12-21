from machine import Pin, PWM
import time

button = Pin(14, Pin.IN, Pin.PULL_UP)
buzzer = Pin(25, Pin.OUT)
beeper = PWM(Pin(32))
beeper.freq(440)
beeper.duty(0)


def siren():  # 높은 소리와 낮은 소리를 한 번씩
    beeper.freq(960)
    beeper.duty(512)
    time.sleep(0.3)
    beeper.duty(0)
    beeper.freq(770)
    beeper.duty(512)
    time.sleep(0.3)
    beeper.duty(0)


while True:
    if button.value() == 0:
        siren()
    else:
        beeper.duty(0)
    time.sleep(0.01)
