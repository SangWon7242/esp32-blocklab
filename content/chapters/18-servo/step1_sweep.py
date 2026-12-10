from machine import Pin, PWM
import time

servo = PWM(Pin(4))  # 서보 주황 신호선 → 4번
servo.freq(50)
servo.duty_u16(1638)


def set_angle(servo, angle):
    servo.duty_u16(1638 + angle * 36)  # 각도(0~180)를 서보가 알아듣는 신호로 바꿔요


while True:
    set_angle(servo, 0)  # 0도
    time.sleep(1)
    set_angle(servo, 90)  # 90도
    time.sleep(1)
    set_angle(servo, 180)  # 180도
    time.sleep(1)
