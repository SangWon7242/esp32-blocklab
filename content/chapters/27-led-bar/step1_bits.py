from machine import Pin
import time

ds = Pin(23, Pin.OUT)
shcp = Pin(5, Pin.OUT)
stcp = Pin(2, Pin.OUT)


def show_bits(n):
    stcp.value(0)
    for k in range(7, -1, -1):
        bit = (n >> k) & 1
        shcp.value(0)
        ds.value(bit)
        shcp.value(1)
    stcp.value(1)


while True:
    show_bits(1)  # 1 = 1
    time.sleep(1)
    show_bits(2)  # 2 = 2
    time.sleep(1)
    show_bits(5)  # 5 = 4 + 1
    time.sleep(1)
    show_bits(255)  # 모두 켜기
    time.sleep(1)
    show_bits(0)  # 모두 끄기
    time.sleep(1)
