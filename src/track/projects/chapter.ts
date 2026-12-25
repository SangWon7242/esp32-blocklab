import { ChapterSchema, type Rule } from "../schema";
import { buildCode, HOLD, intervalOf, thresholdOf, whenText, type CodeOptions } from "./code";
import type { InputModule, PinKind, ProjectModule } from "./modules";
import { parseProjectId, recipeModules, type Recipe } from "./recipe";
import { attach, both, josa, particle } from "./words";

/*
 * 조합 → 챕터. 기존 수업과 같은 학습 단계를 쓴다:
 *   1부 기획하기: 문제 만나기 → 조건 분석 → 설계(우리말 → 블록)
 *   2부 만들고 고치기: 예측 → 실행 → 읽기 체크 → 바꿔 보기 미션 → 디버깅 → 성찰
 * 「코드로 다시 쓰기」 · 「고장 난 코드 고치기」 는 화면이 성찰 앞에 저절로 붙인다(rewrite.ts · bugHunt.ts).
 * 그림은 없다 — 작업대에는 시뮬레이션이, 배선 자리에는 핀 연결표가 온다(src/app/track/projects).
 */

type Parsed = ReturnType<typeof ChapterSchema.parse>;
export type ProjectChapter = Parsed & { files: Record<string, string> };

export const PROJECT_FILE = "project.py";
export const MISSION_FILE = "mission.py";
/** 바꿔 보기 미션에서 pulse 조합이 바꾸는 켜 두는 시간 */
const LONG_HOLD = 5;

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const noComment = (line: string) => line.replace(/\s+#.*$/, "").trim();
const names = (list: readonly ProjectModule[]) => both(list.map((m) => m.name));

/** 그 부품이 쓰는 핀을 말로: 「Trig → 13번 · Echo → 12번」 */
export function pinText(m: ProjectModule, r: Recipe): string {
  const pins = r.pins.get(m.id) ?? {};
  if (m.id === "boardled") return "보드에 달려 있어요 (선이 필요 없어요)";
  const rows = m.needs.length ? m.needs.map((n) => `${n.part} → ${pins[n.role]}번`) : [`SCL → ${pins.scl}번`, `SDA → ${pins.sda}번`];
  return [...rows, ...(m.power ? [`전원 ${m.power}`, "GND"] : []), ...(m.also ?? []).map(([part, to]) => `${part} → ${to}`)].join(" · ");
}

/** 바꿔 보기 미션이 무엇을 바꾸는지 */
function missionOf(r: Recipe): { options: CodeOptions; target: InputModule | null } {
  const target = r.inputs.find((i) => i.threshold) ?? null;
  if (target) return { options: { thresholds: { [target.id]: target.threshold!.alt }, shout: true }, target };
  return { options: { shout: true, ...(r.pulse ? { hold: LONG_HOLD } : {}) }, target: null };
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

function build(r: Recipe): ProjectChapter {
  const final = buildCode(r);
  const mission = missionOf(r);
  const answer = buildCode(r, mission.options);
  const [first] = r.inputs;
  const when = whenText(r);
  const sec = intervalOf(r);
  const th = first.threshold ? thresholdOf(first) : null;
  const ifDo = r.inputs.length === 1 ? first.phrase.ifDo : `${r.op === "and" ? first.phrase.doing : first.phrase.orDoing} ${r.inputs[1].phrase.ifDo}`;
  const chain = (key: "seen" | "rest") => r.outputs.map((x, k) => (k < r.outputs.length - 1 ? x.phrase[`${key}And`] : x.phrase[key])).join(" ");
  const seen = chain("seen");
  const rest = chain("rest");
  const check = r.outputs.map((x) => x.phrase.check).join(", ");
  const title = r.title;
  const shout = first.phrase.shout;
  const modules = recipeModules(r);

  /* ---------- 설계: 우리말 설계도 · 번역표 ---------- */
  const pseudo: { text: string; blank?: { answer: string | number } }[] = [{ text: "계속 반복한다" }];
  for (const i of r.inputs) if (i.read) pseudo.push({ text: i.phrase.readLine });
  r.inputs.forEach((i, k) => {
    const lead = k === 0 ? "만약" : r.op === "and" ? "그리고" : "또는";
    pseudo.push({ text: `${lead} ${i.phrase.condLine}`, ...(i.threshold ? { blank: { answer: `${i.threshold.value}${i.threshold.unit ? ` ${i.threshold.unit}` : ""}` } } : {}) });
  });
  for (const x of r.outputs) pseudo.push({ text: x.phrase.onLine });
  if (r.pulse) pseudo.push({ text: "__ 초 기다린다", blank: { answer: String(HOLD) } });
  else pseudo.push({ text: "아니면" });
  for (const x of r.outputs) pseudo.push({ text: x.phrase.offLine });
  pseudo.push({ text: "__ 초 쉬었다가 다시 확인한다", blank: { answer: String(sec) } });

  const [onWord, offWord] = first.words;
  const translation: [string, string][] = [
    ...r.inputs.map((i): [string, string] => [i.read ? i.phrase.readLine : i.phrase.condLine.replace("__", String(thresholdOf(i))), i.read ? noComment(i.read(r.pins.get(i.id) ?? {}).code.slice(-1)[0]).replace(/^.*= /, "") : i.test(thresholdOf(i))]),
    ["만약 ~면", "if"],
    ...(r.op ? [[r.op === "and" ? "그리고" : "또는", r.op] as [string, string]] : []),
    ...(r.pulse ? [] : [["아니면", "else"] as [string, string]]),
    ...r.outputs.flatMap((x): [string, string][] => [[x.phrase.onLine, x.on(r.pins.get(x.id) ?? {}, onWord).join(" · ")], [x.phrase.offLine, x.off(r.pins.get(x.id) ?? {}, offWord).join(" · ")]]),
    ["기다린다 · 쉰다", "time.sleep(초)"],
  ];

  /* ---------- 읽기 체크 ---------- */
  type ReadQ = { kind: "number"; q: string; answer: number; hint?: string } | { kind: "choice"; q: string; options: string[]; answer: number; hint?: string } | { kind: "line"; q: string; answer: number; hint?: string };
  const readQs: ReadQ[] = [{ kind: "line", q: `「${when}」 인지 판단하는 줄은 몇 번째 줄인가요?`, answer: final.at.cond, hint: "if 로 시작하는 줄이에요" }];
  if (th !== null) readQs.push({ kind: "number", q: "그 줄에서 기준이 되는 숫자는 얼마인가요?", answer: th, hint: "if 줄의 숫자를 보세요" });
  if (r.pulse) readQs.push({ kind: "number", q: "조건이 맞으면 몇 초 동안 그대로 두나요?", answer: HOLD, hint: "if 안의 time.sleep 을 보세요" });
  if (sec >= 0.1) readQs.push({ kind: "number", q: "반복이 한 바퀴 돌 때마다 마지막에 몇 초를 쉬나요?", answer: sec, hint: "while 안의 맨 마지막 줄을 보세요" });
  const pinned = r.outputs.find((x) => x.needs.length);
  if (pinned) {
    const pin = r.pins.get(pinned.id)![pinned.needs[0].role];
    const options = [...new Set([pin, 2, 34, 21])].slice(0, 3).sort((a, b) => a - b);
    if (readQs.length < 3) readQs.push({ kind: "choice", q: `${josa(pinned.name, "은/는")} 몇 번 핀에 이어져 있나요? (${pinned.needs[0].part})`, options: options.map((p) => `${p}번`), answer: options.indexOf(pin), hint: "핀을 준비하는 줄을 보세요" });
  }

  /* ---------- 바꿔 보기 미션 ---------- */
  const missionRules: Rule[] = [];
  const asks: string[] = [];
  if (mission.target) {
    const t = mission.target.threshold!;
    asks.push(`기준 숫자를 ${t.value}에서 ${t.alt}${particle(String(t.alt), "으로/로")} 바꾸고`);
    missionRules.push({ hasLine: { text: `if ${answer.cond}:`, inside: "loop" }, fail: "조건의 기준 숫자를 몇으로 바꾸기로 했죠?" });
  } else if (r.pulse) {
    asks.push(`켜 두는 시간을 ${HOLD}초에서 ${LONG_HOLD}초로 바꾸고`);
    missionRules.push({ hasLine: { text: `time.sleep(${LONG_HOLD})`, inside: "if" }, fail: "켜 두는 시간을 몇 초로 바꾸기로 했죠?" });
  }
  missionRules.push({ hasLine: { text: `print("${shout}")`, inside: "if" }, fail: `조건이 맞을 때만 찍히려면 '${shout}' 를 찍는 줄이 어디 안에 있어야 하죠?` });
  const instructions = `${asks.length ? `${asks[0]}, ` : ""}${when} 창에 '${shout}' 라고도 찍어 주세요.`;

  /* ---------- 디버깅 ---------- */
  const firstOnLine = noComment(final.code.split("\n")[final.at.firstOn - 1]);
  const wrong = wrongPinOf(r);
  const symptoms = [
    {
      title: "거꾸로 움직여요",
      code: buildCode(r, { flip: true }).code,
      question: r.inputs.length === 1
        ? `에러는 없어요. 그런데 ${ifDo} 가만히 있고, ${first.id === "rfid" ? "등록하지 않은 카드를 댈 때" : "그러지 않을 때"} 움직여요. 조건을 정하는 줄을 설계도와 한 글자씩 견줘 보세요. 어디가 반대인가요?`
        : `에러는 없어요. 그런데 ${josa(first.name, "이/가")} 설계와 반대로 반응해요. 조건을 정하는 줄을 설계도와 한 글자씩 견줘 보세요. 어디가 반대인가요?`,
      rules: [{ hasLine: { text: `if ${final.cond}:`, inside: "loop" as const }, fail: "조건 줄의 방향이 설계도와 같은가요?" }],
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
        const good = wrong.module.setup(r.pins.get(wrong.module.id) ?? {}).flatMap((s) => s.code).map(noComment);
        const bad = wrong.module.setup({ ...(r.pins.get(wrong.module.id) ?? {}), [wrong.role]: wrong.pin }).flatMap((s) => s.code).map(noComment);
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
        question: "반복이 한 바퀴 돌 때마다 얼마나 쉬나요? 반복의 마지막 줄을 찾아 설계도의 숫자와 견줘 보세요.",
        rules: [{ hasLine: { text: noComment(final.code.split("\n")[final.at.sleep - 1]), inside: "loop" as const }, fail: "반복 끝에서 몇 초를 쉬기로 했죠?" }],
        answer: { fix: `반복 끝의 쉬는 줄을 \`${noComment(final.code.split("\n")[final.at.sleep - 1])}\` 로 고쳐요.`, code: final.code },
      },
  ];

  const hasCard = r.inputs.some((i) => i.id === "rfid");
  const hasPir = r.inputs.some((i) => i.id === "pir");
  const chapter = {
    id: r.id,
    order: 1000,
    title,
    track: "project",
    label: "J0",
    sessions: 2,
    prerequisites: [...new Set(modules.filter((m) => m.id !== "boardled").map((m) => m.lesson))],
    subtitle: `${modules.filter((m) => m.id !== "boardled").map((m) => m.name).join(" + ")}`,
    summary: `내가 고른 부품 **${names(r.inputs)}**${r.picked.length ? `, **${names(r.picked)}**` : ""}${particle(r.picked.length ? r.picked[r.picked.length - 1].name : r.inputs[r.inputs.length - 1].name, "으로/로")} 만드는 프로젝트예요. ${when} ${seen}.`,
    materials: [
      { name: "ESP32 보드", note: "마이크로 USB 선으로 PC 와 연결" },
      ...modules.map((m) => ({ name: m.name, note: pinText(m, r) })),
      ...[...new Set(modules.flatMap((m) => m.extras ?? []))].map((name) => ({ name })),
      { name: "듀폰선", note: "핀 연결표의 줄 수만큼" },
      { name: "USB 선", note: "배선할 때는 빼 두기" },
    ],
    goals: {
      content: `${attach(names(r.inputs), "의")} 값을 if 로 판단해 ${names(r.outputs)}${particle(names(r.outputs), "을/를")} 제어한다`,
      thinking: "문제를 알아야 할 것 · 정해야 할 것 · 해야 할 것으로 나누고, 우리말 설계를 코드로 옮기고, 증상에서 원인을 역추적한다",
    },
    successCriteria: [
      "내 프로젝트가 무엇을 보고 무엇을 하는지 내 말로 설명할 수 있다",
      th !== null ? "기준 숫자를 내가 정하고 그 이유를 말할 수 있다" : "언제 켜지고 언제 꺼지는지 코드의 줄을 짚어 말할 수 있다",
      "오류가 났을 때 어디부터 봐야 할지 안다",
    ],
    parts: [
      {
        id: "part1",
        title: "1부 · 기획하기",
        steps: [
          {
            id: "problem", type: "problem", title: "문제 만나기 — 무엇을 만들까?", minutes: 5,
            body: `오늘은 정해진 수업이 아니라 **내가 고른 부품**으로 프로젝트를 해요. 고른 부품으로 만들 것은 「**${title}**」${particle(title, "이/가")} 될 거예요.\n\n- 알아채는 부품: **${names(r.inputs)}**\n- 움직이는 부품: **${names(r.outputs)}**\n\n아직 코드도 배선도 없어요. 활동 칸의 세 질문에 **내 생각을 한두 문장**으로 적어 보세요. 정답은 없고, 틀려도 괜찮아요.`,
            todo: ["세 질문에 내 생각을 한두 문장씩 적기", "다 적으면 **완료** 누르기"],
            questions: [
              `「${title}」${particle(title, "을/를")} 실제로 쓴다면 어디에, 누구를 위해 놓으면 좋을까요?`,
              first.phrase.decide
                ? `${first.phrase.decide}는 사람이 정해 줘야 해요. 어떻게 정하면 좋을까요? 왜 그렇게 생각하나요?`
                : r.pulse ? `${when} 얼마나 오래 켜 두면 좋을까요? 왜 그렇게 생각하나요?` : `${when} 바로 움직여야 할까요, 조금 기다렸다 움직여야 할까요? 왜 그렇게 생각하나요?`,
              "이 장치가 엉뚱할 때 켜지거나, 켜져야 할 때 안 켜지면 어떤 일이 생길까요?",
            ],
          },
          {
            id: "analysis", type: "analysis", title: "조건 분석 — 세 칸 보드", minutes: 6,
            body: `「${title}」${particle(title, "이/가")} 하는 일을 **세 덩어리**로 나눠 봐요. 부품 이름 대신 "무엇을" 알고, 정하고, 해야 하는지를 적어요.\n\n- **알아야 할 것**: 장치가 바깥에서 알아내야 하는 것\n- **정해야 할 것**: 사람(우리)이 미리 정해 줘야 하는 것\n- **해야 할 것**: 장치가 실제로 하는 행동`,
            todo: ["세 칸에 각각 하나 이상 적기", "예시 답을 열어 내 답에도 있는 항목에 체크하기", "빠진 것이 있으면 내 칸에 덧붙이기"],
            answer: {
              know: r.inputs.map((i) => i.phrase.know),
              decide: [...r.inputs.flatMap((i) => (i.phrase.decide ? [i.phrase.decide] : [])), ...(r.pulse ? ["몇 초 동안 켜 둘지"] : []), "얼마나 자주 확인할지"],
              act: r.outputs.map((x) => x.phrase.act),
            },
          },
          {
            id: "design", type: "design", title: "설계 — 우리말로 먼저 쓰기", minutes: 8,
            body: `코드를 쓰기 전에 **우리말로 먼저** 설계해요. 영어와 코드는 아직 금지!\n\n세 칸 보드의 "알아야 할 것"은 **재기**, "정해야 할 것"은 **숫자**, "해야 할 것"은 **켜기 · 끄기**가 돼요. 빈칸을 채운 뒤 번역표를 보며 블록을 설계도 순서대로 조립해요.${r.op ? `\n\n조건이 두 개예요. **${r.op === "and" ? "그리고(and)" : "또는(or)"}** 로 이으면 ${r.op === "and" ? "둘 다 맞을 때만" : "하나만 맞아도"} 움직여요.` : ""}`,
            todo: ["우리말 설계도의 빈칸 채우기", "번역표에서 우리말이 어떤 코드가 되는지 확인하기", "블록을 설계도 순서대로 조립하고 **채점하기**"],
            pseudocode: pseudo,
            translation,
            targetCode: PROJECT_FILE,
          },
        ],
      },
      {
        id: "part2",
        title: "2부 · 만들고 고치기",
        steps: [
          {
            id: "predict", type: "predict", title: "예측하기 — 실행 전에", minutes: 4,
            body: "아직 실행하지 마세요. 방금 설계한 코드를 돌리면 어떻게 될지 **먼저 예측**해 적어요. 왜 그렇게 생각했는지 근거도 한 문장 떠올려 보세요. 틀린 예측도 좋은 예측이에요.",
            todo: ["코드를 위에서 아래로 읽기", "물음마다 예측을 적기", "예측마다 근거를 한 문장씩 생각해 두기"],
            code: PROJECT_FILE,
            blanks: [
              { q: `${ifDo} 어떻게 될까요?` },
              { q: "아무것도 하지 않고 가만히 두면 어떻게 될까요?" },
              ...(r.op ? [{ q: "두 조건 가운데 하나만 맞으면 어떻게 될까요?" }] : []),
              ...(final.code.includes("    print(") ? [{ q: "창에는 무엇이 찍힐까요?" }] : []),
            ],
          },
          {
            id: "run", type: "run", title: "배선 · 실행 — 만들어 보기", minutes: 12,
            body: `이제 부품을 보드에 이어요. 위의 **부품과 배선**을 펼치면 **핀 연결표**가 있어요. 부품마다 꽂는 법은 그 부품을 배운 수업의 그림과 같고, 핀 번호만 연결표를 따라요.\n\n**USB 를 뺀 상태에서** 꽂고, **GND 선을 가장 먼저** 꽂아요. 다 꽂으면 짝에게 "검사관"이 되어 달라고 해요.${hasCard ? "\n\n코드의 `allowed` 에는 예시 카드 번호가 들어 있어요. **내 카드 번호**로 바꿔야 문이 열려요(카드 번호 읽는 법은 RFID 수업에서 했어요)." : ""}${hasPir ? "\n\n사람 감지 센서는 전기를 넣고 **30초쯤** 지나야 제대로 알아채요. 그래서 코드가 처음에 30초를 기다려요." : ""}\n\n실행한 뒤 아까 적은 예측과 견줘 봐요.`,
            todo: ["USB 를 뺀 채 핀 연결표대로 부품 잇기", "**보드 연결** → **실행** 누르기", `${ifDo} ${check} 보기`],
            code: PROJECT_FILE,
            expected: `코드를 실행하고 ${ifDo} ${seen}. ${r.pulse ? `${HOLD}초 뒤에는 ${rest}.` : `그만두면 ${rest}.`}`,
            codeNotes: final.cards.filter((c) => !c.given).slice(0, 8).map((c) => ({ line: c.from, note: c.text })),
          },
          {
            id: "readcheck", type: "readcheck", title: "읽기 체크", minutes: 5,
            body: "방금 실행한 코드를 **위에서 아래로 손가락으로 짚으며** 읽어요. 내가 설계한 코드를 \"이게 무슨 뜻인지\" 말할 수 없으면 다음으로 넘어가지 않는 게 약속이에요.",
            todo: ["코드를 한 줄씩 읽기", "문항에 답하고 **확인** 누르기", "틀린 문항은 그 줄을 다시 읽고 고치기"],
            code: PROJECT_FILE,
            questions: readQs,
          },
          {
            id: "mission", type: "mission", title: "바꿔 보기 미션", minutes: 8,
            body: `이제 내 프로젝트를 **내 생각대로** 바꿔 봐요. 숫자 하나, 줄 하나만 바꿔도 장치의 성격이 달라져요.\n\n\`print\` 를 \`if\` 안에 넣는 것과 밖에 두는 건 뭐가 다를까요? 정답 파일은 먼저 보지 마세요.`,
            todo: ["미션 글을 읽고 바꿀 줄 찾기", "코드를 고치고 **채점하기** 누르기", "실행해서 바뀐 대로 움직이는지 보기"],
            instructions,
            code: PROJECT_FILE,
            hint: `print("${shout}") 는 if 아래에 한 칸 더 들여 써요`,
            rules: missionRules,
            answerCode: MISSION_FILE,
          },
          {
            id: "debug", type: "debug", title: "디버깅 미션", minutes: 8,
            body: "고장 난 코드 세 개가 있어요. 바로 고치지 말고 **증상을 보고 어디부터 볼지** 먼저 정해요. 에러 없이 이상하면 배선과 숫자부터, 빨간 글씨가 뜨면 그 줄 번호부터 봐요.",
            todo: ["증상마다 \"왜 이런 증상일까?\" 에 내 생각 적고 저장", "편집기에서 고장 난 곳을 고치고 **채점하기**", "세 증상을 모두 고치기"],
            symptoms,
          },
          {
            id: "reflect", type: "reflect", title: "성찰 — 오늘 한 생각 쓰기", minutes: 5,
            body: "마지막으로 오늘 한 생각을 정리해요. 먼저 완성 코드의 빈칸에 알맞은 코드를 보기를 보고 직접 쓰고, 아래 네 질문에 답해요.\n\n막히면 **어디서 막혔나 → 무엇을 해 봤나 → 왜 그랬나 → 다음엔 어디부터 볼까** 순서로 떠올려 보세요.",
            todo: ["보기를 보고 빈칸에 알맞은 코드를 직접 쓰고 **확인** 누르기", "네 질문에 답하기", "짝에게 1분 동안 설명하기"],
            lineExplain: PROJECT_FILE,
            lineCards: final.cards,
            prompts: [
              "오늘 가장 오래 막혔던 곳은 어디였고, 어떻게 풀었나요? (예: 선을 다시 꽂았다, 핀 번호를 고쳤다)",
              th !== null ? `기준 숫자를 왜 그 값으로 정했나요? 더 크게(작게) 바꾸면 무엇이 달라지나요?` : "조건이 맞았을 때의 동작을 왜 그렇게 정했나요? 다르게 한다면 어떻게 바꾸고 싶나요?",
              "이 프로젝트에 부품을 하나 더한다면 무엇을 더하고, 무엇이 좋아질까요?",
              "다음에 코드가 안 되면 맨 먼저 어디를 볼 건가요? (예: 선이 맞게 꽂혔는지, 핀 번호, 빨간 글씨가 알려 주는 줄)",
            ],
          },
        ],
      },
    ],
  };
  return { ...ChapterSchema.parse(chapter), files: { [PROJECT_FILE]: final.code, [MISSION_FILE]: answer.code } };
}

/** 목록에 보일 한 줄 설명: 「가까이 오면 서보가 180도로 돌아 문이 열려요.」 */
export function projectBlurb(r: Recipe): string {
  const seen = r.outputs.map((x, k) => (k < r.outputs.length - 1 ? x.phrase.seenAnd : x.phrase.seen)).join(" ");
  return `${whenText(r)} ${seen}.`;
}

const cache = new Map<string, ProjectChapter | null>();

/** 프로젝트 id → 챕터 (같은 id 면 같은 객체). 프로젝트 id 가 아니면 undefined */
export function getProjectChapter(id: string): ProjectChapter | undefined {
  if (!cache.has(id)) {
    const recipe = parseProjectId(id);
    cache.set(id, recipe ? build(recipe) : null);
  }
  return cache.get(id) ?? undefined;
}
