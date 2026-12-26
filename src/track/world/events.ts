/*
 * 체험 월드의 이벤트: 장치에서 일어난 일 한 건. 실제 보드에서 왔든(real) 가상 실행에서 왔든(virtual) 모양이 같다.
 * 그래서 디버깅 패널 · 미션 · 상태 저장소는 어느 모드인지 가리지 않고 같은 것을 본다.
 *
 * 성격(nature)을 꼭 적는다:
 *   measured  — 센서가 잰 값 (버튼 · 거리 · 밝기 · 온습도)
 *   commanded — 코드가 내린 명령 (핀 켜기 · PWM · 서보 각도). 서보 축이 실제로 몇 도인지는 알 수 없다 — 「명령한 각도」 일 뿐이다
 *   status    — 연결 · 오류 같은 상태
 */

export const WORLD_PROTOCOL = 1;

export type WorldEventKind =
  | "digital_input" | "digital_output" | "analog_input" | "pwm_output" | "servo_angle"
  | "ultrasonic_distance" | "temperature" | "humidity" | "tilt_angle" | "rgb_color" | "buzzer" | "display_text"
  | "ai_detection" | "device_connected" | "device_disconnected" | "runtime_error";

export type WorldSource = "real" | "virtual";
export type WorldNature = "measured" | "commanded" | "status";

export type WorldEvent = {
  /** 규약 판 번호 */
  v: number;
  /** 실행 세션 (실행할 때마다 새로) */
  session: string;
  /** 그 세션 안의 차례 (가상은 어댑터가 센다) */
  seq: number;
  kind: WorldEventKind;
  /** 장치 id: "<종류>:<핀>" (예: "servo:13"). 핀이 없는 것은 "<종류>" */
  device: string;
  /** 모듈 종류 (배선에서 읽은 것: led · servo · ultrasonic …). 배선에 없는 핀이면 "pin" */
  module: string;
  pin: number | null;
  value: number | string | number[];
  unit: string;
  /** 값이 생긴 때 (브라우저 시계, ms). 실물은 줄을 받은 때 */
  at: number;
  /** 보드 시계 (ms, 실물만) */
  boardMs?: number;
  source: WorldSource;
  nature: WorldNature;
  /** 덧붙일 것 (PWM 주파수 · AI 신뢰도 …) */
  extra?: Readonly<Record<string, number | string>>;
};

export const NATURE_OF: Record<WorldEventKind, WorldNature> = {
  digital_input: "measured", analog_input: "measured", ultrasonic_distance: "measured", temperature: "measured", humidity: "measured", tilt_angle: "measured", ai_detection: "measured",
  digital_output: "commanded", pwm_output: "commanded", servo_angle: "commanded", rgb_color: "commanded", buzzer: "commanded", display_text: "commanded",
  device_connected: "status", device_disconnected: "status", runtime_error: "status",
};

export const UNIT_OF: Partial<Record<WorldEventKind, string>> = {
  servo_angle: "도", tilt_angle: "도", ultrasonic_distance: "cm", temperature: "℃", humidity: "%", buzzer: "Hz",
};

/** 화면에 적을 이름 */
export const KIND_NAME: Record<WorldEventKind, string> = {
  digital_input: "디지털 입력", digital_output: "디지털 출력", analog_input: "아날로그 입력", pwm_output: "PWM 출력", servo_angle: "서보 각도",
  ultrasonic_distance: "초음파 거리", temperature: "온도", humidity: "습도", tilt_angle: "기울어진 각도", rgb_color: "RGB 색", buzzer: "부저", display_text: "화면 글자",
  ai_detection: "AI 인식", device_connected: "보드 연결", device_disconnected: "보드 끊김", runtime_error: "실행 오류",
};

export const deviceId = (module: string, pin: number | null) => (pin === null ? module : `${module}:${pin}`);

/** 서보 듀티(0~65535, 50Hz) → 각도. 0도 1638(0.5ms) · 180도 8118(2.5ms) — 수업 코드의 식과 같다 */
export const servoAngleOf = (dutyU16: number) => Math.max(0, Math.min(180, Math.round((dutyU16 - 1638) / 36)));
/**
 * 서보 신호(주기 Hz · 듀티)를 각도로 읽는다. 서보가 알아듣는 신호가 아니면 null:
 *   - 주기가 40~60Hz 밖이다 · 펄스가 없다(듀티 0) · 펄스 폭이 0.5~2.5ms 를 크게 벗어난다
 * 같은 듀티라도 주기가 다르면 펄스 폭이 다르다 (펄스 폭 = 듀티 ÷ 주기). 같은 펄스 폭을 내는 50Hz 의 듀티로 고쳐서 읽는다.
 */
export function servoSignalAngle(freq: number, dutyU16: number): number | null {
  if (freq < 40 || freq > 60 || dutyU16 <= 0) return null;
  const raw = ((dutyU16 * 50) / freq - 1638) / 36;
  return raw < -12 || raw > 192 ? null : Math.max(0, Math.min(180, Math.round(raw)));
}
/** 메아리 시간(µs) → 거리 cm (소리가 갔다 오는 시간) */
export const echoCm = (us: number) => (us < 0 ? 999 : Math.round((us / 58) * 10) / 10);
