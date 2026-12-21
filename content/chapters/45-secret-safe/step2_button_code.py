from machine import Pin, PWM, SoftI2C
import ssd1306
import time

i2c = SoftI2C(scl=Pin(22), sda=Pin(21))  # OLED 두 선 (SCL 22번, SDA 21번)
oled = ssd1306.SSD1306_I2C(128, 64, i2c)
servo = PWM(Pin(4))
servo.freq(50)
servo.duty_u16(1638)
button1 = Pin(14, Pin.IN, Pin.PULL_UP)  # 1번 버튼: 누르면 0
button2 = Pin(27, Pin.IN, Pin.PULL_UP)  # 2번 버튼
button3 = Pin(26, Pin.IN, Pin.PULL_UP)  # 3번 버튼


def set_angle(servo, angle):
    servo.duty_u16(1638 + angle * 36)  # 각도(0~180)를 서보가 알아듣는 신호로 바꿔요


def show(a, b):
    oled.fill(0)
    oled.text(a, 0, 20)
    oled.text(b, 0, 36)
    oled.show()


secret = [1, 3, 2]  # ★ 비밀번호 세 자리
entered = []  # 지금까지 누른 번호
set_angle(servo, 0)
show("CODE", "")
while True:
    key = 0  # 이번 바퀴에 누른 버튼 번호 (0 = 안 누름)
    if button1.value() == 0:
        key = 1
    elif button2.value() == 0:
        key = 2
    elif button3.value() == 0:
        key = 3
    if key > 0:
        entered.append(key)
        show("CODE", "*" * len(entered))  # 번호 대신 별표
        while button1.value() == 0 or button2.value() == 0 or button3.value() == 0:
            time.sleep(0.01)  # 손을 뗄 때까지 기다려요
    if len(entered) == 3:
        if entered == secret:
            show("OPEN", "")
            set_angle(servo, 90)
            time.sleep(3)
            set_angle(servo, 0)
        else:
            show("WRONG", "")
            time.sleep(1)
        entered = []
        show("CODE", "")
    time.sleep(0.05)
