from machine import Pin

led = Pin(26, Pin.OUT)  # 26번 LED

led.value(1)  # 켜 두고 밝기 보기
