from machine import Pin, time_pulse_us
import time

trig = Pin(13, Pin.OUT)
echo = Pin(12, Pin.IN)
led = Pin(26, Pin.OUT)


def get_distance():
    trig.value(1)
    time.sleep_us(10)
    trig.value(0)
    t = time_pulse_us(echo, 1, 30000)
    if t < 0:
        cm = 999
    else:
        cm = t // 58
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
