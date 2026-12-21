from machine import Pin
import time

button = Pin(14, Pin.IN, Pin.PULL_UP)  # 풀업: 떼면 1, 누르면 0
led = Pin(26, Pin.OUT)

while True:
    print(button.value())
    led.value(1 - button.value())  # 1 이면 0, 0 이면 1 로 뒤집기
    time.sleep(0.2)
