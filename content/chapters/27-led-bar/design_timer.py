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


def show_bar(k):
    show_bits(2 ** k - 1)


for k in range(8, -1, -1):
    show_bar(k)
    time.sleep(1)
for i in range(3):
    show_bits(255)
    time.sleep(0.2)
    show_bits(0)
    time.sleep(0.2)
print("done")
