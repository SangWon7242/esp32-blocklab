import { CARDS, type Simulator } from "../sim/engine";
import type { FieldId } from "./field";

// 시나리오는 센서와 버튼 입력만 바꾼다. 출력은 예시 또는 학생 코드가 결정한다.
type Action = (sim: Simulator) => void;
type Pad = Record<string, Action>;
function press(pin: number): Action {
  return (sim) => {
    const device = sim.devices.find((d) => (d.kind === "button" || d.kind === "touch") && d.pin === pin);
    if (device) sim.tap(device.part);
  };
}
const climate =
  (temp: number, humidity: number, light = 0.9, motion = false): Action =>
  ({ inputs }) =>
    Object.assign(inputs, { temp, humidity, light, motion });
const hands =
  (left: number, right: number): Action =>
  ({ inputs }) => {
    inputs.body = { head: 70, left, right };
  };
const range =
  (cm: number): Action =>
  ({ devices, inputs }) => {
    for (const d of devices) if (d.kind === "ultrasonic") inputs.distance[d.part] = cm;
  };
const object =
  (present: boolean): Action =>
  ({ devices, inputs }) => {
    for (const d of devices) if (d.kind === "obstacle") inputs.obstacle[d.part] = present;
  };
const web =
  (path: string): Action =>
  ({ inputs }) => {
    inputs.web.push("/cmd?" + path);
  };
const card =
  (name: string): Action =>
  ({ inputs }) => {
    inputs.aiCard = name;
  };
const cards: Pad = {
  "등록 카드": (s) => {
    s.inputs.card = CARDS.known;
  },
  "미등록 카드": (s) => {
    s.inputs.card = CARDS.unknown;
  },
  떼기: (s) => {
    s.inputs.card = null;
  },
};
const arms: Pad = { 오른손: hands(30, 90), 왼손: hands(90, 30), 양손: hands(90, 90), 내리기: hands(30, 30) };
const height: Pad = {
  내리기: hands(10, 10),
  낮게: hands(10, 25),
  중간: hands(10, 50),
  "조금 위": hands(10, 53),
  높게: hands(10, 95),
};
const daylight: Pad = {
  한낮: (s) => {
    s.inputs.light = 1;
  },
  노을: (s) => {
    s.inputs.light = 0.45;
  },
  한밤: (s) => {
    s.inputs.light = 0;
  },
};
export const pads: Record<FieldId, Pad> = {
  "08-access-control": cards,
  "09-oled-access": cards,
  "31-safe-fan": { "손 멀리": range(24), "A 전원": press(14), "B 세기": press(27), "손 5cm": range(5) },
  "32-smart-cane": { "벽 40cm": range(40), "벽 22cm": range(22), "벽 6cm": range(6), ...daylight },
  "33-room-climate": { 시원: climate(22, 45), 건조: climate(27, 30), 후텁지근: climate(27, 85) },
  "34-street-lamp": daylight,
  "35-random-hammer": { "손 30cm": range(30), "손 12cm": range(12), 도전: press(14) },
  "36-memory-game": { 시작: press(14), A: press(32), B: press(33), C: press(27) },
  "37-mood-light": { 빨강: web("c=red"), 초록: web("c=green"), 파랑: web("c=blue"), 끄기: web("c=off") },
  "39-sensor-board": {
    "1쪽": web("page=1"),
    "2쪽": web("page=2"),
    입실: (s) => {
      s.inputs.motion = true;
    },
    퇴실: (s) => {
      s.inputs.motion = false;
    },
  },
  "40-crosswalk": { "사람 24cm": range(24), "사람 6cm": range(6) },
  "41-bomb-game": { "← 왼쪽": press(14), "오른쪽 →": press(27) },
  "42-runner-game": { "출발 / 점프": press(14) },
  "43-chick": {
    시작: press(27),
    "추운 집": climate(16, 55),
    "더운 집": climate(34, 55, 0.8, true),
    "쾌적한 집": climate(24, 55),
    "친구 방문": climate(24, 55, 0.8, true),
  },
  "44-smart-plant": {
    "마른 흙 · 빈 통": (s) => {
      s.inputs.water = 0;
      s.inputs.soil = 0.15;
    },
    "물 채우기": (s) => {
      s.inputs.water = 1;
    },
    "촉촉한 흙": (s) => {
      s.inputs.soil = 0.8;
    },
  },
  "45-secret-safe": { ...cards, 1: press(14), 2: press(27), 3: press(26) },
  "46-parking-spots": {
    "빨강 입차": range(6),
    "빨강 출차": range(25),
    "파랑 입차": object(true),
    "파랑 출차": object(false),
  },
  "47-reaction-timer": { 1: press(14), 2: press(27), 3: press(26), 4: press(25), 5: press(33) },
  "48-rhythm-game": { 1: press(13), 2: press(14), 3: press(27), 4: press(26) },
  "50-climate-keeper": { "27°C": climate(27, 50), "29°C": climate(29, 50), "창가 34°C": climate(34, 50) },
  "51-color-card-light": { 빨강: card("red"), 초록: card("green"), 파랑: card("blue"), 치우기: card("none") },
  "52-arm-signal": arms,
  "53-air-instrument": height,
  "54-hand-vote": arms,
  "55-mirror-arm": height,
  "56-sorting-gate": { 캔: card("can"), 종이: card("paper"), 플라스틱: card("plastic"), 비우기: card("none") },
  "57-comfort-ai": {
    쾌적: climate(23, 45),
    "더운 날": climate(32, 75),
    "어두운 날": climate(23, 45, 0.1),
    열대야: climate(32, 75, 0.1),
  },
  "58-clap-whistle": {
    박수: (s) => {
      s.inputs.aiLabel = "박수";
    },
    조용: (s) => {
      s.inputs.aiLabel = "조용";
    },
    휘파람: (s) => {
      s.inputs.aiLabel = "휘파람";
    },
  },
  "61-parcel-box": {
    "상자 넣기": object(true),
    열기: web("open=yes"),
    "상자 꺼내기": object(false),
    새로고침: web("home=1"),
  },
};
