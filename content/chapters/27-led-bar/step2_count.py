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
    for n in range(16):  # n = 0, 1, 2, … 15
        show_bits(n)
        print(n)  # 지금 숫자를 쉘에 찍기
        time.sleep(0.5)
