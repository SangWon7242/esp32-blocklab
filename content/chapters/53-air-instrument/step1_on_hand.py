from machine import Pin, PWM

beeper = PWM(Pin(25))  # 수동 부저를 25번 핀에, 처음에는 조용히
beeper.freq(440)
beeper.duty(0)


def on_hand(height):
    print("손 높이", height)
    if height < 20:
        beeper.duty(0)
    else:
        beeper.freq(200 + height * 8)
        beeper.duty(512)


print("AI 눈을 기다려요")
