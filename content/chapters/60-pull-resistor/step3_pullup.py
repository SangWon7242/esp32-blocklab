from machine import Pin
import time

button = Pin(14, Pin.IN, Pin.PULL_UP)  # 안에 든 풀업 저항 켜기

while True:
    print(button.value())  # 지금 핀 값 찍기
    time.sleep(0.2)
