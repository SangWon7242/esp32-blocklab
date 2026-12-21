from machine import Pin, SoftI2C
import ssd1306
import time
import dht

dht11 = dht.DHT11(Pin(13))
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


temps = []
while True:
    dht11.measure()
    temps.append(dht11.temperature())
    if len(temps) > 20:  # 최근 20개만 남겨요
        temps.pop(0)
    if len(temps) < 2:  # 점이 둘은 있어야 선을 그을 수 있어요
        oled.fill(0)
        oled.text("WAIT...", 0, 28)
        oled.show()
    else:
        plot(temps, 0, 40)
        avg = sum(temps) / len(temps)  # 평균 온도
        oled.text("MAX " + str(max(temps)) + "C", 0, 0)
        oled.text("AVG " + str(int(avg)) + "C", 64, 0)  # int 는 소수점 아래를 버려요
        oled.show()
    time.sleep(10)  # 10초마다 한 번 기록
