from machine import Pin, PWM, ADC
import time

servo = PWM(Pin(4))
servo.freq(50)
servo.duty_u16(1638)
light = ADC(Pin(34))
light.atten(ADC.ATTN_11DB)
light.width(ADC.WIDTH_12BIT)


def set_angle(servo, angle):
    servo.duty_u16(1638 + angle * 36)  # 각도(0~180)를 서보가 알아듣는 신호로 바꿔요


while True:
    value = light.read()
    print(value)
    if value < 1500:
        set_angle(servo, 0)  # 밝음: 닫기
    elif value < 3000:
        set_angle(servo, 90)  # 중간: 반 열기
    else:
        set_angle(servo, 180)  # 어두움: 열기
    time.sleep(0.5)
