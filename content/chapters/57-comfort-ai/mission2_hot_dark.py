from machine import Pin, PWM, ADC
import dht

red = PWM(Pin(27))  # RGB LED 세 핀을 PWM으로 (빨강 27, 초록 25, 파랑 26)
green = PWM(Pin(25))
blue = PWM(Pin(26))
red.freq(1000)
green.freq(1000)
blue.freq(1000)
motor1a = PWM(Pin(32))  # 팬 모듈 IN+ 는 32번, IN- 는 33번
motor1b = PWM(Pin(33))
motor1a.freq(1000)
motor1b.freq(1000)
dht11 = dht.DHT11(Pin(13))  # 온습도 센서는 13번
light = ADC(Pin(34))  # 빛 센서 AO 는 34번 (어두울수록 큰 숫자)
light.atten(ADC.ATTN_11DB)
light.width(ADC.WIDTH_12BIT)


def set_color(r, g, b):
    red.duty(r * 10)
    green.duty(g * 10)
    blue.duty(b * 10)


def forward(speed):
    motor1a.duty(speed)
    motor1b.duty(0)


def backward(speed):
    motor1a.duty(0)
    motor1b.duty(speed)


def stop():
    motor1a.duty(0)
    motor1b.duty(0)


def send_data():
    dht11.measure()
    t = dht11.temperature()
    h = dht11.humidity()
    value = light.read()
    numbers = [t, h, value]  # 세 숫자를 리스트 하나에 담아요
    print("data", numbers)


def on_label(label):
    print("AI 가 정한 이름:", label)
    if label == "쾌적":
        set_color(0, 100, 0)
        stop()
    elif label == "덥다":
        set_color(100, 0, 0)
        forward(800)
    elif label == "어둡다":
        set_color(100, 100, 100)
        stop()
    elif label == "덥고 어둡다":
        set_color(100, 100, 100)
        forward(800)


set_color(0, 0, 0)
stop()
print("AI 를 기다려요")
