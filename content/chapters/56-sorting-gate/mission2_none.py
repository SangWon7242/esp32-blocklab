from machine import Pin, PWM

servo = PWM(Pin(4))  # 갈림길 서보를 4번 핀에
servo.freq(50)
servo.duty_u16(1638)
red = PWM(Pin(27))  # RGB LED 세 핀을 PWM으로 (빨강 27, 초록 25, 파랑 26)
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


def on_card(card):
    print("AI 가 본 물건:", card)
    if card == "can":
        set_angle(servo, 0)
        set_color(100, 0, 0)
    elif card == "paper":
        set_angle(servo, 90)
        set_color(0, 0, 100)
    elif card == "plastic":
        set_angle(servo, 180)
        set_color(0, 100, 0)
    elif card == "none":
        set_angle(servo, 90)
        set_color(0, 0, 0)


set_angle(servo, 90)
set_color(0, 0, 0)
print("AI 눈을 기다려요")
