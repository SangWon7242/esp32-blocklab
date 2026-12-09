from machine import Pin, PWM
import time

red = PWM(Pin(27))
green = PWM(Pin(25))
blue = PWM(Pin(26))
red.freq(1000)
green.freq(1000)
blue.freq(1000)


def set_color(r, g, b):
    red.duty(r * 10)
    green.duty(g * 10)
    blue.duty(b * 10)


while True:
    set_color(100, 0, 0)
    time.sleep(1)
    set_color(100, 100, 0)
    time.sleep(1)
    set_color(0, 100, 0)
    time.sleep(1)
