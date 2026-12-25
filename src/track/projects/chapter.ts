import { ChapterSchema, type Rule } from "../schema";
import { buildCode, HOLD, intervalOf, thresholdOf, whenText, type CodeOptions } from "./code";
import type { InputModule, PinKind, ProjectModule } from "./modules";
import { parseProjectId, recipeModules, type Recipe } from "./recipe";
import { attach, both, josa, oppositeOf, particle } from "./words";

/*
 * 조합 → 챕터. PRIMM(Predict → Run → Investigate → Modify → Make) 다섯 부로 짠다. 단계 유형은 기존 수업의 것만 쓴다.
 *   1부 예측하기 (Predict)    : predict — 주어진 코드를 읽기만 하고 예측한다 (실행은 아직 없다)
 *   2부 실행하기 (Run)        : run — 배선 · 실행 → compare — 예측과 견주기 (글로 적는 problem 유형)
 *   3부 살펴보기 (Investigate): investigate — 값 따라가기 · 줄이 하는 일 · 고칠 줄 · 줄을 지우면(readcheck) → debug — 심어 둔 고장 셋
 *   4부 바꿔 보기 (Modify)    : modify1 숫자 → modify2 조건의 방향 → modify3 줄 더하기 (mission, 하나씩 채점. 모두 처음 코드에서 시작)
 *   5부 만들기 (Make)         : problem 문제 정의 → analysis 조건 분석 → design 우리말 설계(글로 적는 problem 유형) → make 내 코드(mission) → reflect 성찰
 * 「코드로 다시 쓰기」 · 「고장 난 코드 고치기」 는 화면이 성찰 앞에 저절로 붙인다(rewrite.ts · bugHunt.ts).
 * 그림은 없다 — 작업대에는 시뮬레이션이, 배선 자리에는 핀 연결표가 온다(src/app/track/projects).
 */

type Parsed = ReturnType<typeof ChapterSchema.parse>;
export type ProjectChapter = Parsed & { files: Record<string, string> };

/** PRIMM 다섯 단계 = 챕터의 다섯 부 (부 id · 제목. 화면에는 「1부 · 예측하기 (Predict)」 로 보인다) */
export const PRIMM_PARTS = [
  { id: "predict", title: "예측하기 (Predict)" },
  { id: "run", title: "실행하기 (Run)" },
  { id: "investigate", title: "살펴보기 (Investigate)" },
  { id: "modify", title: "바꿔 보기 (Modify)" },
  { id: "make", title: "만들기 (Make)" },
] as const;

/** 처음에 주는 완성 코드 (예측 · 실행 · 살펴보기 · 바꿔 보기의 시작 코드 · 성찰) */
export const PROJECT_FILE = "project.py";
/** 바꿔 보기 ① ② ③ 의 정답 */
export const MODIFY_FILES = ["modify1.py", "modify2.py", "modify3.py"] as const;
/** 만들기의 시작 코드: 가져오기 · 핀 준비 · 함수는 그대로, 반복 안은 값을 읽는 줄과 쉬는 줄뿐 */
export const MAKE_FILE = "make.py";
/** 바꿔 보기에서 pulse 조합이 바꾸는 켜 두는 시간 */
const LONG_HOLD = 5;
/** 바꿔 보기에서 기준 숫자도 켜 두는 시간도 없는 조합이 바꾸는, 반복 사이 쉬는 시간 */
const SLOW = 1;
/** 바꿔 보기 ① ② ③ 의 시간(분) */
const MODIFY_MINUTES = [3, 3, 3];
/** 바꿔 보기 ② ③ 의 설명 끝에 붙는 말: 단계마다 처음 코드에서 시작한다 */
const START_AGAIN = "앞 단계에서 바꾼 것은 여기로 넘어오지 않아요. 이 단계도 **처음 코드**에서 시작해요.";

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const noComment = (line: string) => line.replace(/\s+#.*$/, "").trim();
const names = (list: readonly ProjectModule[]) => both(list.map((m) => m.name));
/** 선택지의 정답이 늘 첫째가 아니게 n 칸 돌린다 (조합마다 늘 같은 순서) */
const rotate = <T>(list: readonly T[], n: number): T[] => list.map((_, k) => list[(k + n) % list.length]);

/** 그 부품이 쓰는 핀을 말로: 「Trig → 13번 · Echo → 12번」 */
export function pinText(m: ProjectModule, r: Recipe): string {
  const pins = r.pins.get(m.id) ?? {};
  if (m.id === "boardled") return "보드에 달려 있어요 (선이 필요 없어요)";
  const rows = m.needs.length ? m.needs.map((n) => `${n.part} → ${pins[n.role]}번`) : [`SCL → ${pins.scl}번`, `SDA → ${pins.sda}번`];
  return [...rows, ...(m.power ? [`전원 ${m.power}`, "GND"] : []), ...(m.also ?? []).map(([part, to]) => `${part} → ${to}`)].join(" · ");
}

/** 핀 번호가 있는 첫 부품(출력 먼저)과 그 핀 대신 넣을 틀린 번호 */
function wrongPinOf(r: Recipe): { module: ProjectModule; role: string; pin: number } | null {
  const module = [...r.outputs, ...r.inputs].find((m) => m.needs.length);
  if (!module) return null;
  const need = module.needs[0];
  const used = new Set([...r.pins.values()].flatMap((p) => Object.values(p)));
  const pool: Record<PinKind, number[]> = { adc: [33, 32, 39, 36, 35, 34], digital: [19, 18, 5, 23, 17, 33], touch: [33, 32, 27, 14] };
  const pin = pool[need.kind].find((p) => !used.has(p));
  return pin === undefined ? null : { module, role: need.role, pin };
}

/** 조건 식 하나를 느슨한 정규식으로: 띄어쓰기는 자유, 부등호의 「같다」 는 있어도 없어도, `== 1` 은 `!= 0` 으로 써도 된다 */
function looseExpr(expr: string): string {
  return esc(expr)
    .replace(/ == ([01])$/, (_, n: string) => ` (?:== ${n}|!= ${1 - Number(n)})`)
    .replace(/ ([<>])=? /, " $1=? ")
    .replace(/ /g, " *");
}

/** 값 따라가기 문항: 값 하나를 넣었을 때 그 부품의 조건이 참인가 */
function traceOf(i: InputModule): { q: string; hit: boolean; hint: string } {
  if (i.id === "rfid") return { q: "등록하지 않은 카드를 대면 `card_uid(rc522) in allowed` 는 참일까요, 거짓일까요?", hit: false, hint: "`in allowed` 는 「allowed 목록 안에 들어 있으면」 이라는 뜻이에요" };
  if (i.threshold) {
    const th = i.threshold.value;
    return { q: `\`${i.show}\` 값이 딱 **${th}** 이면 \`${i.test(th)}\` 는 참일까요, 거짓일까요?`, hit: i.sim.hit(th, th), hint: "기호에 「같다(=)」 가 들어 있는지 보세요. 숫자를 넣어 소리 내어 읽어 봐요" };
  }
  // 기준 숫자가 없는 부품의 조건은 `… == 0` 이나 `… == 1` 꼴이다. 반대 값을 넣어 본다
  const on = Number(/== ([01])$/.exec(i.test(0))?.[1] ?? 1);
  return { q: `\`${i.show}\` 값이 **${1 - on}** 이면 \`${i.test(0)}\` 는 참일까요, 거짓일까요?`, hit: false, hint: "`==` 는 양쪽이 같을 때만 참이에요" };
}

/** 바꿔 보기 한 단계: 무엇을 바꾸는지 · 판정 · 정답 코드를 만드는 선택 */
type Change = { title: string; instructions: string; body: string; hint: string; rules: Rule[]; options: CodeOptions };

function build(r: Recipe): ProjectChapter {
  const final = buildCode(r);
  const [first] = r.inputs;
  const when = whenText(r);
  const sec = intervalOf(r);
  const target = r.inputs.find((i) => i.threshold) ?? null;
  const ifDo = r.inputs.length === 1 ? first.phrase.ifDo : `${r.op === "and" ? first.phrase.doing : first.phrase.orDoing} ${r.inputs[1].phrase.ifDo}`;
  const chain = (key: "seen" | "rest") => r.outputs.map((x, k) => (k < r.outputs.length - 1 ? x.phrase[`${key}And`] : x.phrase[key])).join(" ");
  const seen = chain("seen");
  const rest = chain("rest");
  const check = r.outputs.map((x) => x.phrase.check).join(", ");
  const title = r.title;
  const shout = first.phrase.shout;
  const modules = recipeModules(r);
  const picked = modules.filter((m) => m.id !== "boardled");
  const lines = final.code.split("\n");
  const pinsOf = (m: ProjectModule) => r.pins.get(m.id) ?? {};
  const hasCard = r.inputs.some((i) => i.id === "rfid");
  const hasPir = r.inputs.some((i) => i.id === "pir");
  const hasPrint = final.code.includes("    print(");

  /* ---------- 우리말 ↔ 코드 (만들기의 설계 · 번역표) ---------- */
  const [onWord, offWord] = first.words;
  const translation: [string, string][] = [
    ...r.inputs.map((i): [string, string] => [i.read ? i.phrase.readLine : i.phrase.condLine.replace("__", String(thresholdOf(i))), i.read ? noComment(i.read(pinsOf(i)).code.slice(-1)[0]).replace(/^.*= /, "") : i.test(thresholdOf(i))]),
    ["만약 ~면", "if"],
    ...(r.op ? [[r.op === "and" ? "그리고" : "또는", r.op] as [string, string]] : []),
    ...(r.pulse ? [] : [["아니면", "else"] as [string, string]]),
    ...r.outputs.flatMap((x): [string, string][] => [[x.phrase.onLine, x.on(pinsOf(x), onWord).join(" · ")], [x.phrase.offLine, x.off(pinsOf(x), offWord).join(" · ")]]),
    ["기다린다 · 쉰다", "time.sleep(초)"],
  ];
  const table = translation.map(([ko, py]) => `- ${ko} → \`${py}\``).join("\n");
  /** 처음 장치를 우리말 설계로: 조건 · 맞을 때 할 일 · 되돌리는 일 */
  const condKo = r.inputs.map((i) => i.phrase.condLine.replace("__", String(thresholdOf(i)))).join(r.op === "and" ? " 그리고 " : " 또는 ");
  const onKo = r.outputs.map((x) => x.phrase.onLine).join(" → ");
  const offKo = r.outputs.map((x) => x.phrase.offLine).join(" → ");

  /* ---------- 1부 예측하기 ---------- */
  const predictBlanks: { q: string; unit?: string; hint?: string }[] = [
    { q: `${ifDo} 어떻게 될까요?`, hint: "`if` 로 시작하는 줄 바로 아래, 안쪽으로 들여 쓴 줄들을 읽어 보세요." },
    ...(target ? [{
      q: `${r.inputs.length > 1 ? `${attach(target.name, "의")} 값이` : "값이"} 얼마일 때부터 움직일까요? 기준이 되는 숫자를 코드에서 찾아 적어요.`,
      ...(target.threshold!.unit ? { unit: target.threshold!.unit } : {}),
      hint: "`if` 로 시작하는 줄에 숫자가 있어요. 그 숫자보다 클 때인지 작을 때인지도 보세요.",
    }] : []),
    r.pulse
      ? { q: "한 번 움직인 뒤 가만히 두면 어떻게 될까요? 몇 초 뒤일까요?", hint: "`if` 안의 `time.sleep` 과 그 아래 줄을 읽어 보세요." }
      : { q: "그만두고 가만히 두면 어떻게 될까요?", hint: "`else:` 아래 줄을 읽어 보세요. `else` 는 「아니면」 이에요." },
    ...(r.op ? [{ q: "두 조건 가운데 하나만 맞으면 어떻게 될까요?", hint: "`if` 줄에 `and` 가 있는지 `or` 가 있는지 보세요. `and` 는 「그리고」, `or` 는 「또는」 이에요." }] : []),
    ...(hasPrint ? [{ q: "실행하는 동안 창에는 무엇이 찍힐까요?", hint: "`print(` 로 시작하는 줄을 찾아보세요." }] : []),
  ];
  // 물음이 둘뿐인 조합(기준 숫자도 창에 찍는 값도 없는 카드 · 사람 감지)은 코드의 짜임을 하나 더 묻는다
  if (predictBlanks.length < 3) predictBlanks.push({ q: "이 코드는 한 번만 하고 끝날까요, 계속 되풀이할까요? 그렇게 생각한 줄도 적어요.", hint: "`while True:` 는 「끝없이 되풀이한다」 는 뜻이에요." });

  /* ---------- 3부 살펴보기: 읽기 문항 ---------- */
  type ReadQ = { kind: "number"; q: string; answer: number; hint?: string } | { kind: "choice"; q: string; options: string[]; answer: number; hint?: string } | { kind: "line"; q: string; answer: number; hint?: string };
  const choice = (q: string, options: string[], shift: number, hint: string, answer = 0): ReadQ => {
    const turned = rotate(options, shift);
    return { kind: "choice", q, options: turned, answer: turned.indexOf(options[answer]), hint };
  };
  const trace = traceOf(first);
  const [x0] = r.outputs;
  const readQs: ReadQ[] = [
    { kind: "line", q: `「${when}」 인지 판단하는 줄은 몇 번째 줄인가요?`, answer: final.at.cond, hint: "`if` 로 시작하는 줄이에요" },
    choice(trace.q, ["참이에요. 그래서 if 아래에 들여 쓴 줄들을 해요", "거짓이에요. 그래서 if 아래에 들여 쓴 줄들을 건너뛰어요"], 0, trace.hint, trace.hit ? 0 : 1),
    ...(r.op ? [choice(
      `첫째 조건은 참인데 둘째 조건은 거짓이에요. \`${final.cond}\` 전체는 참일까요, 거짓일까요?`,
      ["참이에요", "거짓이에요"], 0, "`and` 는 둘 다 참이어야 참이고, `or` 는 하나만 참이어도 참이에요", r.op === "or" ? 0 : 1,
    )] : []),
    choice(
      `조건이 맞았을 때 가장 먼저 하는 일(${final.at.firstOn}번째 줄)은 무엇인가요?`,
      [x0.phrase.onCard, x0.phrase.offCard, `${sec}초 쉬었다가 다시 확인해요`], final.at.firstOn, "그 줄 끝의 `#` 뒤나, 그 이름을 준비한 줄을 찾아 읽어 보세요",
    ),
    final.at.hold !== null
      ? { kind: "line", q: `조건이 맞았을 때 그대로 두는 시간(${HOLD}초)을 바꾸려면 몇 번째 줄을 고쳐야 하나요?`, answer: final.at.hold, hint: "`if` 안에서 기다리는 줄을 찾아보세요" }
      : { kind: "line", q: "얼마나 자주 확인할지 바꾸려면 몇 번째 줄을 고쳐야 하나요?", answer: final.at.sleep, hint: "반복이 한 바퀴 끝날 때 쉬는 줄을 찾아보세요" },
    r.pulse
      ? choice(
        `\`if\` 안의 \`time.sleep(${HOLD})\` 줄을 지우고 실행하면 어떻게 될까요?`,
        ["움직이자마자 바로 되돌아가서 거의 보이지 않아요", "한 번 움직이면 되돌아가지 않고 그대로 있어요", "빨간 글씨(오류)가 뜨고 프로그램이 멈춰요"], final.at.sleep, "지운 줄이 하던 일을 떠올려 보세요. 그 줄이 없으면 바로 다음 줄로 넘어가요",
      )
      : choice(
        "`else:` 와 그 아래에 들여 쓴 줄을 모두 지우고 실행하면 어떻게 될까요?",
        ["조건이 한 번 맞은 뒤로는, 조건이 맞지 않아도 처음 모습으로 돌아가지 않아요", "빨간 글씨(오류)가 뜨고 프로그램이 멈춰요", "아무것도 달라지지 않아요"], final.at.sleep, "지운 줄이 하던 일을 떠올려 보세요. 그 일을 대신 해 줄 줄이 남아 있나요?",
      ),
  ];

  /* ---------- 3부 살펴보기: 심어 둔 고장 ---------- */
  const firstOnLine = noComment(lines[final.at.firstOn - 1]);
  const sleepLine = noComment(lines[final.at.sleep - 1]);
  const wrong = wrongPinOf(r);
  const symptoms = [
    {
      title: "거꾸로 움직여요",
      code: buildCode(r, { flip: true }).code,
      question: r.inputs.length === 1
        ? `에러는 없어요. 그런데 ${ifDo} 가만히 있고, ${first.id === "rfid" ? "등록하지 않은 카드를 댈 때" : "그러지 않을 때"} 움직여요. 아까 실행한 코드는 이렇지 않았어요. 조건을 정하는 줄을 한 글자씩 살펴보세요. 어디가 반대인가요?`
        : `에러는 없어요. 그런데 ${josa(first.name, "이/가")} 아까와 반대로 반응해요. 조건을 정하는 줄을 한 글자씩 살펴보세요. 어디가 반대인가요?`,
      rules: [{ hasLine: { text: `if ${final.cond}:`, inside: "loop" as const }, fail: "조건 줄의 방향이 아까 실행한 코드와 같은가요?" }],
      answer: { fix: `조건 줄을 \`if ${final.cond}:\` 로 고쳐요.`, code: final.code },
    },
    {
      title: "빨간 글씨(오류)가 떠요",
      code: buildCode(r, { dedent: true }).code,
      question: "빨간 글씨가 몇 번째 줄이라고 하나요? 그 줄이 if 안에 있으려면 무엇이 빠졌나요?",
      rules: [{ codeMatches: `^( *)if ${esc(final.cond)}:\\n\\1 +${esc(firstOnLine)}`, fail: "빨간 글씨가 몇 번째 줄이라고 하나요?" }],
      answer: { fix: `\`${firstOnLine}\` 줄 앞에 칸(스페이스 4칸)을 더 띄워 \`if\` 안으로 들여 써요.`, code: final.code },
    },
    wrong
      ? (() => {
        const good = wrong.module.setup(pinsOf(wrong.module)).flatMap((s) => s.code).map(noComment);
        const bad = wrong.module.setup({ ...pinsOf(wrong.module), [wrong.role]: wrong.pin }).flatMap((s) => s.code).map(noComment);
        const line = good.find((l, k) => l !== bad[k])!;
        const out = wrong.module.role === "output";
        return {
          title: out ? `에러는 없는데 ${josa(wrong.module.name, "이/가")} 꼼짝도 안 해요` : `에러는 없는데 ${wrong.module.name} 값이 바뀌지 않아요`,
          code: buildCode(r, { wrongPin: { module: wrong.module.id, role: wrong.role, pin: wrong.pin } }).code,
          question: "에러 없이 안 움직이면 배선과 핀 번호부터 봐요. 코드의 핀 번호와 핀 연결표의 번호를 하나씩 짝지어 보세요. 어디가 다른가요?",
          rules: [{ hasLine: { text: line }, fail: `${attach(wrong.module.name, "의")} 핀 번호가 핀 연결표와 같은가요?` }],
          answer: { fix: `핀 연결표대로 \`${line}\` 로 고쳐요.`, code: final.code },
        };
      })()
      : {
        title: "에러는 없는데 한참 있다가 반응해요",
        code: buildCode(r, { sleep: 30 }).code,
        question: "반복이 한 바퀴 돌 때마다 얼마나 쉬나요? 반복의 마지막 줄을 찾아 아까 실행한 코드의 숫자와 견줘 보세요.",
        rules: [{ hasLine: { text: sleepLine, inside: "loop" as const }, fail: "반복 끝에서 몇 초를 쉬기로 했죠?" }],
        answer: { fix: `반복 끝의 쉬는 줄을 \`${sleepLine}\` 로 고쳐요.`, code: final.code },
      },
  ];

  /* ---------- 4부 바꿔 보기: 숫자 → 조건의 방향 → 줄 더하기 ---------- */
  const holdChange: Change = {
    title: "켜 두는 시간 바꾸기",
    instructions: `조건이 맞았을 때 그대로 두는 시간을 **${HOLD}초**에서 **${LONG_HOLD}초**로 바꿔요.\n- 바꿀 줄은 한 줄, 숫자 하나예요\n- 고치기 전에 먼저 말해 봐요: 실행하면 무엇이 달라질까요?`,
    body: "잘 되는 코드를 **조금만** 바꿔 봐요. 숫자 하나만 바꿔도 장치의 성격이 달라져요.\n\n고치기 전에 어떻게 달라질지 먼저 말하고, 실행해서 내 말이 맞았는지 봐요.",
    hint: "`if` 안에서 기다리는 줄(`time.sleep`)을 보세요",
    rules: [{ hasLine: { text: `time.sleep(${LONG_HOLD})`, inside: "if" }, fail: "켜 두는 시간을 몇 초로 바꾸기로 했죠?" }],
    options: { hold: LONG_HOLD },
  };
  const numberChange: Change = target
    ? {
      title: "숫자 하나 바꾸기",
      instructions: `${r.inputs.length > 1 ? `${attach(target.name, "의")} 기준 숫자를` : "조건의 기준 숫자를"} **${target.threshold!.value}**에서 **${target.threshold!.alt}**${particle(String(target.threshold!.alt), "으로/로")} 바꿔요.\n- 바꿀 줄은 한 줄, 숫자 하나예요\n- 고치기 전에 먼저 말해 봐요: 더 쉽게 움직일까요, 더 어렵게 움직일까요?`,
      body: holdChange.body,
      hint: "`if` 로 시작하는 줄의 숫자를 보세요",
      rules: [{ hasLine: { text: `if ${buildCode(r, { thresholds: { [target.id]: target.threshold!.alt } }).cond}:`, inside: "loop" }, fail: "조건의 기준 숫자를 몇으로 바꾸기로 했죠?" }],
      options: { thresholds: { [target.id]: target.threshold!.alt } },
    }
    : r.pulse
      ? holdChange
      : {
        title: "숫자 하나 바꾸기",
        instructions: `반복이 한 바퀴 돌 때마다 쉬는 시간을 **${sec}초**에서 **${SLOW}초**로 바꿔요.\n- 바꿀 줄은 한 줄, 숫자 하나예요\n- 고치기 전에 먼저 말해 봐요: 아주 잠깐만 조건이 맞았다가 풀리면 알아챌 수 있을까요?`,
        body: holdChange.body,
        hint: "반복이 한 바퀴 끝날 때 쉬는 줄(`time.sleep`)을 보세요",
        rules: [{ hasLine: { text: `time.sleep(${SLOW})`, inside: "loop" }, fail: "반복 끝에서 몇 초를 쉬기로 했죠?" }],
        options: { sleep: SLOW },
      };

  // 거꾸로 장치: 박수(아주 잠깐인 소리)는 거꾸로 해도 눈으로 볼 수 없어 다른 입력을 뒤집는다. 박수뿐이면 켜 두는 시간을 바꾼다
  const flipAt = r.inputs.findIndex((i) => i.id !== "sound");
  const flipChange: Change = flipAt < 0
    ? holdChange
    : (() => {
      const input = r.inputs[flipAt];
      const opposite = oppositeOf(input.id);
      const single = r.inputs.length === 1;
      const expr = input.test(thresholdOf(input));
      return {
        title: "거꾸로 장치 만들기",
        instructions: single
          ? `지금은 ${input.phrase.ifDo} ${seen}. 이번에는 **거꾸로** 움직이게 바꿔요.\n- ${opposite.ifDo} ${seen}\n- ${input.phrase.ifDo} ${r.pulse ? "아무 일도 일어나지 않아요" : rest}\n- 조건 줄의 한 곳만 바꾸면 돼요`
          : `조건이 두 개예요. 그 가운데 **${input.name} 쪽 조건만** 거꾸로 바꿔요. 다른 조건은 그대로 둬요.\n- 지금: ${input.phrase.when} 맞는 조건 (\`${expr}\`)\n- 바꾼 뒤: ${opposite.when} 맞는 조건\n- 조건 줄의 한 곳만 바꾸면 돼요`,
        body: `살펴보기에서 고친 「거꾸로 움직여요」 고장을 기억하나요? 이번에는 **일부러** 거꾸로 만들어요. 같은 코드가 어떤 문제에서는 고장이고, 다른 문제에서는 딱 맞는 답이에요.\n\n고치기 전에 어떻게 달라질지 먼저 말하고, 실행해서 내 말이 맞았는지 봐요.${single && input.id === "pir" ? `\n\n거꾸로 만든 장치는 조건이 오래 맞아 있어서, ${HOLD}초마다 잠깐 되돌아갔다가 다시 움직여요. 왜 그럴지도 생각해 보세요.` : ""}`,
        hint: input.id === "rfid"
          ? "`in` 은 「목록에 들어 있으면」 이에요. 그 앞에 `not` 을 쓰면 뜻이 반대가 돼요"
          : input.threshold ? `\`${expr}\` 의 부등호가 어느 쪽을 보고 있나요? 반대쪽으로 돌려 보세요` : `\`${expr}\` 의 숫자가 무엇이 되면 반대일까요?`,
        rules: [{
          codeMatches: `^ +if +${r.inputs.map((i, k) => looseExpr(k === flipAt ? i.flipped(thresholdOf(i)) : i.test(thresholdOf(i)))).join(` +${r.op} +`)} *:`,
          fail: single ? "조건 줄의 방향을 거꾸로 바꿨나요?" : `${input.name} 쪽 조건만 거꾸로 바꿨나요? 다른 조건은 그대로인가요?`,
        }],
        options: { flip: flipAt, when: single ? opposite.when : `${input.name} 쪽만 거꾸로: ${opposite.when}` },
      };
    })();

  const addChange: Change = {
    title: "알림 한 줄 더하기",
    instructions: `${when} 창에 **'${shout}'** ${particle(shout.replace(/[!?.~]+$/, ""), "이/가") === "이" ? "이라고도" : "라고도"} 찍어 주세요.\n- 조건이 맞을 때만 찍혀야 해요\n- 고치기 전에 먼저 말해 봐요: 그 줄을 \`if\` 안에 쓰는 것과 밖에 쓰는 것은 무엇이 다를까요?`,
    body: `이번에는 줄을 **하나 더** 써요. 같은 줄이라도 어디에 쓰느냐(들여쓰기)에 따라 언제 실행되는지가 달라져요.\n\n고치기 전에 어떻게 달라질지 먼저 말하고, 실행해서 내 말이 맞았는지 봐요.`,
    hint: `print("${shout}") 는 if 아래에 한 칸 더 들여 써요`,
    rules: [{ hasLine: { text: `print("${shout}")`, inside: "if" }, fail: `조건이 맞을 때만 찍히려면 '${shout}' 를 찍는 줄이 어디 안에 있어야 하죠?` }],
    options: { shout: true },
  };
  const changes = [numberChange, flipChange, addChange];
  const modifySteps = changes.map((c, k) => ({
    id: `modify${k + 1}`, type: "mission" as const, title: `바꿔 보기 ${"①②③"[k]} — ${c.title}`, minutes: MODIFY_MINUTES[k],
    body: k === 0 ? c.body : `${c.body}\n\n${START_AGAIN}`,
    todo: ["고치기 전에 어떻게 달라질지 먼저 말해 보기", "코드를 고치고 **채점하기** 누르기", "실행해서 내 말대로 됐는지 보기"],
    instructions: c.instructions,
    code: PROJECT_FILE,
    hint: c.hint,
    rules: c.rules,
    answerCode: MODIFY_FILES[k],
  }));

  /* ---------- 5부 만들기 ---------- */
  const ideas = [
    `**깜빡 알림**: ${when} 「${x0.phrase.onLine}」${particle(x0.phrase.onLine, "과/와")} 「${x0.phrase.offLine}」${particle(x0.phrase.offLine, "을/를")} 번갈아 세 번 되풀이하는 장치`,
    `**느긋한 장치**: ${when} 바로 움직이지 않고, 2초 기다렸다가 움직이는 장치`,
    ...(r.pulse ? [] : [`**끈질긴 장치**: ${when} 움직이고, 조건이 풀려도 5초 동안은 그대로 있는 장치`]),
    ...(r.outputs.length === 2 ? [`**엇갈린 장치**: ${josa(r.outputs[0].name, "은/는")} 조건이 맞을 때, ${josa(r.outputs[1].name, "은/는")} 맞지 않을 때 움직이는 장치`] : []),
  ];
  /** 그 부품을 코드에서 읽는 식 · 움직이는 함수 이름 (만들기 판정: 고른 부품을 모두 썼는가) */
  const readExpr = (i: InputModule) => (i.read ? noComment(i.read(pinsOf(i)).code.slice(-1)[0]).replace(/^.*= /, "") : i.id === "rfid" ? "card_uid(rc522)" : i.show);
  const makeRules: Rule[] = [
    { codeMatches: "^while True:\\n(?: .*\\n)* +if .+:", fail: "계속 살펴보다가(while True) 조건이 맞을 때만(if) 움직이게 했나요?" },
    ...r.inputs.map((i): Rule => ({ codeMatches: `^ +.*${esc(readExpr(i))}`, fail: `${josa(i.name, "을/를")} 읽는 줄이 반복 안에 있나요?` })),
    ...r.outputs.map((x): Rule => ({ codeMatches: `^ +${esc(x.on(pinsOf(x), onWord)[0].replace(/\(.*$/, ""))}\\(`, fail: `${josa(x.name, "을/를")} 쓰는 줄이 조건(if) 안에 있나요?` })),
  ];

  const chapter = {
    id: r.id,
    order: 1000,
    title,
    track: "project",
    label: "J0",
    sessions: 2,
    prerequisites: [...new Set(picked.map((m) => m.lesson))],
    subtitle: `${picked.map((m) => m.name).join(" + ")}`,
    summary: `내가 고른 부품 **${names(r.inputs)}**${r.picked.length ? `, **${names(r.picked)}**` : ""}${particle(r.picked.length ? r.picked[r.picked.length - 1].name : r.inputs[r.inputs.length - 1].name, "으로/로")} 하는 프로젝트예요. 주어진 코드를 **예측**하고 **실행**해 본 뒤, **살펴보고 바꿔 보고**, 마지막에는 같은 부품으로 나만의 장치를 **만들어요**.`,
    materials: [
      { name: "ESP32 보드", note: "마이크로 USB 선으로 PC 와 연결" },
      ...modules.map((m) => ({ name: m.name, note: pinText(m, r) })),
      ...[...new Set(modules.flatMap((m) => m.extras ?? []))].map((name) => ({ name })),
      { name: "듀폰선", note: "핀 연결표의 줄 수만큼" },
      { name: "USB 선", note: "배선할 때는 빼 두기" },
    ],
    goals: {
      content: `${attach(names(r.inputs), "의")} 값을 if 로 판단해 ${josa(names(r.outputs), "을/를")} 제어한다`,
      thinking: "코드를 읽고 예측한 뒤 실행해 견주고, 줄마다 하는 일을 따져 보고, 조금씩 바꿔 본 다음, 같은 부품으로 나만의 장치를 설계해 만든다",
    },
    successCriteria: [
      "실행하기 전에 코드를 읽고 무슨 일이 일어날지 말할 수 있다",
      target ? "기준 숫자를 바꾸면 무엇이 달라지는지 말할 수 있다" : "언제 켜지고 언제 꺼지는지 코드의 줄을 짚어 말할 수 있다",
      "같은 부품으로 나만의 장치를 설계하고 코드로 만들 수 있다",
    ],
    parts: [
      [
        {
          id: "predict", type: "predict", title: "예측하기 — 코드만 읽고 맞혀 보기", minutes: 4,
          body: `오늘은 정해진 수업이 아니라 **내가 고른 부품**으로 프로젝트를 해요. 이 부품들로 만든 「**${title}**」 코드가 이미 준비돼 있어요.\n\n- 알아채는 부품: **${names(r.inputs)}**\n- 움직이는 부품: **${names(r.outputs)}**\n\n아직 배선도 실행도 하지 않아요. 코드를 **읽기만 하고** 어떻게 될지 먼저 예측해 적어요. 모르는 줄이 있어도 괜찮아요. 줄 끝의 \`#\` 뒤에 적힌 우리말이 실마리예요.\n\n틀린 예측도 좋은 예측이에요. 다음 단계에서 실행해 보고 견줄 거예요.`,
          todo: ["코드를 처음부터 끝까지 읽기", "물음마다 예측을 적기", "그렇게 생각한 줄을 코드에서 찾아 두기"],
          code: PROJECT_FILE,
          blanks: predictBlanks,
        },
      ],
      [
        {
          id: "run", type: "run", title: "배선 · 실행 — 예측이 맞았을까?", minutes: 12,
          body: `이제 부품을 보드에 잇고 코드를 실행해요. 안내 칸의 **부품과 배선**을 펼치면 **3D 모형**과 **핀 연결표**가 있어요. 부품마다 꽂는 법은 그 부품을 배운 수업의 그림과 같고, 핀 번호만 연결표를 따라요.\n\n**USB 를 뺀 상태에서** 꽂고, **GND 선을 가장 먼저** 꽂아요. 다 꽂으면 짝에게 "검사관"이 되어 달라고 해요.${hasCard ? "\n\n코드의 `allowed` 에는 예시 카드 번호가 들어 있어요. **내 카드 번호**로 바꿔야 움직여요(카드 번호 읽는 법은 RFID 수업에서 했어요)." : ""}${hasPir ? "\n\n사람 감지 센서는 전기를 넣고 **30초쯤** 지나야 제대로 알아채요. 그래서 코드가 처음에 30초를 기다려요." : ""}\n\n실행하는 동안 3D 모형도 실물을 따라 움직여요. ${ifDo} 무슨 일이 일어나는지 보고, **예측하기에서 적은 답과 하나씩 견줘요.** 맞았는지보다 어디가 달랐는지가 더 중요해요.`,
          todo: ["USB 를 뺀 채 핀 연결표대로 부품 잇기", "**보드 연결** → **실행** 누르기", `${ifDo} ${check} 보기`, "내 예측과 같은지 하나씩 견주기"],
          code: PROJECT_FILE,
          expected: `코드를 실행하고 ${ifDo} ${seen}. ${r.pulse ? `${HOLD}초 뒤에는 ${rest}.` : `그만두면 ${rest}.`}`,
          codeNotes: final.cards.filter((c) => !c.given).slice(0, 8).map((c) => ({ line: c.from, note: c.text })),
        },
        {
          id: "compare", type: "problem", label: "견주기", title: "예측과 견주기 — 무엇이 같고 달랐나요?", minutes: 3,
          body: "방금 본 것을 **예측하기에서 적은 답**과 견줘요. 예측이 기억나지 않으면 단계 목록에서 예측하기를 다시 열어 봐도 좋아요.\n\n예측은 맞히려고 하는 게 아니에요. 예측과 실제가 **달랐던 곳**이 바로 코드를 더 살펴볼 곳이에요.",
          todo: ["예측과 같았던 것 적기", "예측과 달랐던 것 적기", "그 일이 일어나는 까닭을 코드에서 찾아 적기"],
          questions: [
            "예측과 **같았던 것**은 무엇인가요?",
            "예측과 **달랐던 것**은 무엇인가요? 모두 맞았다면 실행해 보고 새로 알게 된 것을 적어요.",
            "코드의 어느 줄을 보면 방금 본 일이 일어나는 까닭을 알 수 있나요? 그 줄에 적힌 말을 옮겨 적어도 좋아요.",
          ],
        },
      ],
      [
        {
          id: "investigate", type: "readcheck", title: "코드 살펴보기 — 줄마다 무슨 일을 할까?", minutes: 5,
          body: "실행해 본 코드를 이제 **천천히 뜯어봐요.** 값 하나를 넣어 따라가 보고, 줄이 하는 일을 따져 보고, 줄을 지우면 어떻게 될지도 생각해요.\n\n코드를 손가락으로 짚으며 소리 내어 읽으면 훨씬 쉬워요. 실행해 본 코드를 \"이게 무슨 뜻인지\" 말할 수 없으면 다음으로 넘어가지 않는 게 약속이에요.",
          todo: ["코드를 한 줄씩 읽기", "문항에 답하고 **확인** 누르기", "틀린 문항은 그 줄을 다시 읽고 고치기"],
          code: PROJECT_FILE,
          questions: readQs,
        },
        {
          id: "debug", type: "debug", title: "디버깅 — 증상에서 원인으로", minutes: 8,
          body: "누군가 코드를 한 군데씩 고장 냈어요. 바로 고치지 말고 **증상을 보고 어디부터 볼지** 먼저 정해요. 에러 없이 이상하면 배선과 숫자부터, 빨간 글씨가 뜨면 그 줄 번호부터 봐요.",
          todo: ["증상마다 \"왜 이런 증상일까?\" 에 내 생각 적고 저장", "편집기에서 고장 난 곳을 고치고 **채점하기**", "세 증상을 모두 고치기"],
          symptoms,
        },
      ],
      modifySteps,
      [
        {
          id: "problem", type: "problem", title: "문제 정의 — 나만의 장치 정하기", minutes: 3,
          body: `이제 마지막, **만들기**예요. 같은 부품(${picked.map((m) => m.name).join(" · ")})으로 「${title}」${particle(title, "과/와")} **다르게 움직이는 나만의 장치**를 만들어요. 이번에는 코드를 내가 직접 써요.\n\n먼저 무엇을 만들지 정해요. 떠오르지 않으면 아래에서 하나를 골라 내 생각을 보태도 좋아요.\n\n${ideas.map((t) => `- ${t}`).join("\n")}\n\n바꿔 보기에서 해 본 것을 섞어도 좋아요. 다만 하나는 **새로운 동작**이어야 해요.\n\n아직 코드는 쓰지 않아요. 활동 칸의 세 질문에 내 생각을 한두 문장으로 적어요. 정답은 없어요.`,
          todo: ["만들 장치를 하나 정하기", "세 질문에 내 생각을 한두 문장씩 적기", "다 적으면 **완료** 누르기"],
          questions: [
            "같은 부품으로 만들 **나만의 장치**는 무엇인가요? 어디에, 누구를 위해 놓을 건가요?",
            `처음 장치 「${title}」${particle(title, "과/와")} **무엇이 다르게** 움직이나요?`,
            "다 만든 뒤 잘 되는지 어떻게 확인할 건가요? \"무엇을 하면 무엇이 보여야 한다\" 처럼 적어요.",
          ],
        },
        {
          id: "analysis", type: "analysis", title: "조건 분석 — 세 칸 보드", minutes: 4,
          body: `내 장치가 하는 일을 **세 덩어리**로 나눠 봐요. 부품 이름 대신 "무엇을" 알고, 정하고, 해야 하는지를 적어요.\n\n- **알아야 할 것**: 장치가 바깥에서 알아내야 하는 것\n- **정해야 할 것**: 사람(우리)이 미리 정해 줘야 하는 것\n- **해야 할 것**: 장치가 실제로 하는 행동\n\n예시 답은 **처음 장치**(「${title}」)의 세 칸이에요. 같은 부품을 쓰니 "알아야 할 것"은 비슷하고, "정해야 할 것"과 "해야 할 것"에는 내 장치에만 있는 것이 있을 거예요.`,
          todo: ["내 장치를 세 칸으로 나눠 적기", "예시 답(처음 장치)을 열어 내 답과 견주기", "내 장치에만 있는 것을 찾아 짝에게 말하기"],
          answer: {
            know: r.inputs.map((i) => i.phrase.know),
            decide: [...r.inputs.flatMap((i) => (i.phrase.decide ? [i.phrase.decide] : [])), ...(r.pulse ? ["몇 초 동안 켜 둘지"] : []), "얼마나 자주 확인할지"],
            act: r.outputs.map((x) => x.phrase.act),
          },
        },
        {
          id: "design", type: "problem", label: "우리말 설계", title: "우리말 설계 — 코드 전에 우리말로", minutes: 4,
          body: `코드를 쓰기 전에 **우리말로 먼저** 설계해요. 영어와 코드는 아직 금지!\n\n세 칸 보드의 "알아야 할 것"은 **재기**, "정해야 할 것"은 **숫자**, "해야 할 것"은 **켜기 · 끄기**가 돼요. 활동 칸의 세 물음이 그대로 코드의 뼈대예요.${r.op ? `\n\n조건이 두 개면 **그리고(and)** 나 **또는(or)** 로 이어요. 그리고는 둘 다 맞을 때만, 또는은 하나만 맞아도 움직여요.` : ""}\n\n다음 단계에서 이 설계를 코드로 옮겨요. 그때 쓸 **번역표**예요.\n\n${table}\n\n설계를 종이에도 옮겨 적어 두면 코드를 쓸 때 보기 좋아요.`,
          todo: ["세 물음에 우리말로 답하기", "번역표에서 내 설계에 쓸 코드 찾아보기", "짝에게 내 설계를 읽어 주기"],
          questions: [
            `**만약 ~면**: 내 장치가 움직이는 조건을 우리말 한 줄로 적어요. 숫자가 필요하면 숫자도 정해요. (처음 장치: 만약 ${condKo})`,
            `**그러면**: 조건이 맞을 때 할 일을 차례대로 적어요. (처음 장치: ${onKo})`,
            r.pulse
              ? `**그다음**: 얼마나 기다렸다가 어떻게 되돌릴지 적어요. (처음 장치: ${HOLD}초 기다린다 → ${offKo})`
              : `**아니면**: 조건이 맞지 않을 때 할 일을 적어요. (처음 장치: ${offKo})`,
          ],
        },
        {
          id: "make", type: "mission", title: "만들기 — 내 손으로 코드 쓰기", minutes: 10,
          body: `우리말 설계를 한 줄씩 코드로 옮겨요. 번역표를 다시 적어 둘게요.\n\n${table}\n\n한꺼번에 다 쓰지 말고 **조금 쓰고 실행, 조금 쓰고 실행**해요. 막히면 처음 코드가 어떻게 생겼는지 떠올려 봐요.\n\n다 만들면 짝이나 선생님에게 1분 동안 설명해요. 무엇을 보고, 언제, 무엇을 하는 장치인가요?`,
          todo: ["우리말 설계를 한 줄씩 코드로 옮기기", "**채점하기** 로 빠진 것이 없는지 보기", "실행해서 내가 정한 대로 움직이는지 확인하기", "짝이나 선생님에게 내 장치 설명하기"],
          instructions: `앞에서 쓴 우리말 설계를 코드로 옮겨 **나만의 장치**를 만들어요.\n- 가져오기와 핀 준비는 되어 있어요. \`while True:\` 안을 내가 채워요\n- ${attach(names(r.inputs), "의")} 값을 보고 판단하는 \`if\` 가 있어야 해요\n- ${josa(names(r.outputs), "을/를")} ${r.outputs.length > 1 ? "모두" : "꼭"} 써야 해요\n- 처음 장치와 **다르게** 움직여야 해요`,
          code: MAKE_FILE,
          hint: "우리말 설계의 「만약 ~면」 은 if, 「아니면」 은 else 가 돼요. 할 일은 그 아래에 한 칸 더 들여 써요",
          rules: makeRules,
        },
        {
          id: "reflect", type: "reflect", title: "성찰 — 오늘 한 생각 쓰기", minutes: 5,
          body: "마지막으로 오늘 한 생각을 정리해요. 먼저 처음에 받은 코드의 빈칸에 알맞은 코드를 보기를 보고 직접 쓰고, 아래 네 질문에 답해요.\n\n막히면 **어디서 막혔나 → 무엇을 해 봤나 → 왜 그랬나 → 다음엔 어디부터 볼까** 순서로 떠올려 보세요.",
          todo: ["보기를 보고 빈칸에 알맞은 코드를 직접 쓰고 **확인** 누르기", "네 질문에 답하기", "짝에게 1분 동안 설명하기"],
          lineExplain: PROJECT_FILE,
          lineCards: final.cards,
          prompts: [
            "예측과 실제가 가장 달랐던 곳은 어디였나요? 코드의 어느 줄을 보고 까닭을 알았나요?",
            target ? "기준 숫자를 바꿨을 때 무엇이 달라졌나요? 내 장치라면 그 숫자를 얼마로 하고 싶나요?" : "조건을 거꾸로 하거나 숫자를 바꿨을 때 무엇이 달라졌나요? 어디에 쓰면 좋을까요?",
            "내가 만든 장치는 처음 장치와 무엇이 다른가요? 만들면서 가장 오래 막혔던 곳은 어디였고, 어떻게 풀었나요?",
            "다음에 코드가 안 되면 맨 먼저 어디를 볼 건가요? (예: 선이 맞게 꽂혔는지, 핀 번호, 빨간 글씨가 알려 주는 줄)",
          ],
        },
      ],
    ].map((steps, k) => ({ id: PRIMM_PARTS[k].id, title: `${k + 1}부 · ${PRIMM_PARTS[k].title}`, steps })),
  };
  const files = {
    [PROJECT_FILE]: final.code,
    ...Object.fromEntries(changes.map((c, k) => [MODIFY_FILES[k], buildCode(r, c.options).code])),
    [MAKE_FILE]: buildCode(r, { bare: true }).code,
  };
  return { ...ChapterSchema.parse(chapter), files };
}

/** 목록에 보일 한 줄 설명: 「가까이 오면 서보가 180도로 돌아 문이 열려요.」 */
export function projectBlurb(r: Recipe): string {
  const seen = r.outputs.map((x, k) => (k < r.outputs.length - 1 ? x.phrase.seenAnd : x.phrase.seen)).join(" ");
  return `${whenText(r)} ${seen}.`;
}

/** 지어 둔 챕터를 기억하는 개수: 조합이 1800가지가 넘어 다 기억하면 메모리가 커진다. 넘으면 가장 오래 안 쓴 것부터 버린다 */
export const CHAPTER_CACHE_MAX = 24;
const cache = new Map<string, ProjectChapter>();

/** 프로젝트 id → 챕터 (요즘 쓴 id 면 같은 객체). 프로젝트 id 가 아니면 undefined */
export function getProjectChapter(id: string): ProjectChapter | undefined {
  const hit = cache.get(id);
  if (hit) {
    // 방금 쓴 것을 맨 뒤로 (Map 은 넣은 차례를 지킨다)
    cache.delete(id);
    cache.set(id, hit);
    return hit;
  }
  const recipe = parseProjectId(id);
  if (!recipe) return undefined;
  const made = build(recipe);
  cache.set(id, made);
  if (cache.size > CHAPTER_CACHE_MAX) cache.delete(cache.keys().next().value!);
  return made;
}
