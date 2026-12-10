from machine import Pin, PWM
import time

servo = PWM(Pin(4))  # IO4 를 서보용으로 (서보는 1초에 50번 신호)
servo.freq(50)
servo.duty_u16(1638)  # 처음엔 0도(닫힌 자리)


def set_angle(servo, angle):
    servo.duty_u16(1638 + angle * 36)  # 각도(0~180)를 서보가 알아듣는 신호로 바꿔요


while True:  # 계속 반복
    set_angle(servo, 0)  # 닫힌 자리
    time.sleep(2)  # 2초 기다리기
    set_angle(servo, 180)  # 열린 자리
    time.sleep(2)
