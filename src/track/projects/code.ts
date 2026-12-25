import type { InputModule, OutputModule, Pins, Seg } from "./modules";
import type { Recipe } from "./recipe";

/*
 * 조합 → 완성 코드. 꼴은 수업 파일과 같다(가져오기 → 핀 준비 → 함수 → 반복), 블록으로 그대로 바뀐다.
 *   level: 조건이 맞는 동안 켜고, 아니면 끈다 (if / else)
 *   pulse: 한 번 알아채면 켰다가 HOLD 초 뒤에 끈다 (카드 · 박수 · 사람 감지)
 * 줄마다 설명 조각(cards)이 함께 나온다 — 성찰의 lineCards.
 */

/** 블록 → 코드가 쓰는 순서 (왕복해도 글자가 그대로이게) */
const MACHINE_ORDER = ["Pin", "PWM", "SoftI2C", "ADC", "TouchPad", "time_pulse_us"];
const IMPORTS: [string, string][] = [
  ["import ssd1306", "OLED 화면 설명서(ssd1306)를 가져와요"],
  ["import time", "기다리기 같은 시간 기능을 가져와요"],
  ["import dht", "온습도 센서 설명서(dht)를 가져와요"],
  ["from mfrc522_i2c import mfrc522", "카드 리더기 설명서(mfrc522)를 가져와요"],
  ["from blocklab_rfid import *", "카드를 쉽게 읽는 도우미 함수들을 가져와요"],
];

/** 잠깐 켜 두는 시간(초) */
export const HOLD = 3;
/** 등록된 카드 번호 (수업 22장과 같은 예시) */
const CARD = "[[180, 180, 170, 219]]";

export type CodeOptions = {
  /** 입력 id → 바꾼 기준 숫자 */
  thresholds?: Readonly<Record<string, number>>;
  /** 조건이 맞을 때 창에 한 줄 더 찍기 (바꿔 보기 미션의 정답) */
  shout?: boolean;
  /** 켜 두는 시간 (pulse) */
  hold?: number;
  /** 조건을 거꾸로: true 면 첫 입력, 숫자면 그 차례(0부터)의 입력 (디버깅의 고장 · 바꿔 보기의 「거꾸로 장치」) */
  flip?: boolean | number;
  /** 조건 줄 끝 주석(「# 가까이 오면」)을 이 말로 바꾼다 (거꾸로 장치의 정답 코드) */
  when?: string;
  /** 고장: 조건 안 첫 줄의 들여쓰기를 뺀다 */
  dedent?: boolean;
  /** 고장: 그 부품의 그 핀을 다른 번호로 */
  wrongPin?: { module: string; role: string; pin: number };
  /** 반복 사이 쉬는 시간 (디버깅의 고장 · 바꿔 보기의 숫자 바꾸기) */
  sleep?: number;
  /** 뼈대만: 반복 안에 값을 읽는 줄과 쉬는 줄만 두고 조건 · 동작은 비운다 (만들기의 시작 코드) */
  bare?: boolean;
};

export type LineCard = { from: number; to?: number; text: string; given?: boolean };

export type Built = {
  code: string;
  cards: LineCard[];
  /** 줄 번호(1부터): 조건 줄 · 조건 안 첫 줄 · 켜 두는 줄(pulse 만) · 반복 끝의 쉬는 줄. 뼈대(bare)에서는 쉬는 줄만 뜻이 있다 */
  at: { cond: number; firstOn: number; hold: number | null; sleep: number };
  /** 조건 식 (주석 없이) */
  cond: string;
};

export const thresholdOf = (i: InputModule, o?: CodeOptions): number => o?.thresholds?.[i.id] ?? i.threshold?.value ?? 0;

const sleepLine = (sec: number) => (sec < 0.1 ? `time.sleep_ms(${Math.round(sec * 1000)})` : `time.sleep(${sec})`);

/** 조건을 말로: 「가까이 오면」 · 「어둡고 사람이 오면」 */
export function whenText(r: Recipe): string {
  const [a, b] = r.inputs;
  return b ? `${r.op === "and" ? a.phrase.and : a.phrase.or} ${b.phrase.when}` : a.phrase.when;
}

/** OLED 에 보일 말: [조건이 맞을 때, 아닐 때] */
export const wordsOf = (r: Recipe): [string, string] => r.inputs[0].words;

export function condExpr(r: Recipe, o?: CodeOptions): string {
  const flipAt = o?.flip === true ? 0 : typeof o?.flip === "number" ? o.flip : -1;
  const parts = r.inputs.map((i, k) => (k === flipAt ? i.flipped(thresholdOf(i, o)) : i.test(thresholdOf(i, o))));
  return parts.join(` ${r.op} `);
}

/** 반복 사이 쉬는 시간: 가장 천천히 재야 하는 부품에 맞춘다 */
export const intervalOf = (r: Recipe): number => Math.max(...r.inputs.map((i) => i.interval));

export function buildCode(r: Recipe, o: CodeOptions = {}): Built {
  const pinsOf = (m: InputModule | OutputModule): Pins => {
    const pins = r.pins.get(m.id) ?? {};
    return o.wrongPin?.module === m.id ? { ...pins, [o.wrongPin.role]: o.wrongPin.pin } : pins;
  };
  const modules = [...r.inputs, ...r.outputs];
  const out: string[] = [];
  const cards: LineCard[] = [];
  const emit = (seg: Seg, indent = "") => {
    const from = out.length + 1;
    for (const line of seg.code) out.push(indent + line);
    cards.push({ from, ...(seg.code.length > 1 ? { to: out.length } : {}), text: seg.card, ...(seg.given ? { given: true } : {}) });
  };
  const blank = (n = 1) => { for (let i = 0; i < n; i++) out.push(""); };

  // 가져오기
  const machine = MACHINE_ORDER.filter((name) => modules.some((m) => m.machine.includes(name)));
  emit({ code: [`from machine import ${machine.join(", ")}`], card: `${machine.join(" · ")} 기능을 가져와요`, given: true });
  const wanted = new Set(["import time", ...modules.flatMap((m) => m.imports ?? [])]);
  for (const [line, card] of IMPORTS) if (wanted.has(line)) emit({ code: [line], card, given: true });
  blank();

  // 핀 준비
  for (const m of modules) for (const seg of m.setup(pinsOf(m))) emit(seg);

  // 함수
  const defs = modules.map((m) => m.defs?.(pinsOf(m)) ?? []).filter((d) => d.length);
  for (const group of defs) {
    blank(2);
    for (const seg of group) emit(seg);
  }
  blank(defs.length ? 2 : 1);

  // 반복 전
  const [onWord, offWord] = wordsOf(r);
  if (r.inputs.some((i) => i.id === "rfid")) emit({ code: [`allowed = ${CARD}  # ★ 내 카드 번호로 바꾸세요`], card: "문을 열어 줄 카드 번호를 allowed 목록에 적어 둬요" });
  if (r.pulse) {
    const first = r.outputs.filter((x) => x.id === "oled" || x.id === "rgb").flatMap((x) => x.off(pinsOf(x), offWord));
    if (first.length) emit({ code: first, card: "시작할 때는 평소 모습으로 둬요" });
  }
  const wake = Math.max(0, ...r.inputs.map((i) => i.wake ?? 0));
  if (wake) emit({ code: [`time.sleep(${wake})  # 센서가 깨어날 시간`], card: `센서가 깨어나도록 ${wake}초 기다려요` });

  // 반복
  emit({ code: ["while True:"], card: "아래 일을 끝없이 되풀이해요" });
  const I = "    ", II = "        ";
  for (const i of r.inputs) if (i.read) emit(i.read(pinsOf(i)), I);
  const shows = r.inputs.filter((i) => i.style === "level" && i.show).map((i) => i.show);
  if (shows.length) emit({ code: [`print(${shows.join(", ")})`], card: "지금 값을 창에 찍어요" }, I);
  const cond = condExpr(r, o);
  const sleepOf = () => {
    const sec = o.sleep ?? intervalOf(r);
    emit({ code: [sleepLine(sec)], card: `${sec}초 쉬었다가 다시 확인해요` }, I);
  };
  if (o.bare) {
    const at = out.length + 1;
    sleepOf();
    return { code: out.join("\n") + "\n", cards, at: { cond: at, firstOn: at, hold: null, sleep: at }, cond };
  }
  const condAt = out.length + 1;
  emit({ code: [`if ${cond}:  # ${o.when ?? whenText(r)}`], card: `${whenText(r)}(${condExpr(r, { thresholds: o.thresholds })}) 아래 줄들을 해요` }, I);
  const firstOn = out.length + 1;
  // 고장(dedent): 조건 안 첫 줄만 들여쓰기를 뺀다
  let first = true;
  const inIf = (lines: string[]) => lines.map((line) => { const pad = o.dedent && first ? I : II; first = false; return pad + line; });
  if (o.shout) emit({ code: inIf([`print("${r.inputs[0].phrase.shout}")`]), card: "조건이 맞았다고 창에 알려요" });
  for (const x of r.outputs) emit({ code: inIf(x.on(pinsOf(x), onWord)), card: x.phrase.onCard });
  let holdAt: number | null = null;
  if (r.pulse) {
    const hold = o.hold ?? HOLD;
    holdAt = out.length + 1;
    emit({ code: [`time.sleep(${hold})`], card: `${hold}초 동안 그대로 둬요` }, II);
    r.outputs.forEach((x, k) => emit({ code: x.off(pinsOf(x), offWord), card: k === 0 ? `시간이 지나면 다시 ${x.phrase.offCard}` : `그리고 ${x.phrase.offCard}` }, II));
  } else {
    r.outputs.forEach((x, k) => {
      const lines = x.off(pinsOf(x), offWord).map((line) => II + line);
      emit(k === 0 ? { code: [I + "else:", ...lines], card: `아니면 ${x.phrase.offCard}` } : { code: lines, card: `그리고 ${x.phrase.offCard}` });
    });
  }
  const sleepAt = out.length + 1;
  sleepOf();

  return { code: out.join("\n") + "\n", cards, at: { cond: condAt, firstOn, hold: holdAt, sleep: sleepAt }, cond };
}
