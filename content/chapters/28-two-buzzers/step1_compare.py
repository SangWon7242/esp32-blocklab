from machine import Pin, PWM
import time

buzzer = Pin(25, Pin.OUT)  # 능동 부저: 켜기만 하면 삑
beeper = PWM(Pin(32))  # 수동 부저: 진동수를 정해 줘야 소리
beeper.freq(440)
beeper.duty(0)

while True:
    buzzer.value(1)  # 능동 부저 켜기
    time.sleep(0.5)
    buzzer.value(0)  # 능동 부저 끄기
    time.sleep(0.5)
    beeper.freq(262)  # 수동 부저: 1초에 262번 떨기 (낮은 소리)
    beeper.duty(512)
    time.sleep(0.5)
    beeper.duty(0)
    time.sleep(0.5)
    beeper.freq(1047)  # 수동 부저: 1초에 1047번 떨기 (높은 소리)
    beeper.duty(512)
    time.sleep(0.5)
    beeper.duty(0)
    time.sleep(0.5)
