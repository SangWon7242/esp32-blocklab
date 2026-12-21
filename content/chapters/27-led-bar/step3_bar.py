from machine import Pin, ADC
import time

ds = Pin(23, Pin.OUT)
shcp = Pin(5, Pin.OUT)
stcp = Pin(2, Pin.OUT)
knob = ADC(Pin(35))  # 가변저항 가운데 다리 → 35번
knob.atten(ADC.ATTN_11DB)
knob.width(ADC.WIDTH_12BIT)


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


while True:
    for k in range(9):  # k = 0, 1, … 8
        show_bar(k)  # 왼쪽부터 k 칸 켜기
        print(k, knob.read())
        time.sleep(0.3)
