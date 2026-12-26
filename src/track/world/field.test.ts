import { it, expect, vi, afterEach } from "vitest";
import { simFor } from "../sim/testing";
import { fields, fieldMission, type FieldId } from "./field";
import { pads } from "./fieldInputs";
import { response } from "./response";
const ids = Object.keys(fields) as FieldId[];
it("29개 실험에 실제 회로와 개별 미션이 있고 초기 상태는 성공이 아니다", () => {
  expect(ids).toHaveLength(29);
  expect(new Set(ids.map((id) => fields[id].title)).size).toBe(29);
  for (const id of ids) {
    const s = simFor(id),
      m = fieldMission(id, s.devices),
      memo = {};
    for (let n = 0; n < 300; n++) {
      s.step(0.02);
      if (n % 10 === 0)
        expect(
          m.check({ running: true, t: n * 0.02, dt: 0.02, facts: {}, inputs: s.inputs, outputs: s.outputs }, memo).done,
          id,
        ).toBe(false);
    }
  }
});
const plays: Record<FieldId, string[]> = {
  "08-access-control": ["등록 카드", "미등록 카드"],
  "09-oled-access": ["미등록 카드", "떼기", "등록 카드", "떼기"],
  "31-safe-fan": ["손 멀리", "A 전원", "손 5cm"],
  "32-smart-cane": ["벽 22cm", "한밤"],
  "33-room-climate": ["시원", "후텁지근"],
  "34-street-lamp": ["한낮", "한밤"],
  "35-random-hammer": ["손 12cm", "도전"],
  "36-memory-game": ["시작"],
  "37-mood-light": ["빨강", "초록", "파랑"],
  "39-sensor-board": ["1쪽", "2쪽", "입실"],
  "40-crosswalk": ["사람 6cm", "사람 24cm"],
  "41-bomb-game": ["← 왼쪽", "← 왼쪽", "오른쪽 →", "오른쪽 →", "오른쪽 →", "오른쪽 →"],
  "42-runner-game": ["출발 / 점프", "출발 / 점프"],
  "43-chick": ["시작", "더운 집", "친구 방문"],
  "44-smart-plant": ["마른 흙 · 빈 통", "물 채우기"],
  "45-secret-safe": ["등록 카드", "떼기", "1", "3", "2"],
  "46-parking-spots": ["빨강 입차", "파랑 입차"],
  "47-reaction-timer": [],
  "48-rhythm-game": [],
  "50-climate-keeper": ["27°C", "29°C"],
  "51-color-card-light": ["빨강", "초록", "파랑"],
  "52-arm-signal": ["오른손", "왼손", "양손"],
  "53-air-instrument": ["낮게", "높게"],
  "54-hand-vote": ["오른손", "내리기", "왼손"],
  "55-mirror-arm": ["낮게", "높게"],
  "56-sorting-gate": ["캔", "종이", "플라스틱"],
  "57-comfort-ai": ["더운 날", "어두운 날"],
  "58-clap-whistle": ["박수", "휘파람"],
  "61-parcel-box": ["상자 넣기", "열기", "상자 꺼내기"],
};
afterEach(() => { vi.restoreAllMocks(); });
it.each(ids)("%s 예시 회로로 미션을 끝낼 수 있다", (id) => {
  const s = simFor(id),
    m = fieldMission(id, s.devices),
    memo = {};
  let t = 0,
    done = false;
  const play = (frames: number) => {
    for (let n = 0; n < frames; n++) {
      s.step(0.02);
      t += 0.02;
      const r = m.check({ running: true, t, dt: 0.02, facts: {}, inputs: s.inputs, outputs: s.outputs }, memo);
      done ||= !!r.done;
    }
  };
  const tap = (label: string) => pads[id][label](s);
  if (id === "36-memory-game") {
    play(5);
    tap("시작");
    const order: string[] = [];
    for (let i = 0; i < 3; i++) {
      play(10);
      order.push(s.outputs.oled![1]);
      play(26);
    }
    for (const n of order) {
      tap(n);
      play(18);
    }
  } else if (id === "47-reaction-timer") {
    for (let n = 0; n < 200; n++) {
      play(1);
      const k = [13, 16, 17, 23, 32].findIndex((pin) => s.outputs.pins[pin]);
      if (k >= 0) {
        play(10);
        tap(String(k + 1));
        play(25);
        break;
      }
    }
  } else if (id === "48-rhythm-game") {
    for (let n = 0; n < 300; n++) {
      play(1);
      if (response(s.devices, s.outputs).leds[0]) {
        tap(s.outputs.oled![0].split(" ")[1]);
        play(70);
        break;
      }
    }
  } else {
    if (id === "41-bomb-game") vi.spyOn(Math, "random").mockReturnValue(0.95);
    const fast = id === "41-bomb-game" || id === "42-runner-game";
    play(fast ? 5 : 160);
    for (const label of plays[id]) {
      tap(label);
      play(fast ? 16 : 155);
    }
    if (fast) play(25);
  }
  expect(done, JSON.stringify([memo, response(s.devices, s.outputs)])).toBe(true);
});
