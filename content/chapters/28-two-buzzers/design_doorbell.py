from machine import Pin, PWM
import time

button = Pin(14, Pin.IN, Pin.PULL_UP)
buzzer = Pin(25, Pin.OUT)
beeper = PWM(Pin(32))
beeper.freq(440)
beeper.duty(0)

while button.value() == 1:
    time.sleep(0.05)
buzzer.value(1)
time.sleep(0.05)
buzzer.value(0)
beeper.freq(659)
beeper.duty(512)
time.sleep(0.4)
beeper.duty(0)
beeper.freq(523)
beeper.duty(512)
time.sleep(0.6)
beeper.duty(0)
