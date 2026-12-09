from machine import Pin
import time

trig = Pin(13, Pin.OUT)
echo = Pin(12, Pin.IN)
led = Pin(26, Pin.OUT)


def get_distance():
    trig.value(1)
    time.sleep_us(10)
    trig.value(0)
    cm = 999
    wait = time.ticks_us()
    while not echo.value() and time.ticks_diff(time.ticks_us(), wait) < 30000:
        pass
    if echo.value():
        start = time.ticks_us()
        while echo.value() and time.ticks_diff(time.ticks_us(), start) < 30000:
            pass
        stop = time.ticks_us()
        t = time.ticks_diff(stop, start) // 2
        cm = int(340 * t // 10000)
    return cm


time.sleep(2)
while True:
    d = get_distance()
    print(d, "cm")
    if d < 10:
        led.value(1)
    elif d < 30:
        led.value(1)
        time.sleep_ms(100)
        led.value(0)
    else:
        led.value(0)
    time.sleep_ms(300)
