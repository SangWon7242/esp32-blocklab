from machine import Pin, PWM

beeper = PWM(Pin(25))  # 수동 부저를 25번 핀에, 처음에는 조용히
beeper.freq(440)
beeper.duty(0)


def on_hand(height):
    print("손 높이", height)
    if height < 20:
        beeper.duty(0)
    else:
        step = min((height - 20) // 10, 7)
        beeper.freq(notes[step])
        beeper.duty(512)
        print(names[step])


notes = [262, 294, 330, 349, 392, 440, 494, 523]  # 도 레 미 파 솔 라 시 도
names = ["도", "레", "미", "파", "솔", "라", "시", "높은 도"]
print("AI 눈을 기다려요")
