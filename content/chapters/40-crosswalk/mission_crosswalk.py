from machine import Pin, PWM, time_pulse_us
import time

red = PWM(Pin(27))  # 신호등 RGB LED: 빨강 27, 초록 25, 파랑 26
green = PWM(Pin(25))
blue = PWM(Pin(26))
red.freq(1000)
green.freq(1000)
blue.freq(1000)
beeper = PWM(Pin(16))  # 건너라는 소리를 낼 수동 부저
beeper.freq(440)
beeper.duty(0)
trig = Pin(13, Pin.OUT)  # 초음파 Trig 13, Echo 12
echo = Pin(12, Pin.IN)
servo = PWM(Pin(4))  # 차단기가 될 서보, 처음엔 0도
servo.freq(50)
servo.duty_u16(1638)


def set_color(r, g, b):  # 밝기 0~100(%)에 10을 곱하면 보드가 쓰는 세기(0~1000)
    red.duty(r * 10)
    green.duty(g * 10)
    blue.duty(b * 10)


def set_angle(servo, angle):
    servo.duty_u16(1638 + angle * 36)  # 각도(0~180)를 서보가 알아듣는 신호로 바꿔요


def get_distance():
    trig.value(1)
    time.sleep_us(10)
    trig.value(0)
    t = time_pulse_us(echo, 1, 30000)
    if t < 0:
        cm = 999
    else:
        cm = t // 58
    return cm


time.sleep(2)
while True:
    d = get_distance()
    print(d, "cm")  # 기능 1: 거리 출력
    if d < 10:  # 기능 2: 10cm 기준으로 가르기
        set_color(0, 100, 0)  # 기능 3: 가까우면 초록불
        set_angle(servo, 90)  # 기능 5: 차단기 올리기 90도
        beeper.freq(1000)  # 기능 4: 건너라는 소리 1000 Hz
        beeper.duty(512)
        time.sleep(0.3)
        beeper.duty(0)
    else:
        set_color(100, 0, 0)  # 기능 3: 멀면 빨간불
        set_angle(servo, 0)  # 기능 5: 차단기 내리기 0도
        beeper.duty(0)  # 기능 4: 멀면 소리 멈추기
    time.sleep_ms(300)
