from machine import Pin, PWM, ADC
import time

servo = PWM(Pin(4))
servo.freq(50)
servo.duty_u16(1638)
light = ADC(Pin(34))
light.atten(ADC.ATTN_11DB)
light.width(ADC.WIDTH_12BIT)
knob = ADC(Pin(35))
knob.atten(ADC.ATTN_11DB)
knob.width(ADC.WIDTH_12BIT)
button = Pin(14, Pin.IN, Pin.PULL_UP)


def set_angle(servo, angle):
    servo.duty_u16(1638 + angle * 36)  # 각도(0~180)를 서보가 알아듣는 신호로 바꿔요


mode = 0  # 0 = 자동, 1 = 수동
previous = 1  # 바로 전에 읽은 버튼 값 (떼면 1)
while True:
    pressed = button.value()
    if pressed == 0 and previous == 1:
        mode = 1 - mode
        print(mode)
        time.sleep(0.2)
    previous = pressed
    if mode == 0:
        value = light.read()
        if value < 1500:
            set_angle(servo, 0)  # 밝음: 닫기
        if value >= 1500 and value < 3000:
            set_angle(servo, 90)  # 중간: 반 열기
        if value >= 3000:
            set_angle(servo, 180)  # 어두움: 열기
    else:
        angle = ((knob.read() - 0) * (180 - 0) // (4095 - 0) + 0)  # 0~4095 → 0~180
        set_angle(servo, angle)
    time.sleep(0.05)
