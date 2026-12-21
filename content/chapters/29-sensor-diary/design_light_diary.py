from machine import Pin, SoftI2C, ADC
import ssd1306
import time

light = ADC(Pin(34))
light.atten(ADC.ATTN_11DB)
light.width(ADC.WIDTH_12BIT)
i2c = SoftI2C(scl=Pin(22), sda=Pin(21))
oled = ssd1306.SSD1306_I2C(128, 64, i2c)


def plot(values, low, high):
    oled.fill(0)
    step = 128 // len(values)
    x = 0
    last = 0
    for value in values:
        y = 63 - int((value - low) * 63 / (high - low))
        if x > 0:
            oled.line(x - step, last, x, y, 1)
        last = y
        x = x + step
    oled.show()


lights = []
while True:
    lights.append(light.read())
    if len(lights) > 12:
        lights.pop(0)
    if len(lights) > 1:
        plot(lights, 0, 4095)
        oled.text("DARK " + str(max(lights)), 0, 0)
        oled.show()
    time.sleep(10)
