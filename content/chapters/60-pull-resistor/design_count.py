from machine import Pin
import time

button = Pin(14, Pin.IN, Pin.PULL_UP)

count = 0
while True:
    if button.value() == 0:
        count = count + 1
        print(count)
        while button.value() == 0:
            time.sleep(0.01)
    time.sleep(0.05)
