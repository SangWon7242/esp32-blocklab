from machine import Pin, PWM
import time
from mfrc522_i2c import mfrc522
from blocklab_rfid import *

servo = PWM(Pin(4))  # 잠금쇠 서보 (4번)
servo.freq(50)
servo.duty_u16(1638)
beeper = PWM(Pin(25))  # 수동 부저 (25번)
beeper.freq(440)
beeper.duty(0)
rc522 = mfrc522(18, 19, 0x28)  # RFID 리더 (SCL 18번, SDA 19번, 주소)
rc522.PCD_Init()


def set_angle(servo, angle):
    servo.duty_u16(1638 + angle * 36)  # 각도(0~180)를 서보가 알아듣는 신호로 바꿔요


allowed = [[180, 180, 170, 219]]  # ★ 내 카드 번호로
set_angle(servo, 0)  # 0도 = 잠김
while True:
    if card_present(rc522):
        uid = card_uid(rc522)
        print(uid)
        if uid in allowed:
            print("OPEN")
            set_angle(servo, 90)  # 90도 = 열림
            time.sleep(3)
            set_angle(servo, 0)  # 3초 뒤 다시 잠금
        else:
            print("WHO?")
            for i in range(2):  # 낮은 경고음 두 번
                beeper.freq(220)
                beeper.duty(512)
                time.sleep(0.2)
                beeper.duty(0)
                time.sleep(0.2)
            time.sleep(1)
    time.sleep(0.1)
