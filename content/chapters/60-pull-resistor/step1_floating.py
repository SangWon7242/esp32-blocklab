from machine import Pin
import time

button = Pin(14, Pin.IN)  # 입력으로만 준비 (저항 없음)

while True:
    print(button.value())  # 지금 핀 값 찍기
    time.sleep(0.2)
