import type { BlockContent } from "../types";

/** 아날로그 센서 준비 3줄 (조도·가변저항·소리·불꽃·토양 수분·수위: 이름만 다르다) */
export const adcSetup = (name: string) => `${name} = ADC(Pin(36))\n${name}.atten(ADC.ATTN_11DB)\n${name}.width(ADC.WIDTH_12BIT)`;

const NTC_SETUP = [
  adcSetup("ntc"),
  "", "",
  "def ntc_temperature():",
  "    v = ntc.read() / 4095 * 3.3",
  "    r = 10 * v / (3.3 - v)",
  "    return 1 / (math.log(r / 10) / 3950 + 1 / 298.15) - 273.15",
  "", "",
].join("\n");

const LM35_SETUP = [adcSetup("lm35"), "", "", "def lm35_temperature():", "    return lm35.read() * 330 / 4095", "", ""].join("\n");

export const ULTRASONIC_SETUP = [
  "trig = Pin(13, Pin.OUT)", "echo = Pin(12, Pin.IN)",
  "", "",
  "def get_distance():",
  "    trig.value(1)", "    time.sleep_us(10)", "    trig.value(0)",
  "    t = time_pulse_us(echo, 1, 30000)",
  "    if t < 0:", "        cm = 999",
  "    else:", "        cm = t // 58",
  "    return cm",
  "", "",
].join("\n");

const GYRO_SETUP = "i2c = SoftI2C(scl=Pin(22), sda=Pin(21))\ngyro = mpu6050.MPU6050(i2c)";
const DHT_SETUP = "dht11 = dht.DHT11(Pin(13))";

const ADC_TIP = "아날로그로 읽을 수 있는 핀에만 연결해요. 36·39·34·35·32·33번 핀이 쓰기 좋아요.";
const ADC_BACK_TIP = "코드를 블록으로 바꿀 때 변수 이름이 센서 이름(light, knob, sound, flame, soil, water)으로 시작해야 이 센서 블록으로 돌아와요. 다른 이름이면 아날로그 핀 블록이 돼요.";

/** 센서 카테고리 블록 설명 (src/devices/specs/sensor.ts) */
export const sensorContent: Record<string, BlockContent> = {
  dev_light_setup: {
    concept: "조도(빛) 센서를 아날로그 핀에 준비하고 이름을 붙여요. 주변 밝기에 따라 바뀌는 전압을 0~4095 수로 읽습니다. 값은 '값 (0~4095)' 블록으로 읽고, 코드로는 light.read() 예요.",
    example: { title: "밝기 값 계속 출력하기", code: `${adcSetup("light")}\nwhile True:\n    print(light.read())\n    time.sleep(0.5)` },
    tips: [ADC_TIP, "손으로 센서를 가렸을 때와 비췄을 때 값을 먼저 출력해 보고, 어느 쪽이 큰지 확인한 다음 기준 값을 정해요.", ADC_BACK_TIP],
  },
  dev_knob_setup: {
    concept: "가변저항(돌리는 손잡이)을 아날로그 핀에 준비하고 이름을 붙여요. 손잡이를 끝까지 한쪽으로 돌리면 0 에, 반대쪽으로 돌리면 4095 에 가까운 값이 나옵니다. 코드로는 knob.read() 로 읽어요.",
    example: {
      title: "손잡이를 많이 돌리면 알려 주기",
      code: `${adcSetup("knob")}\nwhile True:\n    if knob.read() > 2000:\n        print("high")\n    else:\n        print("low")\n    time.sleep(0.5)`,
    },
    tips: [ADC_TIP, ADC_BACK_TIP],
  },
  dev_sound_setup: {
    concept: "소리 센서를 아날로그 핀에 준비하고 이름을 붙여요. 마이크가 받은 소리의 크기를 0~4095 수로 읽어서, 손뼉 소리처럼 큰 소리가 났는지 알아낼 때 씁니다. 코드로는 sound.read() 로 읽어요.",
    example: {
      title: "큰 소리가 나면 출력하기",
      code: `${adcSetup("sound")}\nwhile True:\n    if sound.read() > 2000:\n        print("loud")\n    time.sleep(0.1)`,
    },
    tips: [ADC_TIP, "조용할 때 값과 소리 낼 때 값을 먼저 출력해 보고, 그 사이 값으로 기준(예시의 2000)을 정해요.", "소리는 아주 짧게 지나가니 기다리는 시간을 짧게(0.1초쯤) 두고 자주 읽어요.", ADC_BACK_TIP],
  },
  dev_flame_setup: {
    concept: "불꽃 센서를 아날로그 핀에 준비하고 이름을 붙여요. 불꽃에서 나오는 적외선의 세기를 0~4095 수로 읽습니다. 코드로는 flame.read() 로 읽어요.",
    example: { title: "불꽃 센서 값 출력하기", code: `${adcSetup("flame")}\nwhile True:\n    print(flame.read())\n    time.sleep(0.5)` },
    tips: [ADC_TIP, "라이터를 가까이 댔을 때와 멀리 했을 때 값을 먼저 출력해 보고 기준 값을 정해요. 불은 꼭 선생님과 함께 다뤄요.", ADC_BACK_TIP],
  },
  dev_soil_setup: {
    concept: "토양 수분 센서를 아날로그 핀에 준비하고 이름을 붙여요. 흙에 꽂은 두 갈래 탐침 사이로 전기가 얼마나 잘 통하는지를 0~4095 수로 읽습니다. 흙이 촉촉할수록 전기가 잘 통해 값이 커져요. 코드로는 soil.read() 로 읽어요.",
    example: { title: "흙 촉촉함 값 출력하기", code: `${adcSetup("soil")}\nwhile True:\n    print(soil.read())\n    time.sleep(1)` },
    tips: [ADC_TIP, "마른 흙 · 물을 준 흙 · 물컵에 담갔을 때 값을 먼저 출력해 보고, 마름과 촉촉함 사이로 기준 값을 정해요.", "탐침 윗부분(회로가 있는 쪽)은 물에 닿지 않게 해요.", ADC_BACK_TIP],
  },
  dev_water_setup: {
    concept: "수위 센서를 아날로그 핀에 준비하고 이름을 붙여요. 줄무늬 판이 물에 많이 잠길수록 전기가 잘 통해 값이 커집니다. 물통에 물이 얼마나 남았는지 0~4095 수로 읽어요. 코드로는 water.read() 로 읽어요.",
    example: { title: "물통 물 높이 출력하기", code: `${adcSetup("water")}\nwhile True:\n    print(water.read())\n    time.sleep(1)` },
    tips: [ADC_TIP, "물이 없을 때 · 반쯤 · 가득일 때 값을 먼저 출력해 보고 '물 없음' 기준 값을 정해요.", "줄무늬 판만 물에 담그고, 위쪽 회로와 핀은 물에 닿지 않게 해요.", ADC_BACK_TIP],
  },
  dev_light_value: {
    concept: "조도 센서가 지금 읽은 밝기를 0~4095 수로 알려 줘요. 코드로는 light.read() 이고, 어두우면 작은 값·밝으면 큰 값(모듈에 따라 반대)이 나옵니다. 만약 블록의 비교 칸에 끼워 기준보다 큰지 작은지 판단해요.",
    example: { title: "어두워지면 알려 주기", code: `${adcSetup("light")}\nwhile True:\n    if light.read() < 1000:\n        print("dark")\n    time.sleep(0.5)` },
    tips: ["먼저 조도 센서 준비 블록이 있어야 해요.", "값이 어느 쪽으로 커지는지 먼저 출력해 보고 기준을 정해요."],
  },
  dev_knob_value: {
    concept: "가변저항 손잡이의 위치를 0~4095 수로 알려 줘요. 코드로는 knob.read() 예요. 밝기나 속도처럼 단계가 있는 값을 손으로 조절할 때 계산 블록으로 비율을 바꿔 씁니다.",
    example: { title: "손잡이로 LED 밝기 조절하기", code: `led = PWM(Pin(26))\nled.freq(1000)\n${adcSetup("knob")}\nwhile True:\n    led.duty(knob.read() // 4)\n    time.sleep(0.05)` },
    tips: ["먼저 가변저항 준비 블록이 있어야 해요.", "0~4095 를 0~1023 로 줄이려면 4 로 나눠요 (몫 //)."],
  },
  dev_sound_value: {
    concept: "소리 센서가 받은 소리 크기를 0~4095 수로 알려 줘요. 코드로는 sound.read() 예요. 손뼉처럼 짧은 소리는 금방 지나가니 짧은 간격으로 자주 읽어야 잡힙니다.",
    example: { title: "손뼉 치면 켜기", code: `led = Pin(26, Pin.OUT)\n${adcSetup("sound")}\nwhile True:\n    if sound.read() > 2000:\n        led.value(1)\n        time.sleep(1)\n        led.value(0)\n    time.sleep(0.05)` },
    tips: ["먼저 소리 센서 준비 블록이 있어야 해요.", "조용할 때 값을 먼저 출력해 보고 그보다 넉넉히 큰 수를 기준으로 해요."],
  },
  dev_flame_value: {
    concept: "불꽃 센서가 받은 적외선 세기를 0~4095 수로 알려 줘요. 코드로는 flame.read() 예요. 불꽃이 가까울수록 값이 한쪽으로 치우치니, 기준보다 넘으면 경고를 내는 식으로 씁니다.",
    example: { title: "불꽃이 감지되면 경고 출력", code: `${adcSetup("flame")}\nwhile True:\n    if flame.read() > 3000:\n        print("fire!")\n    time.sleep(0.2)` },
    tips: ["먼저 불꽃 센서 준비 블록이 있어야 해요.", "불은 꼭 선생님과 함께 다뤄요."],
  },
  dev_soil_value: {
    concept: "토양 수분 센서가 지금 읽은 흙의 촉촉함을 0~4095 수로 알려 줘요. 코드로는 soil.read() 예요. 마른 흙은 작은 값, 촉촉한 흙은 큰 값이 나와요. 기준보다 작으면(말랐으면) 물을 주는 식으로 써요.",
    example: { title: "흙이 마르면 알려 주기", code: `${adcSetup("soil")}\nwhile True:\n    if soil.read() < 1500:\n        print("dry")\n    time.sleep(1)` },
    tips: ["먼저 토양 수분 센서 준비 블록이 있어야 해요.", "흙마다 값이 다르니 우리 화분의 마른 값 · 촉촉한 값을 재서 기준을 정해요."],
  },
  dev_water_value: {
    concept: "수위 센서가 지금 읽은 물 높이를 0~4095 수로 알려 줘요. 코드로는 water.read() 예요. 물이 없으면 0 가까이, 많이 잠길수록 큰 값이에요. 기준보다 작으면 물이 없다고 보고 펌프를 멈추는 식으로 써요.",
    example: { title: "물통이 비면 알려 주기", code: `${adcSetup("water")}\nwhile True:\n    if water.read() < 500:\n        print("no water")\n    time.sleep(1)` },
    tips: ["먼저 수위 센서 준비 블록이 있어야 해요.", "판이 젖어 있으면 물을 빼도 값이 바로 안 떨어질 수 있어요. 닦고 다시 재요."],
  },
  dev_ntc_setup: {
    concept: "서미스터(온도에 따라 저항이 바뀌는 부품)를 아날로그 핀에 준비해요. 온도 블록을 쓰면 읽은 값을 저항으로, 저항을 다시 온도(℃)로 바꾸는 ntc_temperature() 함수가 함께 만들어집니다. 이름은 ntc 로 정해져 있어요.",
    example: { title: "온도를 1초마다 출력하기", code: `${NTC_SETUP}while True:\n    print(ntc_temperature())\n    time.sleep(1)` },
    tips: [ADC_TIP, "10kΩ 서미스터(B 값 3950)와 10kΩ 저항을 함께 연결한 회로에 맞춘 계산이에요."],
  },
  dev_ntc_temp: {
    concept: "서미스터로 잰 지금 온도를 ℃ 로 알려 줘요. 코드로는 ntc_temperature() 이고, 25.3 처럼 소수가 나옵니다. 출력하거나 만약 블록의 비교에 끼워 써요.",
    example: {
      title: "30℃ 가 넘으면 알려 주기",
      code: `${NTC_SETUP}while True:\n    if ntc_temperature() > 30:\n        print("hot")\n    time.sleep(1)`,
    },
    tips: ["먼저 서미스터 준비 블록이 있어야 해요."],
  },
  dev_lm35_setup: {
    concept: "LM35 온도 센서를 아날로그 핀에 준비해요. LM35 는 1℃ 마다 10mV 씩 높은 전압을 내보내서, 읽은 값을 그대로 온도로 바꿀 수 있습니다. 온도 블록을 쓰면 온도를 돌려주는 lm35_temperature() 함수가 함께 만들어지고, 이름은 lm35 로 정해져 있어요.",
    example: { title: "온도를 1초마다 출력하기", code: `${LM35_SETUP}while True:\n    print(lm35_temperature())\n    time.sleep(1)` },
    tips: [ADC_TIP],
  },
  dev_lm35_temp: {
    concept: "LM35 로 잰 지금 온도를 ℃ 로 알려 줘요. 코드로는 lm35_temperature() 이고, 안에서 lm35.read() * 330 / 4095 를 계산합니다.",
    example: {
      title: "더우면 LED 켜기",
      code: `led = Pin(26, Pin.OUT)\n${LM35_SETUP}while True:\n    if lm35_temperature() > 28:\n        led.value(1)\n    else:\n        led.value(0)\n    time.sleep(1)`,
    },
    tips: ["먼저 LM35 준비 블록이 있어야 해요."],
  },
  esp_ultrasonic_setup: {
    concept: "초음파 거리 센서를 준비해요. trig 핀으로 짧은 초음파를 쏘고, echo 핀으로 되돌아오는 데 걸린 시간을 재요. 거리 블록을 쓰면 그 시간을 거리(cm)로 바꾸는 get_distance() 함수가 함께 만들어집니다. 핀 이름은 trig, echo 로 정해져 있어요.",
    example: { title: "거리를 0.5초마다 출력하기", code: `${ULTRASONIC_SETUP}while True:\n    print(get_distance())\n    time.sleep(0.5)` },
    tips: ["get_distance() 는 메아리를 0.03초까지만 기다려요. 못 들으면 999 (아주 멀다)를 돌려줘요. 999 만 계속 나오면 echo 선과 저항, 5V 전원을 먼저 확인해요."],
  },
  esp_distance: {
    concept: "초음파 센서로 앞에 있는 물체까지의 거리를 cm 로 재서 알려 줘요. 코드로는 get_distance() 이고, 소리의 빠르기(초속 340m)로 왕복 시간을 거리로 바꿉니다. 출력하거나 만약 블록의 비교에 끼워 써요.",
    example: {
      title: "가까이 오면 LED 켜기",
      code: `led = Pin(26, Pin.OUT)\n${ULTRASONIC_SETUP}while True:\n    if get_distance() < 10:\n        led.value(1)\n    else:\n        led.value(0)\n    time.sleep(0.2)`,
    },
    tips: ["먼저 초음파 센서 준비 블록이 있어야 해요.", "2cm 보다 가깝거나 아주 먼 물체는 잘 재지 못해요. 결과는 소수점 없는 정수예요."],
  },
  esp_echo_time: {
    concept: "초음파를 쏜 뒤 메아리가 돌아오기까지 걸린 시간을 마이크로초(µs, 백만분의 1초)로 재요. 0.03초까지만 기다리고, 그 안에 메아리를 못 들으면 0 보다 작은 수가 나와요. 코드로는 time_pulse_us(echo, 1, 30000) 예요. 소리는 1cm 를 다녀오는 데 약 58µs 가 걸려서, 이 시간을 58 로 나누면 거리(cm)가 돼요.",
    example: {
      title: "메아리 시간으로 거리 재기",
      code: `trig = Pin(13, Pin.OUT)\necho = Pin(12, Pin.IN)\nwhile True:\n    trig.value(1)\n    time.sleep_us(10)\n    trig.value(0)\n    t = time_pulse_us(echo, 1, 30000)\n    if t < 0:\n        print("no echo")\n    else:\n        print(t // 58)\n    time.sleep(0.5)`,
    },
    tips: ["먼저 trig 를 10마이크로초만 켰다 꺼서 소리를 쏜 다음에 재요.", "0 보다 작은 수가 계속 나오면 메아리를 못 듣는 거예요. echo 선과 저항, 5V 전원을 확인해요."],
  },
  dev_gyro_setup: {
    concept: "자이로 센서 모듈(MPU6050)을 준비해요. 모듈에는 지구가 당기는 쪽을 느끼는 가속도 센서와 도는 빠르기를 느끼는 자이로 센서가 함께 들어 있어요. 선은 SCL · SDA 두 개로 값을 받고, 센서를 다루는 gyro 가 만들어져요. 보드에 mpu6050.py 라이브러리가 함께 올라가요.",
    example: { title: "기울어진 각도 출력하기", code: `${GYRO_SETUP}\nwhile True:\n    print(gyro.tilt())\n    time.sleep(0.2)` },
    tips: ["이름은 gyro 로 정해져 있어요.", "모듈의 핀 여덟 개 가운데 VCC · GND · SCL · SDA 네 개만 이어요.", "OSError 가 나오면 네 선이 제자리에 꽂혔는지 봐요."],
  },
  dev_gyro_tilt: {
    concept: "모듈이 평평한 자세에서 몇 도 기울었는지 알려 줘요. 평평하면 0, 옆으로 세우면 90, 뒤집으면 180 이에요. 코드로는 gyro.tilt() 예요.",
    example: { title: "45도보다 많이 기울면 LED 켜기", code: `led = Pin(26, Pin.OUT)\n${GYRO_SETUP}\nwhile True:\n    if gyro.tilt() > 45:\n        led.value(1)\n    else:\n        led.value(0)\n    time.sleep(0.1)` },
    tips: ["어느 쪽으로 기울여도 커져요. 방향까지 알고 싶으면 앞뒤 · 옆 기울기 블록을 써요.", "가만히 두어도 1~2도는 흔들려요. 딱 0 인지 묻지 말고 기준보다 큰지 물어요."],
  },
  dev_gyro_pitch: {
    concept: "모듈의 앞뒤 기울기를 알려 줘요. 기판에 찍힌 X 화살표 쪽을 들면 +, 내리면 - 예요 (-90~90). 코드로는 gyro.pitch() 예요.",
    example: { title: "앞을 들었는지 내렸는지 출력하기", code: `${GYRO_SETUP}\nwhile True:\n    if gyro.pitch() > 20:\n        print("up")\n    elif gyro.pitch() < -20:\n        print("down")\n    time.sleep(0.2)` },
    tips: ["모듈을 뒤집어 붙였으면 + 와 - 가 바뀌어 보일 수 있어요. 먼저 값을 출력해 확인해요."],
  },
  dev_gyro_roll: {
    concept: "모듈의 옆 기울기를 알려 줘요. 기판에 찍힌 Y 화살표 쪽을 들면 +, 내리면 - 예요 (-180~180). 코드로는 gyro.roll() 예요.",
    example: { title: "옆 기울기 출력하기", code: `${GYRO_SETUP}\nwhile True:\n    print(gyro.roll())\n    time.sleep(0.2)` },
    tips: ["앞뒤 기울기와 함께 쓰면 어느 쪽으로 기울었는지 알 수 있어요."],
  },
  dev_gyro_spin: {
    concept: "지금 1초에 몇 도나 도는 빠르기인지 알려 줘요. 가만히 두면 0 근처이고 빨리 돌릴수록 커져요. 코드로는 gyro.spin() 이에요.",
    example: { title: "빨리 돌리면 LED 켜기", code: `led = Pin(26, Pin.OUT)\n${GYRO_SETUP}\nwhile True:\n    if gyro.spin() > 100:\n        led.value(1)\n    else:\n        led.value(0)\n    time.sleep(0.05)` },
    tips: ["기울어져 있어도 멈춰 있으면 0 근처예요. 기울기가 아니라 움직임을 재는 값이에요."],
  },
  dev_dht_setup: {
    concept: "DHT11 온습도 센서를 핀 하나에 준비하고 이름을 붙여요. 한 선으로 센서와 신호를 주고받으며 온도와 습도를 함께 잽니다. 코드로는 dht11 = dht.DHT11(Pin(13)) 이에요.",
    example: {
      title: "온도와 습도 출력하기",
      code: `${DHT_SETUP}\nwhile True:\n    dht11.measure()\n    print(dht11.temperature())\n    print(dht11.humidity())\n    time.sleep(2)`,
    },
    tips: ["DHT11 은 1~2초에 한 번만 잴 수 있어요. 반복 안에 2초쯤 기다리기를 꼭 넣어요."],
  },
  dev_dht_measure: {
    concept: "DHT11 센서에게 온도와 습도를 지금 새로 재라고 시켜요. 코드로는 dht11.measure() 입니다. 이 블록을 먼저 해야 온도·습도 블록이 새 값을 알려 줘요.",
    example: {
      title: "2초마다 재서 온도 출력하기",
      code: `${DHT_SETUP}\nwhile True:\n    dht11.measure()\n    print(dht11.temperature())\n    time.sleep(2)`,
    },
    tips: ["너무 자주 재면 오류(OSError)가 나요. 측정 사이에 2초쯤 기다려요.", "센서 선이 빠져 있어도 OSError 가 나요."],
  },
  dev_dht_temp: {
    concept: "DHT11 이 마지막으로 잰 온도를 ℃ 로 알려 줘요. 코드로는 dht11.temperature() 이고, DHT11 은 0~50℃ 를 정수로 잽니다.",
    example: {
      title: "28℃ 가 넘으면 알려 주기",
      code: `${DHT_SETUP}\nwhile True:\n    dht11.measure()\n    if dht11.temperature() > 28:\n        print("hot")\n    time.sleep(2)`,
    },
    tips: ["먼저 측정하기 블록을 해야 새 온도가 나와요."],
  },
  dev_dht_hum: {
    concept: "DHT11 이 마지막으로 잰 습도(공기 속 물기의 정도)를 % 로 알려 줘요. 코드로는 dht11.humidity() 이고, 20~90% 사이를 정수로 잽니다.",
    example: {
      title: "습도가 높으면 알려 주기",
      code: `${DHT_SETUP}\nwhile True:\n    dht11.measure()\n    if dht11.humidity() > 70:\n        print("humid")\n    time.sleep(2)`,
    },
    tips: ["먼저 측정하기 블록을 해야 새 습도가 나와요."],
  },
  dev_discomfort: {
    concept: "온도와 습도로 사람이 느끼는 끈적끈적함을 숫자 하나로 알려 줘요. 이것이 불쾌지수예요. 덥고 습할수록 커지고, 68 이상이면 불편한 사람이 생기기 시작해 75 를 넘으면 절반쯤이, 80 을 넘으면 거의 모두가 불쾌하다고 느껴요. 블록을 쓰면 계산하는 discomfort(t, h) 함수가 함께 만들어지니 식을 외울 필요는 없어요.",
    example: {
      title: "불쾌지수가 75 를 넘으면 알려 주기",
      code: `${DHT_SETUP}\n\ndef discomfort(t, h):\n    return 0.81 * t + 0.01 * h * (0.99 * t - 14.3) + 46.3\n\n\nwhile True:\n    dht11.measure()\n    di = discomfort(dht11.temperature(), dht11.humidity())\n    if di > 75:\n        print("uncomfortable")\n    time.sleep(2)`,
    },
    tips: ["먼저 측정하기 블록으로 온도와 습도를 새로 재요.", "온도 칸에는 온도(℃), 습도 칸에는 습도(%)를 끼워요. 순서가 바뀌면 엉뚱한 값이 나와요."],
  },
};
