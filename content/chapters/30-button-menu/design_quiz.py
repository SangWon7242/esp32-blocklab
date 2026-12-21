from machine import Pin, SoftI2C
import ssd1306
import time

btn_ok = Pin(27, Pin.IN, Pin.PULL_UP)
btn_a = Pin(25, Pin.IN, Pin.PULL_UP)
btn_b = Pin(33, Pin.IN, Pin.PULL_UP)
i2c = SoftI2C(scl=Pin(22), sda=Pin(21))
oled = ssd1306.SSD1306_I2C(128, 64, i2c)

mode = "QUIZ"
while True:
    if mode == "QUIZ":
        if btn_a.value() == 0:
            mode = "RIGHT"
        if btn_b.value() == 0:
            mode = "WRONG"
    else:
        if btn_ok.value() == 0:
            mode = "QUIZ"
    oled.fill(0)
    if mode == "QUIZ":
        oled.text("3 + 4 = ?", 0, 0)
        oled.text("A: 7   B: 8", 0, 32)
    elif mode == "RIGHT":
        oled.text("RIGHT!", 0, 0)
        oled.text("OK = NEXT", 0, 48)
    else:
        oled.text("TRY AGAIN", 0, 0)
        oled.text("OK = BACK", 0, 48)
    oled.show()
    time.sleep(0.1)
