from machine import Pin, PWM
import time
from blocklab_net import *

obstacle = Pin(17, Pin.IN)  # 장애물 감지 센서 DO → 17번 (택배가 있으면 0)
servo = PWM(Pin(4))  # 서보 주황 신호선 → 4번 (뚜껑 잠금쇠)
servo.freq(50)
servo.duty_u16(1638)
red = PWM(Pin(27))  # RGB LED 모듈 (빨강 27, 초록 25, 파랑 26)
green = PWM(Pin(25))
blue = PWM(Pin(26))
red.freq(1000)
green.freq(1000)
blue.freq(1000)


def set_angle(servo, angle):
    servo.duty_u16(1638 + angle * 36)  # 각도(0~180)를 서보가 알아듣는 신호로 바꿔요


def set_color(r, g, b):
    red.duty(r * 10)
    green.duty(g * 10)
    blue.duty(b * 10)


def open_box():
    set_angle(servo, 90)  # 잠금을 풀어요
    time.sleep(3)  # 3초 동안 택배를 꺼내요
    set_angle(servo, 0)  # 다시 잠가요


ip = wifi_connect("MyWiFi", "12345678")  # 교실 WiFi 이름과 비밀번호로 바꿔요
server = web_start(80)

set_angle(servo, 0)  # 0도 = 뚜껑을 잠가 둬요
print(ip)  # 폰 브라우저에 넣을 주소
while True:
    conn, path, query = web_accept(server)  # 폰이 물어볼 때까지 기다려요
    if obstacle.value() == 0:
        state = "택배 도착"
        set_color(0, 0, 100)  # 파랑: 택배가 들어 있어요
    else:
        state = "비어 있음"
        set_color(0, 100, 0)  # 초록: 비어 있어요
    if query.get("open", "") == "yes":  # 폰에서 open=yes 버튼을 눌렀으면
        web_send(conn, web_page("Parcel Box", "home=1", "OPEN", 0))  # 새로고침 0: 이 페이지는 다시 물어보지 않아요
        open_box()  # 잠금을 풀었다가 3초 뒤 다시 잠가요
    else:
        web_send(conn, web_page("Parcel Box", "open=yes", state, 2))  # 2초마다 다시 물어보는 페이지
