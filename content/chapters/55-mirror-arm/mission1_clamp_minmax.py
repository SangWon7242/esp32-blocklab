from machine import Pin, PWM

servo = PWM(Pin(4))  # 서보 신호선을 4번 핀에, 처음에는 0도
servo.freq(50)
servo.duty_u16(1638)


def set_angle(servo, angle):
    servo.duty_u16(1638 + angle * 36)  # 각도(0~180)를 서보가 알아듣는 신호로 바꿔요


def on_hand(height):
    angle = (height - 20) * 3  # 손 높이 20~80 → 각도 0~180
    angle = max(0, min(angle, 180))  # 0 보다 작지 않게, 180 보다 크지 않게
    print("각도", angle)
    set_angle(servo, angle)


print("AI 눈을 기다려요")
