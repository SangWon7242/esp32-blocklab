from machine import Pin, SoftI2C
import ssd1306
import time

btn_next = Pin(14, Pin.IN, Pin.PULL_UP)  # 다음 칸
btn_ok = Pin(27, Pin.IN, Pin.PULL_UP)  # 고르기
btn_back = Pin(26, Pin.IN, Pin.PULL_UP)  # 뒤로
btn_a = Pin(25, Pin.IN, Pin.PULL_UP)  # 기능 버튼 A
btn_b = Pin(33, Pin.IN, Pin.PULL_UP)  # 기능 버튼 B
i2c = SoftI2C(scl=Pin(22), sda=Pin(21))
oled = ssd1306.SSD1306_I2C(128, 64, i2c)

items = ["COUNTER", "STOPWATCH", "DICE"]
mode = "MENU"
cursor = 0
while True:
    if mode == "MENU":
        if btn_next.value() == 0:
            cursor = cursor + 1
            if cursor == 3:
                cursor = 0
            while btn_next.value() == 0:
                time.sleep(0.01)
        if btn_b.value() == 0:  # B: 한 칸 앞으로
            cursor = cursor - 1
            if cursor == -1:
                cursor = 2
            while btn_b.value() == 0:
                time.sleep(0.01)
        if btn_ok.value() == 0:
            mode = items[cursor]
    else:
        if btn_back.value() == 0:
            mode = "MENU"
    oled.fill(0)
    if mode == "MENU":
        for i in range(3):
            if i == cursor:
                oled.text(">", 0, 16 + i * 16)
            oled.text(items[i], 12, 16 + i * 16)
    else:
        oled.text(mode, 0, 0)
        oled.text("BACK = MENU", 0, 48)
    oled.show()
    time.sleep(0.1)
