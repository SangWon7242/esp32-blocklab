from machine import Pin, PWM

red = PWM(Pin(27))  # RGB LED 세 핀을 PWM으로 (빨강 27, 초록 25, 파랑 26)
green = PWM(Pin(25))
blue = PWM(Pin(26))
red.freq(1000)
green.freq(1000)
blue.freq(1000)


def set_color(r, g, b):
    red.duty(r * 1023 // 255)
    green.duty(g * 1023 // 255)
    blue.duty(b * 1023 // 255)


def on_card(card):
    print("AI 가 본 카드:", card)
    if card == "red":
        set_color(255, 0, 0)
    elif card == "green":
        set_color(0, 255, 0)
    elif card == "blue":
        set_color(0, 0, 255)
    elif card == "yellow":
        set_color(255, 200, 0)
    elif card == "purple":
        set_color(255, 0, 255)
    elif card == "none":
        set_color(0, 0, 0)


set_color(0, 0, 0)
print("AI 눈을 기다려요")
