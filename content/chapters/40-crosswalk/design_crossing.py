from machine import Pin, PWM
import time

red = PWM(Pin(27))
green = PWM(Pin(25))
blue = PWM(Pin(26))
red.freq(1000)
green.freq(1000)
blue.freq(1000)
beeper = PWM(Pin(16))
beeper.freq(440)
beeper.duty(0)
servo = PWM(Pin(4))
servo.freq(50)
servo.duty_u16(1638)


def set_color(r, g, b):  # 밝기 0~100(%)에 10을 곱하면 보드가 쓰는 세기(0~1000)
    red.duty(r * 10)
    green.duty(g * 10)
    blue.duty(b * 10)


def set_angle(servo, angle):
    servo.duty_u16(1638 + angle * 36)  # 각도(0~180)를 서보가 알아듣는 신호로 바꿔요


set_color(0, 100, 0)
set_angle(servo, 90)
beeper.freq(1000)
beeper.duty(512)
time.sleep(0.3)
beeper.duty(0)
time.sleep(5)
for i in range(3):
    set_color(0, 0, 0)
    time.sleep(0.5)
    set_color(0, 100, 0)
    time.sleep(0.5)
set_color(100, 0, 0)
set_angle(servo, 0)
