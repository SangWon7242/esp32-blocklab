from machine import Pin
import time

button = Pin(14, Pin.IN)  # 10kΩ 가 GND 쪽으로 끌어내려요
led = Pin(26, Pin.OUT)

while True:
    print(button.value())  # 지금 핀 값 찍기
    if button.value() == 1:  # 풀다운: 누르면 1
        led.value(1)
    else:
        led.value(0)
    time.sleep(0.2)
