import { describe, expect, it } from "vitest";
import { Ear, LabelGate, PEAK_MS, READ_MS, SOUND_STEADY, THINK_MS } from "./listen";
import { predictNumbers, type NumExample } from "./numbers";
import { SAMPLE_CLAP_MS, sampleShape, SOUND_FEATURES } from "./sound";
import { callErrorText, isMissingFunction } from "@/vision/boardCall";

/*
 * 손뼉이 정말 보드까지 가는지 (교차 검토 2 의 1 · 2): 패널과 같은 시계로 귀 · AI · 보내기 문을 돌린다.
 * 마이크는 READ_MS 마다 읽고, AI 는 THINK_MS 마다 생각한다.
 */

/** 0~1 고정 난수 (시험마다 같은 흔들림) */
function seeded(seed: number): () => number {
  let x = seed * 9301 + 49297;
  return () => {
    x = (x * 9301 + 49297) % 233280;
    return x / 233280;
  };
}

/** 견본 소리로 이름마다 세 번씩 가르친 예시 */
function taught(rand = seeded(1)): NumExample[] {
  return (["박수", "휘파람", "조용"] as const).flatMap((label) => [0, 1, 2].map(() => ({ label, v: sampleShape(label, rand) })));
}

/** ms 동안 귀에 frame(t) 를 들려주며 THINK_MS 마다 생각 · 보내기. 보낸 이름들을 돌려준다 */
function listen(ear: Ear, gate: LabelGate, examples: NumExample[], ms: number, frame: (t: number) => number[], open = true): string[] {
  const sent: string[] = [];
  for (let t = 0; t < ms; t += READ_MS) {
    ear.hear(frame(t));
    if ((t + READ_MS) % THINK_MS === 0) {
      const now = ear.now;
      const label = now ? predictNumbers(examples, now, SOUND_FEATURES).label : null;
      const go = gate.tick(label, open);
      if (go) sent.push(go);
    }
  }
  return sent;
}

const QUIET = [8, 18, 10, 6, 4];

describe("귀 · 보내기 문: 손뼉 한 번이 보드로 간다", () => {
  it("실제 손뼉 꼴(큰 소리 한 칸 + 꼬리 한 칸)이면 「박수」 를 한 번 보내고, 조용해지면 「조용」", () => {
    const ear = new Ear();
    const gate = new LabelGate(SOUND_STEADY);
    const examples = taught();
    // 먼저 조용 → 「조용」 이 이미 정해진 뒤에 손뼉
    expect(listen(ear, gate, examples, 1000, () => QUIET)).toEqual(["조용"]);
    const clap = [86, 72, 76, 73, 66];
    const tail = [55, 45, 48, 40, 35];
    // 큰 소리는 단 한 번 읽힌다 (25ms 한 칸), 그다음 꼬리 한 칸, 그다음 조용
    const sent = listen(ear, gate, examples, 2000, (t) => (t === 50 ? clap : t === 75 ? tail : QUIET));
    expect(sent).toEqual(["박수", "조용"]);
  });

  it("손뼉이 화면을 다시 그리지 않아도(지금 소리가 같은 모양 그대로여도) 시계에 맞춰 세어 보낸다", () => {
    const ear = new Ear();
    const gate = new LabelGate(SOUND_STEADY);
    const clap = [86, 72, 76, 73, 66];
    ear.hear(clap);
    // 지금 소리는 PEAK_MS 동안 같은 배열 — 그래도 생각할 때마다 센다
    const seen = new Set<number[] | null>();
    const sent: string[] = [];
    for (let k = 0; k < PEAK_MS / THINK_MS - 1; k++) {
      for (let r = 0; r < THINK_MS / READ_MS; r++) ear.hear(QUIET);
      seen.add(ear.now);
      const go = gate.tick(predictNumbers(taught(), ear.now!, SOUND_FEATURES).label, true);
      if (go) sent.push(go);
    }
    expect(seen.size).toBe(1);
    expect(sent).toEqual(["박수"]);
  });

  it("견본 박수(0.4초)를 열 번 눌러도 열 번 모두 「박수」 를 보낸다", () => {
    for (let seed = 0; seed < 10; seed++) {
      const rand = seeded(seed + 7);
      const ear = new Ear();
      const gate = new LabelGate(SOUND_STEADY);
      const examples = taught(seeded(seed + 100));
      listen(ear, gate, examples, 1000, () => sampleShape("조용", rand));
      ear.clear(); // 견본을 고르면 창을 비운다
      const sent = listen(ear, gate, examples, 2000, (t) => sampleShape(t < SAMPLE_CLAP_MS ? "박수" : "조용", rand));
      expect(sent, `seed ${seed}`).toContain("박수");
    }
  });

  it("문이 닫혀 있는 동안(자동 보내기 끔 · 보드 끊김)은 세지 않고, 열리면 지금 이름을 보낸다", () => {
    const ear = new Ear();
    const gate = new LabelGate(SOUND_STEADY);
    const examples = taught();
    expect(listen(ear, gate, examples, 1000, () => QUIET, false)).toEqual([]);
    expect(listen(ear, gate, examples, 1000, () => QUIET, true)).toEqual(["조용"]);
    // 보드를 다시 「실행」 하면 처음부터 — 같은 이름도 다시
    gate.reset();
    expect(listen(ear, gate, examples, 500, () => QUIET, true)).toEqual(["조용"]);
  });

  it("가르치기는 듣는 동안 가장 큰 소리 하나 — 꼬리가 아니라 손뼉이 예시가 된다", () => {
    const ear = new Ear();
    const clap = [86, 72, 76, 73, 66];
    const tail = [55, 45, 48, 40, 35];
    ear.startListen();
    for (let t = 0; t < 1500; t += READ_MS) ear.hear(t === 1200 ? clap : t === 1225 ? tail : QUIET);
    expect(ear.stopListen()).toBe(clap);
    // 견본: 단추를 먼저 눌러도 방금 소리를 받아 준다
    ear.hear(clap);
    ear.startListen(true);
    ear.hear(QUIET);
    expect(ear.stopListen()).toBe(clap);
  });
});

describe("보드 함수 오류 글", () => {
  it("그 함수가 없을 때만 「실행」 하라고 한다", () => {
    expect(isMissingFunction("on_label", "NameError: name 'on_label' isn't defined")).toBe(true);
    expect(callErrorText("on_label", "NameError: name 'on_label' isn't defined")).toContain("먼저 「실행」");
    // 58장 디버깅 증상 2: global 이 빠지면 함수 안에서 NameError — 실행 안내가 아니라 보드 오류를 그대로
    const local = "NameError: local variable referenced before assignment";
    expect(isMissingFunction("on_label", local)).toBe(false);
    expect(callErrorText("on_label", local)).toBe(`보드 코드 오류: ${local}`);
    expect(callErrorText("send_data", "NameError: name 'light' isn't defined")).toBe("보드 코드 오류: NameError: name 'light' isn't defined");
  });
});
