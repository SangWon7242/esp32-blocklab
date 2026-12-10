from machine import Pin, PWM, SoftI2C, time_pulse_us
import ssd1306
import time
import random

trig = Pin(13, Pin.OUT)
echo = Pin(12, Pin.IN)
servo = PWM(Pin(4))
servo.freq(50)
servo.duty_u16(1638)
button = Pin(14, Pin.IN, Pin.PULL_UP)
i2c = SoftI2C(scl=Pin(22), sda=Pin(21))
oled = ssd1306.SSD1306_I2C(128, 64, i2c)


def set_angle(servo, angle):
    servo.duty_u16(1638 + angle * 36)  # 각도(0~180)를 서보가 알아듣는 신호로 바꿔요


def get_distance():
    trig.value(1)
    time.sleep_us(10)
    trig.value(0)
    t = time_pulse_us(echo, 1, 30000)
    if t < 0:
        cm = 999
    else:
        cm = t // 58
    return cm


def show(a, b):
    oled.fill(0)
    oled.text(a, 0, 20)
    oled.text(b, 0, 36)
    oled.show()


time.sleep(2)
count = 0  # 지금까지 친 횟수
show("HAMMER", "3 tries")
while True:
    d = get_distance()
    if button.value() == 0 and d <= 20 and count < 3:  # 3번까지만
        count = count + 1
        num = random.randint(1, 2)
        if num == 1:
            show("WIN", str(count) + " / 3")
            set_angle(servo, 90)
        elif num == 2:
            show("FAIL", str(count) + " / 3")
            set_angle(servo, 50)
        time.sleep(1)
        if count == 3:
            show("GAME OVER", "Thank you")
    set_angle(servo, 180)
    time.sleep_ms(100)
