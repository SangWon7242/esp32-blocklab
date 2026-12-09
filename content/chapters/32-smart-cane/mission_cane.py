from machine import Pin, PWM, ADC, time_pulse_us
import time

trig = Pin(13, Pin.OUT)
echo = Pin(12, Pin.IN)
beeper = PWM(Pin(25))
beeper.freq(440)
beeper.duty(0)
led = Pin(26, Pin.OUT)
light = ADC(Pin(36))
light.atten(ADC.ATTN_11DB)
light.width(ADC.WIDTH_12BIT)
tilt = Pin(14, Pin.IN)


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


def check_distance():
    d = get_distance()
    print(d, "cm")
    if d < 30:
        beeper.freq(880)
        beeper.duty(512)
        time.sleep(0.1)
        beeper.duty(0)
        time.sleep_ms(d * 10)  # 가까울수록 짧게: 거리 × 10 ms


def check_light():
    if light.read() > 2500:
        led.value(1)  # 어두우면 깜빡
        time.sleep(0.1)
        led.value(0)
    else:
        led.value(0)


def check_tilt():
    if tilt.value() == 1:
        print("지팡이가 누웠어요")
        beeper.freq(1319)  # 높은 미(1319 Hz) 경보
        beeper.duty(512)
        time.sleep(0.25)
        beeper.duty(0)
        time.sleep(0.25)


time.sleep(2)
while True:
    check_distance()
    check_light()
    check_tilt()
    time.sleep(0.1)
