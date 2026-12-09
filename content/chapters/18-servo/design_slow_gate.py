from machine import Pin, PWM
import time

servo = PWM(Pin(4))
servo.freq(50)
servo.duty_u16(1638)


def set_angle(servo, angle):
    servo.duty_u16(1638 + angle * 36)  # 각도(0~180)를 서보가 알아듣는 신호로 바꿔요


for angle in range(91):
    set_angle(servo, angle)
    time.sleep_ms(20)
time.sleep(3)
set_angle(servo, 0)
