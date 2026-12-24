export type DeviceCategory = "pin" | "led" | "switch" | "sensor" | "sound" | "motor" | "display" | "input" | "net";

/**
 * 핀의 쓰임 (계획 2B 검사용). out: 출력(LED·릴레이·부저·서보·PWM·모터·숫자 화면 CLK·DIO·trig),
 * in: 디지털 입력(버튼·틸트·PIR·echo·조이스틱 버튼·IR), adc: 아날로그 입력(ADC_PINS 중 하나여야),
 * bus: 양방향 데이터 선(I2C scl/sda, DHT11 한 선 데이터). 출력·버스 핀은 입력 전용 핀(34~39)을 쓸 수 없다.
 * touch: 내장 터치 패드 입력(TOUCH_PINS 중 하나여야, 계획 11).
 */
export type PinDir = "out" | "in" | "adc" | "bus" | "touch";

/** 블록 한 칸. 필드(고정 값)와 값 입력(다른 블록이 끼워짐)을 메시지의 %n 순서대로 나열한다 */
export type Part =
  /** field_number 0..39. dir 이 "mode" 면 modeField 드롭다운 값(OUT→out, IN→in)이 쓰임을 정한다 (esp_pin_setup) */
  | { kind: "pin"; name: string; default: number; dir: PinDir | "mode"; modeField?: string }
  | { kind: "var"; name: string; default: string }                      // field_variable (보통 "VAR")
  | { kind: "number"; name: string; default: number; min?: number; max?: number; precision?: number }
  | { kind: "dropdown"; name: string; options: [label: string, value: string][] }
  /** field_input. validate 가 있으면 블록 칸이 맞지 않는 글을 받지 않는다 (src/blocks/index.ts 가 검사를 단다) */
  | { kind: "text"; name: string; default: string; validate?: RegExp }
  | { kind: "colour"; name: string; default: string }                   // field_colour "#rrggbb"
  /**
   * input_value. shadow: 툴박스에서 끼워 둘 숫자 · 글 그림자. listVar: 그림자 대신 이 이름의 변수 읽기 블록(진짜 블록)을 끼운다
   * (리스트를 받는 칸 — 「OLED 에 그래프 그리기」 의 values). 기본값 코드도 그 이름이다
   */
  | { kind: "value"; name: string; check?: "Number" | "String" | "Boolean"; shadow?: number | string; listVar?: string };

/** 코드 템플릿이 받는 값: 필드는 문자열(변수 필드는 생성기가 이름으로 바꿔 준다), 값 입력은 생성된 코드 조각 */
export type Values = Record<string, string>;

/**
 * 파서가 알아보는 꼴.
 * - lines: 최상위 연속 문장들의 정규식. 모두 맞으면 준비 블록 하나로 접는다. 그룹은 fields 로 넘어간다.
 * - method: 등록된 장치 변수의 메서드 호출 `obj.name(args)`. args 는 인자별 허용 리터럴(드롭다운 값) 또는 null(아무 식).
 * - call:   함수 호출 `name(args)`. 블록에 helpers 가 있으면 그 도우미들이 모두 표준 본문의 최상위 def 로 있을 때만 맞는다.
 * - expr:   식 전체 텍스트의 정규식(값 블록 전용, 예: `button.value() == 0`). 그룹 1은 장치 변수 이름.
 * - lines:  (명령) 연속 문장 N개의 정규식. 몸통 안에서도 맞추며 method·call 보다 먼저 본다. values 의 값 입력 칸 글은 다시 식으로 파싱된다.
 * objPart 가 있는 꼴은 그 변수가 objKinds(기본: 자기 장치 준비의 kind)로 등록돼 있어야 맞는다.
 * objName(고정 이름) method 꼴도 같다: 그 이름은 장치 준비가 접혀야 장치 변수로 등록되므로,
 * 준비가 접히지 않은 코드의 `oled.fill(0)` 같은 호출은 블록이 되지 않는다.
 * objPart 도 objName 도 없는 call·lines·expr 은 그 장치가 준비돼 있어야 맞는다 (src/parser/devices.ts).
 */
export type SetupPattern = {
  lines: RegExp[];
  /** 정규식 매치 배열 → 필드 값. 핀 범위 밖이면 null 을 돌려 접지 않는다 */
  fields: (m: RegExpExecArray[]) => Values | null;
  /**
   * 접힌 뒤 ctx 에 등록할 장치 변수 이름들. 없으면 준비의 provides(fields) 에서 도우미 이름을 뺀 것
   * (registry.ts setupVars). provides 와 다를 때만 적는다.
   */
  vars?: (m: RegExpExecArray[]) => string[];
  /** 줄 모양만으로는 어느 장치인지 모를 때 코드 전체를 보고 정한다. false 면 접지 않는다 */
  guard?: (fields: Values, code: string) => boolean;
};
export type ActionPattern =
  | { kind: "none" }                                   // 파서가 되돌리지 않는 명령(다른 블록들로 돌아온다)
  | { kind: "method"; name: string; args: (string[] | null)[]; objPart?: string /* VAR 필드 이름 */; objName?: string /* 고정 이름 */; objKinds?: string[] /* 기본: 자기 장치 kind */ }
  | { kind: "call"; name: string; args: (string[] | null)[] }
  | { kind: "lines"; lines: RegExp[]; values: (m: RegExpExecArray[]) => Values | null; objPart?: string; objKinds?: string[] }
  | { kind: "expr"; regex: RegExp; objPart?: string; objKinds?: string[]; values?: (m: RegExpExecArray) => Values | null };

export type HelperSpec = {
  name: string;
  params: string;
  body: string[] /* 2칸 단위 들여쓰기 */;
  /** 예전 표준 몸통들: 저장된 학생 코드에 남은 이 몸통도 장치 블록으로 돌아온다 (생성은 늘 body) */
  oldBodies?: string[][];
};

export type SetupSpec = {
  blockType: string;
  message: string;
  parts: Part[];
  tooltip: string;
  /** 준비 줄. 변수 필드 값은 이미 파이썬 이름으로 바뀌어 온다 */
  lines: (v: Values) => string[];
  /**
   * 코드가 이 이름의 함수를 정의하거나 부를 때, 또는 준비가 만드는 이름을 준비 줄 말고 아무 데서도 쓰지 않을 때(준비 블록만 둔 프로그램)만
   * 이 준비로 접는다 (흐르는 LED 의 `pins = [...]` 를 학생 함수가 읽으면 리스트 만들기 블록으로 둔다). 없으면 준비 줄이 맞을 때 늘 접는다.
   */
  foldOnlyWith?: string[];
  /**
   * 준비 줄을 코드 맨 위로 끌어올리지 않고 블록이 놓인 자리에 쓴다 (esp_pin_setup_var: 반복 안에서 핀 번호 변수로
   * `led = Pin(pin, Pin.OUT)`). 파서는 이 준비를 어느 깊이에서든 한 줄로 맞추고, 그 줄이 만드는 이름을 장치 변수로 등록한다.
   * 패턴은 한 줄이어야 하고, provides 에 들지 않는 변수 칸(PINVAR)은 이미 값이 정해진 학생 변수여야 맞는다.
   */
  inPlace?: boolean;
  /**
   * 준비 줄을 맨 위가 아니라 함수 정의 뒤(본문 바로 앞)에 둔다 (`ip = wifi_connect("…", "…")`·`server = web_start(80)`:
   * 연결될 때까지 기다리는 줄이라 수업 파일은 함수 정의 다음에 적는다). 파서는 어디서든 똑같이 접는다.
   */
  afterHelpers?: boolean;
  /** 이 장치 변수들의 종류. 메서드 패턴이 objKind 로 맞춘다 */
  kind: string;
  /**
   * 이 준비가 프로그램에 만드는 이름: 변수(고정 이름 또는 VAR 필드 값)와 도우미 함수 이름.
   * 변수 이름 검사(src/blocks/names.ts)와 파서의 장치 변수 등록(pattern.vars 기본값)이 쓴다.
   */
  provides: (v: Values) => string[];
  pattern: SetupPattern;
  /** 이 준비가 쓰는 보드 라이브러리 파일 (public/lib 아래 이름). 보드에 저장·실행할 때 함께 올린다 (registry.ts libFilesFor) */
  libFiles?: string[];
  /**
   * libFiles 의 라이브러리가 `from … import *` 로 프로그램에 주는 함수 이름 (wifi_connect·card_present …).
   * 학생 변수·함수가 이 이름을 덮으면 생성 코드가 깨지므로 src/blocks/names.ts 가 막는다 (registry.ts fixedSetupNames).
   */
  libNames?: string[];
};

/** 검사용 값 범위 (계획 2B). label 은 안내 문구에 쓰는 값 이름 */
export type RangeSpec = { min: number; max: number; label: { ko: string; en: string } };

export type ActionSpec = {
  blockType: string;
  message: string;
  parts: Part[];
  tooltip: string;
  /** 명령 코드(줄바꿈 없이; 여러 줄이면 \n 으로 잇는다). 생성기가 끝에 \n 을 붙인다 */
  code: (v: Values) => string;
  pattern: ActionPattern;
  /** 검사용 값 범위 (계획 2B). 값 입력 이름 → 범위 */
  range?: Record<string, RangeSpec>;
  /**
   * 변수 칸의 장치가 준비돼 있어야 하는 kind (계획 2B 검사용). 패턴이 none 이라 objKinds 가 없는 블록에 적는다
   * (예: dev_led_blink → ["pin"]). 실제로 쓰는 값은 registry.ts requiredKinds(spec).
   */
  varKinds?: string[];
  /**
   * 이 블록 코드가 부르는 짧은 도우미 함수 (예: esp_distance → get_distance(), esp_oled_show → show(a, b)).
   * 부르는 것보다 먼저 정의할 것을 앞에 적는다 (도우미가 다른 도우미를 부르면 불리는 쪽이 앞).
   * - 생성기: 이 블록이 쓰이고 작업판에 같은 이름의 (켜진) 함수 정의 블록이 없을 때만 이 몸통으로 def 를 만든다 (블록만으로 만든
   *   프로그램도 돈다). 있으면 학생의 함수 블록이 그 정의다.
   * - 파서: 도우미 def 를 숨기지 않는다. 코드의 def 는 늘 함수 정의 블록이 되고, 이 블록의 호출 꼴은 그 도우미들이 모두
   *   같은 이름·매개변수·표준 몸통의 최상위 def 로 있을 때만 이 장치 블록으로 돌아온다 (아니면 학생 함수 호출 블록).
   * - 이름 검사: 도우미 이름은 학생 함수 이름으로 쓸 수 있다 (같은 이름의 함수 블록이 이 도우미가 된다).
   */
  helpers?: HelperSpec[];
  /**
   * 이 명령이 값을 정하는 학생 변수 이름 (예: dev_web_accept → conn·path·query). 파서는 이 명령 꼴이 보이면 그 이름을
   * 변수로 등록해 뒤의 `print(path)` 가 변수 블록으로 돌아오게 하고, 검사(undefined-variable)는 정한 것으로 친다.
   */
  defines?: string[];
};

export type ValueSpec = Omit<ActionSpec, "code"> & {
  code: (v: Values) => string;
  output: string | string[] | null;
  /** blockly/python Order 값. 기본 FUNCTION_CALL */
  order?: number;
};

export type DeviceSpec = {
  id: string;
  category: DeviceCategory;
  label: string;
  /**
   * 이 장치 블록(준비·명령·값)의 색 "#rrggbb". 같은 카테고리 장치끼리 서로 다르고 카테고리 색 계열이다:
   * src/blocks/colors.ts 의 deviceColourPlan(카테고리별 장치 수) 결과를 카테고리 안 툴박스 순서대로 적는다(첫 장치 = 카테고리 색).
   * 장치를 더하거나 빼면 그 카테고리와 뒤 카테고리 장치 색을 다시 뽑는다 (src/devices/colours.test.ts 가 확인하고 새 값을 보여 준다).
   */
  colour: string;
  /** print 처럼 준비가 필요 없는 묶음은 생략 */
  setup?: SetupSpec;
  /**
   * 같은 장치의 다른 준비 블록 (예: 출력 핀의 esp_pin_setup_var). 툴박스에서 setup 바로 뒤에 오고, 장치 색·kind 를 함께 쓴다.
   * 레지스트리·파서·검사는 setup 과 똑같이 다룬다 (registry.ts setupsOf).
   */
  extraSetups?: SetupSpec[];
  actions: ActionSpec[];
  values: ValueSpec[];
  /** 이 카테고리들에도 같은 항목을 보여 준다 (예: 핀 출력 블록을 LED 카테고리에도) */
  alsoIn?: DeviceCategory[];
  /** 라벨 아래에 다른 장치의 블록을 필드 기본값만 바꿔 넣는다 (예: 조도 센서 밑에 dev_adc_read VAR=light) */
  extraToolbox?: { blockType: string; fields: Record<string, string> }[];
  /**
   * 카테고리마다 툴박스에 보일 라벨·블록을 따로 정한다 (자기 category·alsoIn 모두). 정한 카테고리에서는 기본 항목 대신 이것만 보인다.
   * 예: 출력 핀은 핀 카테고리에 이름 pin1 로, LED 카테고리에 이름 led 로 — 같은 블록이 두 카테고리에 겹치지 않게
   */
  toolboxIn?: Partial<Record<DeviceCategory, { label: string; /** 라벨 바로 아래 안내 한 줄 (찾는 블록이 다른 칸에 있을 때) */ hint?: string; items: { blockType: string; fields?: Record<string, string> }[] }>>;
  /**
   * 툴박스에서 카테고리 안의 보여 주는 순서 (작은 것이 위). DEVICES 순서는 파서가 맞추는 우선순위라 따로 둔다.
   * 없으면 순서가 있는 장치들 뒤에 DEVICES 순서대로.
   */
  toolboxOrder?: number;
};

export type ImportRule = { when: RegExp; line: string; rank: number };
