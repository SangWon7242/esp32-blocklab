from machine import Pin, SoftI2C
import ssd1306
import time
import random

btn_next = Pin(14, Pin.IN, Pin.PULL_UP)
btn_ok = Pin(27, Pin.IN, Pin.PULL_UP)
btn_back = Pin(26, Pin.IN, Pin.PULL_UP)
btn_a = Pin(25, Pin.IN, Pin.PULL_UP)
btn_b = Pin(33, Pin.IN, Pin.PULL_UP)
i2c = SoftI2C(scl=Pin(22), sda=Pin(21))
oled = ssd1306.SSD1306_I2C(128, 64, i2c)

items = ["COUNTER", "STOPWATCH", "DICE"]
mode = "MENU"
cursor = 0
count = 0
dice = 1  # 주사위 눈
while True:
    if mode == "MENU":
        if btn_next.value() == 0:
            cursor = cursor + 1
            if cursor == 3:
                cursor = 0
            while btn_next.value() == 0:
                time.sleep(0.01)
        if btn_ok.value() == 0:
            mode = items[cursor]
    else:
        if btn_back.value() == 0:
            mode = "MENU"
    if mode == "COUNTER":
        if btn_a.value() == 0:
            count = count + 1
            while btn_a.value() == 0:
                time.sleep(0.01)
        if btn_b.value() == 0:
            count = 0
    if mode == "DICE":  # 주사위 상태에서만
        if btn_a.value() == 0:
            dice = random.randint(1, 6)
    oled.fill(0)
    if mode == "MENU":
        for i in range(3):
            if i == cursor:
                oled.text(">", 0, 16 + i * 16)
            oled.text(items[i], 12, 16 + i * 16)
    elif mode == "COUNTER":
        oled.text("COUNTER", 0, 0)
        oled.text(str(count), 56, 28)
        oled.text("A +1  B 0", 0, 48)
    elif mode == "DICE":
        oled.text("DICE", 0, 0)
        oled.text(str(dice), 60, 28)
        oled.text("A = ROLL", 0, 48)
    else:
        oled.text(mode, 0, 0)
        oled.text("SOON", 0, 28)
    oled.show()
    time.sleep(0.1)
