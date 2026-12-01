from machine import Pin

led_red = Pin(13, Pin.OUT)  # IO13 → 빨강
led_yellow = Pin(14, Pin.OUT)  # IO14 → 노랑
led_green = Pin(16, Pin.OUT)  # IO16 → 초록


def all_off():
    led_red.value(0)
    led_yellow.value(0)
    led_green.value(0)


def on_body(head, left, right):
    print("머리", head)
    print("왼손", left)
    print("오른손", right)
    all_off()
    if left > head and right > head:
        led_yellow.value(1)
    elif right > head:
        led_red.value(1)
    elif left > head:
        led_green.value(1)


all_off()
print("AI 눈을 기다려요")
