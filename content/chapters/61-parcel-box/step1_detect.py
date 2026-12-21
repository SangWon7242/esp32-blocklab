from machine import Pin, PWM
import time

obstacle = Pin(17, Pin.IN)  # 장애물 감지 센서 DO → 17번 (택배가 있으면 0)
servo = PWM(Pin(4))  # 서보 주황 신호선 → 4번 (뚜껑 잠금쇠)
servo.freq(50)
servo.duty_u16(1638)
red = PWM(Pin(27))  # RGB LED 모듈 (빨강 27, 초록 25, 파랑 26)
green = PWM(Pin(25))
blue = PWM(Pin(26))
red.freq(1000)
green.freq(1000)
blue.freq(1000)


def set_angle(servo, angle):
    servo.duty_u16(1638 + angle * 36)  # 각도(0~180)를 서보가 알아듣는 신호로 바꿔요


def set_color(r, g, b):
    red.duty(r * 10)
    green.duty(g * 10)
    blue.duty(b * 10)


set_angle(servo, 0)  # 0도 = 뚜껑을 잠가 둬요
while True:
    if obstacle.value() == 0:
        set_color(0, 0, 100)  # 파랑: 택배가 들어 있어요
    else:
        set_color(0, 100, 0)  # 초록: 비어 있어요
    time.sleep(0.2)
