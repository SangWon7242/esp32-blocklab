from machine import Pin, PWM

servo = PWM(Pin(4))  # 서보 신호선을 4번 핀에, 처음에는 0도
servo.freq(50)
servo.duty_u16(1638)


def set_angle(servo, angle):
    servo.duty_u16(1638 + angle * 36)  # 각도(0~180)를 서보가 알아듣는 신호로 바꿔요


def on_hand(height):
    global last_angle
    angle = (height - 20) * 3  # 손 높이 20~80 → 각도 0~180
    if angle < 0:
        angle = 0
    if angle > 180:
        angle = 180
    print("각도", angle)
    if abs(angle - last_angle) >= 15:
        set_angle(servo, angle)
        last_angle = angle


last_angle = 0  # 서보에 마지막으로 보낸 각도
print("AI 눈을 기다려요")
