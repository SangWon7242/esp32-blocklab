from machine import Pin, PWM, ADC
import time

light = ADC(Pin(34))
light.atten(ADC.ATTN_11DB)
light.width(ADC.WIDTH_12BIT)
led = PWM(Pin(26))
led.freq(1000)

while True:
    level = ((light.read() - 0) * (100 - 0) // (4095 - 0) + 0)
    print(level)
    led.duty(level * 10)  # 퍼센트에 10을 곱하면 보드가 쓰는 세기(0~1000)
    time.sleep(0.2)
