from machine import Pin, PWM
import time

beeper = PWM(Pin(25))
beeper.duty(0)

# 음계 주파수 (Hz) - 0은 쉼표
TONES = {
    '0': 0,
    'G4': 392, 'F4': 349, 'A4': 440, 'B4': 494,
    'C5': 523, 'D5': 587, 'E5': 659, 'F5': 698,
    'G5': 784, 'A5': 880, 'B5': 988, 'E6': 1319
}

def play_melody(melody, tempo=0.15):
    for note, beat in melody:
        freq = TONES[note]
        if freq == 0:
            beeper.duty(0)  # 쉼표일 때는 소리 끄기
        else:
            beeper.freq(freq)
            beeper.duty(512)
        time.sleep(beat * tempo)
        beeper.duty(0)
        time.sleep(0.03)  # 음 사이의 짧은 끊김(스타카토 효과)

# 1. 슈퍼 마리오 브라더스 (메인 테마 도입부)
mario_theme = [
    ('E5', 1), ('E5', 1), ('0', 1), ('E5', 1),
    ('0', 1), ('C5', 1), ('E5', 1), ('0', 1),
    ('G5', 2), ('0', 2), ('G4', 2)
]

# 2. 마리오 동전 획득 효과음 (띠링!)
coin_sound = [
    ('B5', 0.8), ('E6', 3)
]

# 3. 스타워즈 - 다스베이더 테마 (제국의 행진)
star_wars = [
    ('A4', 2), ('A4', 2), ('A4', 2),
    ('F4', 1.5), ('C5', 0.5), ('A4', 2),
    ('F4', 1.5), ('C5', 0.5), ('A4', 4)
]

# 순서대로 재생
play_melody(coin_sound, tempo=0.1)
time.sleep(1)

play_melody(mario_theme, tempo=0.15)
time.sleep(1)

play_melody(star_wars, tempo=0.25)

beeper.deinit()  # 종료 시 PWM 해제
