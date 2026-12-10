from machine import Pin, PWM
import time
from mfrc522_i2c import mfrc522
from blocklab_rfid import *

servo = PWM(Pin(4))
servo.freq(50)
servo.duty_u16(1638)  # 처음엔 0도(닫힌 자리)
rc522 = mfrc522(22, 21, 0x28)
rc522.PCD_Init()


def set_angle(servo, angle):
    servo.duty_u16(1638 + angle * 36)  # 각도(0~180)를 서보가 알아듣는 신호로 바꿔요


allowed = [[180, 180, 170, 219]]  # ★ 내 번호로
is_open = False  # 지금 열려 있는지 기억하는 이름
set_angle(servo, 0)
time.sleep(1)
while True:
    if card_present(rc522):
        uid = card_uid(rc522)
        if uid in allowed:
            if is_open:  # 열려 있었으면
                set_angle(servo, 0)  # 닫기
                is_open = False
            else:
                set_angle(servo, 180)  # 닫혀 있었으면 열기
                is_open = True
            time.sleep(1)
