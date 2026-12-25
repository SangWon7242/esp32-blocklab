/*
 * 우리말 조사 붙이기 (자율 프로젝트의 글은 부품 이름을 끼워 짓는다).
 * 받침은 마지막 한글 글자로 본다. 괄호 설명은 빼고 본다 — 「손잡이(가변저항)」 은 「손잡이」.
 * 영어 · 숫자로 끝나는 이름(LED · OLED)은 읽는 소리로 보고, 이름과 조사 사이를 띄운다 (수업 글의 「LED 를」 처럼).
 */

type Pair = "이/가" | "을/를" | "은/는" | "과/와" | "으로/로";

/** 받침과 상관없는 조사(의 · 도 …)를 띄어쓰기 규칙만 맞춰 붙인다: attach("LED", "의") → "LED 의" */
export const attach = (word: string, tail: string): string => `${word}${closed(word).latin || /\)\s*$/.test(word) ? " " : ""}${tail}`;

/** 영어 글자 이름에 받침이 있는 글자 (엘 · 엠 · 엔 · 알) */
const CLOSED_LETTERS = /[lmnr]$/i;

function closed(word: string): { batchim: boolean; rieul: boolean; latin: boolean } {
  const core = word.replace(/\([^)]*\)\s*$/, "").trim();
  const last = core.charCodeAt(core.length - 1);
  if (last >= 0xac00 && last <= 0xd7a3) {
    const jong = (last - 0xac00) % 28;
    return { batchim: jong !== 0, rieul: jong === 8, latin: false };
  }
  // 숫자는 읽는 소리로: 1(일) · 7(칠) · 8(팔) 은 ㄹ 받침, 3(삼) · 6(육) · 0(십 · 백 · 천) 은 받침, 2 · 4 · 5 · 9 는 받침 없음
  const digit = /\d$/.exec(core)?.[0];
  if (digit) return { batchim: "013678".includes(digit), rieul: "178".includes(digit), latin: false };
  return { batchim: CLOSED_LETTERS.test(core), rieul: /[lr]$/i.test(core), latin: true };
}

/** 이름 + 조사: josa("서보 모터", "을/를") → "서보 모터를" */
export function josa(word: string, pair: Pair): string {
  const [a, b] = pair.split("/") as [string, string];
  const c = closed(word);
  const pick = pair === "으로/로" ? (c.batchim && !c.rieul ? a : b) : c.batchim ? a : b;
  return `${word}${c.latin || /\)\s*$/.test(word) ? " " : ""}${pick}`;
}

/** 조사만: `「${title}」${particle(title, "을/를")}` 처럼 이름 뒤에 다른 글자가 올 때 */
export function particle(word: string, pair: Pair): string {
  const [a, b] = pair.split("/") as [string, string];
  const c = closed(word);
  return pair === "으로/로" ? (c.batchim && !c.rieul ? a : b) : c.batchim ? a : b;
}

/** 이름 둘을 「과/와」 로 잇기 (하나면 그대로) */
export const both = (names: readonly string[]): string => (names.length === 2 ? `${josa(names[0], "과/와")} ${names[1]}` : names[0]);

/*
 * 알아채는 부품마다 「반대 상황」 을 말하는 구절 (부품 id → 구절). 바꿔 보기의 「거꾸로 장치」 와 만들기의 생각 씨앗이 쓴다.
 * 부품 목록(modules.ts)의 phrase.when · phrase.ifDo 와 짝이다: 「가까이 오면」 ↔ 「멀어지면」.
 */
export type Opposite = {
  /** 「멀어지면」 (phrase.when 의 반대) */ when: string;
  /** 반대 상황을 만드는 법: 「센서 앞에서 손을 치우면」 (phrase.ifDo 의 반대) */ ifDo: string;
};

export const OPPOSITES: Readonly<Record<string, Opposite>> = {
  ultrasonic: { when: "멀어지면", ifDo: "센서 앞에서 손을 치우면" },
  light: { when: "밝아지면", ifDo: "빛 센서를 가린 손을 치우면" },
  soil: { when: "흙이 촉촉하면", ifDo: "토양 센서를 젖은 흙에 꽂으면" },
  water: { when: "물이 차 있으면", ifDo: "수위 센서를 물에 담그면" },
  dht: { when: "시원해지면", ifDo: "온습도 센서에서 손을 떼고 식히면" },
  pir: { when: "아무도 움직이지 않으면", ifDo: "사람 감지 센서 앞에서 가만히 있으면" },
  sound: { when: "조용하면", ifDo: "소리를 내지 않고 조용히 있으면" },
  flame: { when: "불꽃이 보이지 않으면", ifDo: "불꽃 센서 앞의 불빛을 치우면" },
  tilt: { when: "똑바로 서 있으면", ifDo: "기울기 스위치를 똑바로 세우면" },
  obstacle: { when: "물건이 없으면", ifDo: "장애물 감지 센서 앞의 물건을 치우면" },
  button: { when: "버튼에서 손을 떼면", ifDo: "버튼에서 손을 떼면" },
  touch: { when: "손을 떼면", ifDo: "터치 핀의 점퍼선 끝에서 손을 떼면" },
  knob: { when: "손잡이를 되돌리면", ifDo: "손잡이를 처음 자리로 되돌리면" },
  rfid: { when: "등록하지 않은 카드를 대면", ifDo: "등록하지 않은 카드를 리더기에 대면" },
};

/** 그 부품의 반대 구절. 표에 없는 부품이면 두루 쓰는 말 */
export const oppositeOf = (id: string): Opposite => OPPOSITES[id] ?? { when: "그 반대이면", ifDo: "그러지 않으면" };
