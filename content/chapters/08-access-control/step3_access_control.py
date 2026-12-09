from machine import Pin, PWM
import time
from mfrc522_i2c import mfrc522
from blocklab_rfid import *

servo = PWM(Pin(4))  # 서보 준비
servo.freq(50)
servo.duty_u16(1638)  # 처음엔 0도(닫힌 자리)
rc522 = mfrc522(22, 21, 0x28)  # RFID 준비 (SCL 핀, SDA 핀, 이름표)
rc522.PCD_Init()


def set_angle(servo, angle):
    servo.duty_u16(1638 + angle * 36)  # 각도(0~180)를 서보가 알아듣는 신호로 바꿔요


uid1 = [180, 180, 170, 219]  # ★ 내 카드 번호로 바꾸세요
set_angle(servo, 0)  # 문 닫아 두기
time.sleep(1)
while True:  # 계속 반복
    if card_present(rc522):  # 카드가 왔고 번호를 읽었니?
        uid = card_uid(rc522)
        print("Card UID:", uid)  # 번호 찍기
        if uid == uid1:  # 등록된 카드니?
            set_angle(servo, 180)  # 문 열기
            time.sleep(1)
        else:
            set_angle(servo, 0)  # 아니면 문 닫기
            time.sleep(1)
