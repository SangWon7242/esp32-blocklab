from machine import Pin, PWM, SoftI2C
import ssd1306
import time
from mfrc522_i2c import mfrc522
from blocklab_rfid import *

i2c = SoftI2C(scl=Pin(22), sda=Pin(21))  # OLED 두 선 (SCL 22번, SDA 21번)
oled = ssd1306.SSD1306_I2C(128, 64, i2c)
servo = PWM(Pin(4))  # 잠금쇠 서보 (4번)
servo.freq(50)
servo.duty_u16(1638)
beeper = PWM(Pin(25))  # 수동 부저 (25번)
beeper.freq(440)
beeper.duty(0)
rc522 = mfrc522(18, 19, 0x28)  # RFID 리더 (SCL 18번, SDA 19번) — OLED 와 따로
rc522.PCD_Init()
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


allowed = [[180, 180, 170, 219]]  # ★ 내 카드 번호로
secret = [1, 3, 2]  # ★ 비밀번호 세 자리
entered = []
step = 1  # 1: 카드 기다리기, 2: 비밀번호 기다리기
wrong = 0  # 비밀번호 틀린 횟수
set_angle(servo, 0)
show("TAG CARD", "")
while True:
    if step == 1:
        if card_present(rc522):
            if card_uid(rc522) in allowed:
                step = 2  # 카드 통과! 이제 비밀번호
                show("CODE", "")
            else:
                show("WHO?", "")
                time.sleep(1)
                show("TAG CARD", "")
    elif step == 2:
        key = 0
        if button1.value() == 0:
            key = 1
        elif button2.value() == 0:
            key = 2
        elif button3.value() == 0:
            key = 3
        if key > 0:
            entered.append(key)
            show("CODE", "*" * len(entered))
            while button1.value() == 0 or button2.value() == 0 or button3.value() == 0:
                time.sleep(0.01)
        if len(entered) == 3:
            if entered == secret:
                show("OPEN", "")
                set_angle(servo, 90)
                time.sleep(3)
                set_angle(servo, 0)
                wrong = 0
                step = 1  # 처음부터 다시 카드
                show("TAG CARD", "")
            else:
                wrong = wrong + 1
                show("WRONG", str(wrong) + " / 3")
                time.sleep(1)
                if wrong == 3:  # 세 번 틀리면 10초 잠금
                    for i in range(10):
                        show("LOCKED", str(10 - i) + " sec")
                        beeper.freq(880)
                        beeper.duty(512)
                        time.sleep(0.5)
                        beeper.duty(0)
                        time.sleep(0.5)
                    wrong = 0
                    step = 1
                    show("TAG CARD", "")
                else:
                    show("CODE", "")
            entered = []
    time.sleep(0.05)
