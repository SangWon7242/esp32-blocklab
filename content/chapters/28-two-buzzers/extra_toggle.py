from machine import Pin, PWM
import time

button = Pin(14, Pin.IN, Pin.PULL_UP)
buzzer = Pin(25, Pin.OUT)
beeper = PWM(Pin(32))
beeper.freq(440)
beeper.duty(0)

siren_on = 0  # 사이렌 상태: 0 꺼짐, 1 켜짐
while True:
    if button.value() == 0:
        if siren_on == 0:
            siren_on = 1
            buzzer.value(1)  # 켜졌다는 표시로 짧게 삑
            time.sleep(0.05)
            buzzer.value(0)
        else:
            siren_on = 0
        while button.value() == 0:  # 손을 뗄 때까지 기다리기
            time.sleep(0.01)
    if siren_on == 1:
        beeper.freq(960)
        beeper.duty(512)
        time.sleep(0.3)
        beeper.duty(0)
        beeper.freq(770)
        beeper.duty(512)
        time.sleep(0.3)
        beeper.duty(0)
    time.sleep(0.01)
