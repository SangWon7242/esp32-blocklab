from machine import Pin, PWM, ADC
import time

servo = PWM(Pin(4))
servo.freq(50)
servo.duty_u16(1638)
knob = ADC(Pin(39))
knob.atten(ADC.ATTN_11DB)
knob.width(ADC.WIDTH_12BIT)


def set_angle(servo, angle):
    servo.duty_u16(1638 + angle * 36)  # 각도(0~180)를 서보가 알아듣는 신호로 바꿔요


while True:
    angle = ((knob.read() - 0) * (180 - 0) // (4095 - 0) + 0)  # 0~4095 → 0~180
    set_angle(servo, angle)
    time.sleep_ms(20)
