import { z } from "zod";
import { VISION_LABEL_IDS } from "../aicard/cards";
import { BOARD_IDS } from "./board";

/*
 * 트랙 콘텐츠(content/chapters/<id>/chapter.yaml) 형식. 키 설명은 src/track/README.md.
 * 모든 객체는 strict — YAML 키 오타(cod: 등)는 검사에서 걸린다.
 */

/** 같은 폴더의 .py 파일 이름 (예: step1_distance.py) */
export const FileRef = z.string().regex(/^[\w.-]+\.py$/, "같은 폴더의 .py 파일 이름이어야 합니다");

/** 같은 폴더 images/ 의 .svg 파일 (예: images/wiring-led.svg) */
export const ImageRef = z.string().regex(/^images\/[\w.-]+\.svg$/, "images/<이름>.svg 꼴이어야 합니다");

/** 수업 보드: plus(ESP32 Plus 확장 보드, 기본) · devkit(기본 보드 DevKit 38핀) · expansion(38핀 확장 보드 + DevKit). 고르는 법은 src/track/board.ts */
export const BoardIdSchema = z.enum(BOARD_IDS);

/**
 * 그림 하나 + 그 아래 설명 (선택). captionDevkit 은 학생이 기본 보드(devkit)를 골랐을 때 caption 대신 보인다.
 * captionExpansion 은 확장 보드(expansion)를 골랐을 때 (없으면 captionDevkit → caption).
 * 보드 그림은 같은 이름의 .devkit.svg · .expansion.svg (있으면 저절로 바뀐다 — YAML 에 적지 않는다)
 */
export const FigureSchema = z.object({
  image: ImageRef,
  caption: z.string().min(1).optional(),
  captionDevkit: z.string().min(1).optional(),
  captionExpansion: z.string().min(1).optional(),
}).strict();
export type Figure = z.infer<typeof FigureSchema>;

const fail = z.string().min(1);

const regex = z.string().min(1).refine((s) => {
  try {
    new RegExp(s, "m");
    return true;
  } catch {
    return false;
  }
}, "정규식이 올바르지 않습니다");

/** 코드 한 줄 (hasLine·notHas·order·count 가 비교하는 글. 앞뒤 공백·공백 수·따옴표 종류는 무시) */
const lineText = z.string().trim().min(1);
/** 그 줄이 속한 가장 가까운 블록 머리: while/for → loop, def → def, if/elif/else → if, 들여쓰기 0 → top */
export const LineInside = z.enum(["loop", "def", "if", "top"]);
export type LineInside = z.infer<typeof LineInside>;

/** 블록 필드 값 (YAML 에 적은 글·수·참거짓을 글로 바꿔 비교한다. 변수 칸(VAR)은 변수 이름) */
const fieldValue = z.union([z.string(), z.number(), z.boolean()]);
/**
 * 블록 모양: type 은 꼭, fields 는 적은 칸만 비교, inputs 는 값 입력 이름 → 그 자리에 꽂힌 블록의 모양(중첩).
 * 작업판 JSON(Blockly 직렬화)의 블록 하나와 견준다. 코드 모드는 codeToBlocks 로 만든 JSON.
 */
export type BlockPattern = { type: string; fields?: Record<string, string | number | boolean>; inputs?: Record<string, BlockPattern> };
export const BlockPatternSchema: z.ZodType<BlockPattern> = z.lazy(() =>
  z.object({
    type: z.string().min(1),
    fields: z.record(z.string().min(1), fieldValue).optional(),
    inputs: z.record(z.string().min(1), BlockPatternSchema).optional(),
  }).strict(),
);
/**
 * blocks 규칙: 그런 블록이 작업판에 있는가. inside 는 조상(감싸는 블록) 중 그 타입이 있는가 —
 * loop(flow_repeat_forever·flow_repeat_n·flow_for_*·controls_whileUntil) · def(procedures_def*) · top(시작 블록 몸통 바로 아래, 감싸는 블록 없음) 별칭도 된다.
 * after 는 같은 몸통에서 바로 앞 형제 블록의 모양.
 */
export const BlocksRule = z.object({
  type: z.string().min(1),
  fields: z.record(z.string().min(1), fieldValue).optional(),
  inputs: z.record(z.string().min(1), BlockPatternSchema).optional(),
  inside: z.string().min(1).optional(),
  after: BlockPatternSchema.optional(),
}).strict();
export type BlocksRule = z.infer<typeof BlocksRule>;

/** 판정 규칙 하나. 실패하면 fail 문장(정답을 말하지 않는 되묻기)을 보여 준다 */
export const RuleSchema = z.union([
  z.object({ useBlock: z.array(z.string().min(1)).min(1), fail }).strict(),
  z.object({ codeMatches: regex, fail }).strict(),
  z.object({ codeEquals: z.object({ file: FileRef, tolerance: z.number().nonnegative().optional() }).strict(), fail }).strict(),
  z.object({
    pinIs: z.object({
      name: z.string().regex(/^[A-Za-z_]\w*$/),
      pin: z.number().int().nonnegative().optional(),
      notPin: z.array(z.number().int().nonnegative()).min(1).optional(),
    }).strict(),
    fail,
  }).strict(),
  z.object({ maxBlocks: z.number().int().positive(), fail }).strict(),
  z.object({ outputIncludes: z.string().min(1), fail }).strict(),
  z.object({ hasLine: z.object({ text: lineText, inside: LineInside.optional() }).strict(), fail }).strict(),
  z.object({ notHas: lineText, fail }).strict(),
  z.object({ order: z.array(lineText).min(2), fail }).strict(),
  z.object({
    count: z.object({ text: lineText, max: z.number().int().nonnegative().optional(), min: z.number().int().nonnegative().optional() }).strict()
      .refine((c) => c.max !== undefined || c.min !== undefined, "count 에는 max 나 min 가운데 하나는 있어야 합니다"),
    fail,
  }).strict(),
  z.object({ blocks: BlocksRule, fail }).strict(),
  /** 코드로 다시 쓰기(src/track/rewrite.ts): 그 파일과 줄 꼴이 같은가. 주석 · 공백 · 숫자 · 문자열 안 · import 순서는 보지 않는다. 실패하면 처음 달라지는 줄 번호를 덧붙인다 */
  z.object({ rewriteOf: z.object({ file: FileRef }).strict(), fail }).strict(),
]);
export type Rule = z.infer<typeof RuleSchema>;

const base = {
  /** 단계 배지에 보일 이름 (선택, lib-v1.43.0). 없으면 유형 이름 — 자율 프로젝트의 「예측과 견주기」 · 「우리말 설계」 처럼 같은 유형을 다른 일에 쓸 때 */
  label: z.string().min(1).max(12).optional(),
  id: z.string().regex(/^[a-z0-9][a-z0-9-]*$/, "단계 id 는 영어 소문자·숫자·- 만"),
  title: z.string().min(1),
  minutes: z.number().positive().optional(),
  /** 왼쪽 안내 칸에 보일 장면 그림 (body 위) */
  scene: FigureSchema.optional(),
  /** 왼쪽 안내 칸에 보일 markdown (문단·**굵게**·- 목록·1. 번호·`코드`) */
  body: z.string().optional(),
  /** "지금 할 일" 카드: 지금 할 일 1~4개 (체크 표시는 장식, 완료 조건은 유형별 규칙 그대로) */
  todo: z.array(z.string().min(1)).min(1).max(4).optional(),
  /** 건너뛸 수 있는 단계 (관문에서 다음 단계를 막지 않는다) */
  optional: z.boolean().optional(),
};

const lines = z.array(z.string().min(1)).min(1);

export const ProblemStep = z.object({ ...base, type: z.literal("problem"), questions: z.array(z.string().min(1)).min(1).max(3) }).strict();

export const AnalysisStep = z.object({
  ...base,
  type: z.literal("analysis"),
  /** 예시 답 (학생이 세 칸을 다 쓴 뒤에만 공개) */
  answer: z.object({ know: lines, decide: lines, act: lines }).strict(),
}).strict();

export const PredictStep = z.object({
  ...base,
  type: z.literal("predict"),
  code: FileRef,
  /** hint: 누르면 펼쳐지는 힌트 (markdown, lib-v1.23.0). 답을 바로 말하지 말고 생각할 길을 준다 */
  blanks: z.array(z.object({ q: z.string().min(1), unit: z.string().optional(), hint: z.string().min(1).optional() }).strict()).min(1),
}).strict();

/** 코드 설명 한 줄: 코드 파일 원문의 줄 번호(1부터, 빈 줄·주석 포함) → 그 줄이 하는 일 (markdown 한 줄) */
export const CodeNoteSchema = z.object({ line: z.number().int().positive(), note: z.string().min(1) }).strict();
export type CodeNote = z.infer<typeof CodeNoteSchema>;
/** 코드 설명 목록 (Keyestudio 수업의 "코드 설명"). 줄 번호가 파일 줄 수 안인지는 parseChapter 가 검사 */
const codeNotes = z.array(CodeNoteSchema).min(1).optional();

/**
 * 피지컬 AI 「AI 눈」 패널 (실행 · 미션 단계, lib-v1.14.0~): 노트북 카메라 속 AI 가 본 것을 보드의 함수로 알린다.
 * kind: card(기본) = 가르친 색깔 카드 → `on_card("<카드>")` (cards 필요). cards 에는 물건(can · paper · plastic, 56장)도 쓸 수 있다
 *       body = 몸 인식, 머리 · 왼손 · 오른손 높이(0~100) → `on_body(head, left, right)` (lib-v1.15.0)
 *       hand = 몸 인식, 더 높이 든 손의 높이(0~100) → `on_hand(height)` (lib-v1.15.0)
 * mode: camera = 카메라로 · buttons = 카메라 없이 단추(카드) · 밀대(높이)로 보내기 (AI 대신 내 손으로)
 */
export const VISION_KINDS = ["card", "body", "hand"] as const;
export const VisionSchema = z.object({
  kind: z.enum(VISION_KINDS).optional(),
  cards: z.array(z.enum(VISION_LABEL_IDS)).min(1).refine((c) => new Set(c).size === c.length, "카드가 겹칩니다").optional(),
  mode: z.enum(["camera", "buttons"]),
}).strict().superRefine((v, ctx) => {
  const kind = v.kind ?? "card";
  if (kind === "card" && !v.cards) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["cards"], message: "카드 AI 눈(kind: card)에는 cards 가 있어야 합니다" });
  if (kind !== "card" && v.cards) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["cards"], message: "몸 인식(kind: body · hand)에는 cards 를 쓰지 않습니다" });
});
export type Vision = z.infer<typeof VisionSchema>;

/**
 * 피지컬 AI 「숫자로 가르치기」 (실행 · 미션 단계의 teach, P7 · P8): 카메라 대신 숫자 몇 개로 배우는 kNN 패널 (src/app/teach/TeachPanel.tsx).
 * input: sensor = 보드 센서 숫자 — 패널이 보드에서 `send_data()` 를 불러 `print("data", numbers)` 한 줄(「data [24, 45, 1800]」)을 받는다
 *        sound  = 노트북 마이크 — 소리 크기 + 높낮이 네 칸 (src/teach/sound.ts)
 * labels: 아이가 붙이는 이름 2~5개 (보드에는 `on_label("<이름>")` 으로 간다)
 * mode: teach = 모으기 → 이름 붙이기 → 가르치기 → 맞혀 보기 → 보드로 / buttons = AI 없이 이름 단추로 on_label 을 보낸다 (약속부터 익힌다)
 */
export const TEACH_INPUTS = ["sensor", "sound"] as const;
export const TeachSchema = z.object({
  input: z.enum(TEACH_INPUTS),
  labels: z.array(z.string().min(1).max(8).refine((l) => !/["\\\n]/.test(l), "이름에 따옴표 · 역슬래시 · 줄바꿈은 쓰지 않습니다"))
    .min(2).max(5).refine((l) => new Set(l).size === l.length, "이름이 겹칩니다"),
  mode: z.enum(["teach", "buttons"]),
}).strict();
export type Teach = z.infer<typeof TeachSchema>;

export const RunStep = z.object({
  ...base,
  type: z.literal("run"),
  code: FileRef,
  /** 실행 결과: 코드를 올리면 무엇이 보이는지 (안내 칸 "이렇게 되면 성공" 카드, markdown) */
  expected: z.string().min(1).optional(),
  codeNotes,
  vision: VisionSchema.optional(),
  teach: TeachSchema.optional(),
}).strict();

const hint = z.string().optional();
export const ReadQuestion = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("number"), q: z.string().min(1), answer: z.number(), hint }).strict(),
  z.object({ kind: z.literal("choice"), q: z.string().min(1), options: z.array(z.string()).min(2), answer: z.number().int().nonnegative(), hint })
    .strict(),
  /** answer = 코드 파일의 줄 번호 (1부터, 빈 줄·주석 포함 원문 기준) */
  z.object({ kind: z.literal("line"), q: z.string().min(1), answer: z.number().int().positive(), hint }).strict(),
]);
export type ReadQuestion = z.infer<typeof ReadQuestion>;

export const ReadCheckStep = z.object({
  ...base,
  type: z.literal("readcheck"),
  code: FileRef,
  questions: z.array(ReadQuestion).min(1),
  codeNotes,
}).strict();

export const MissionStep = z.object({
  ...base,
  type: z.literal("mission"),
  instructions: z.string().min(1),
  /** 편집기에 미리 깔 코드 */
  code: FileRef.optional(),
  hint: z.string().optional(),
  rules: z.array(RuleSchema).min(1),
  /** 정답 코드 (스스로 해 본 뒤 비교용) */
  answerCode: FileRef.optional(),
  /** 정답 코드가 여럿일 때 answerCode 단추에 붙일 이름 (예: "쉬운 버전 (반복만)") */
  answerLabel: z.string().min(1).optional(),
  /** 다른 꼴의 정답 (예: 함수로 묶은 "더 나은 버전"). 모두 자기 규칙을 통과해야 한다 (content 테스트) */
  answerVariants: z.array(z.object({ file: FileRef, label: z.string().min(1) }).strict()).min(1).optional(),
  /** 시작 코드(code)가 이미 규칙을 모두 통과하는 미션임을 밝힌다 (content 테스트의 "시작 코드는 한 규칙은 실패" 보호에서 예외) */
  startPasses: z.boolean().optional(),
  vision: VisionSchema.optional(),
  teach: TeachSchema.optional(),
  /** 화면 · 서버가 붙이는 「코드로 다시 쓰기」 단계(rewrite.ts withRewrite)의 단계. 있으면 편집기는 코드만 (YAML 에는 적지 않는다) */
  rewrite: z.enum(["blank", "direct"]).optional(),
}).strict();

/** debug 는 mission 의 변형: 증상마다 고장 코드(글로 직접 적음)와 질문, 그 증상을 고친 코드에 걸 규칙 */
export const DebugStep = z.object({
  ...base,
  type: z.literal("debug"),
  symptoms: z.array(z.object({
    title: z.string().min(1),
    /**
     * 살펴볼 곳 (선택): 무엇에 대한 증상인지 학생이 바로 알게. where 는 선(wire)인지 코드(code)인지,
     * label 은 증상 탭에 붙는 짧은 이름("Echo 핀 번호"), text 는 증상 카드의 한 줄 안내
     */
    focus: z.object({
      where: z.enum(["wire", "code"]),
      label: z.string().min(1),
      text: z.string().min(1),
    }).strict().optional(),
    /** 고장 난 코드 조각 (파일 이름이 아니라 코드 그대로) */
    code: z.string().min(1),
    question: z.string().min(1),
    rules: z.array(RuleSchema).default([]),
    /**
     * 강사 정답: fix 는 무엇을 고치는지 한두 문장, code 는 고친 코드 전체.
     * 선을 고치는 증상(코드는 그대로)은 code 를 적지 않는다
     */
    answer: z.object({
      fix: z.string().min(1),
      code: z.string().min(1).optional(),
    }).strict().optional(),
  }).strict()).min(1),
  /** 증상 전체에 거는 규칙 (선택) */
  rules: z.array(RuleSchema).default([]),
  answerCode: FileRef.optional(),
}).strict();

export const DesignStep = z.object({
  ...base,
  type: z.literal("design"),
  /** 우리말 의사코드 줄. blank 가 있으면 text 의 __ 자리가 빈칸이고 answer 는 예시 답 */
  pseudocode: z.array(z.object({
    text: z.string().min(1),
    blank: z.object({ answer: z.union([z.string().min(1), z.number()]), tolerance: z.number().nonnegative().optional() }).strict().optional(),
  }).strict()).min(1),
  /** 번역표: [우리말, 코드] */
  translation: z.array(z.tuple([z.string().min(1), z.string().min(1)])).min(1),
  /** 조립해야 할 기대 코드 */
  targetCode: FileRef,
}).strict();

export const ReflectStep = z.object({
  ...base,
  type: z.literal("reflect"),
  /** 줄별 "이 줄은 ___" 을 쓸 완성 코드 */
  lineExplain: FileRef,
  /**
   * 설명 조각 퍼즐 (선택). 있으면 "한 줄씩 내 말로" 를 직접 쓰기 대신 조각을 끌어다 맞춘다 (src/track/linePuzzle.ts).
   * from~to 줄(1부터, to 를 빼면 한 줄)에 맞는 설명. given 이면 보기로 미리 채워 둔다
   */
  lineCards: z.array(z.object({
    from: z.number().int().min(1),
    to: z.number().int().min(1).optional(),
    text: z.string().min(1),
    given: z.boolean().optional(),
  }).strict()).min(2).refine((cards) => new Set(cards.map((c) => c.text)).size === cards.length, "설명 조각 글이 겹칩니다").optional(),
  prompts: z.array(z.string().min(1)).length(4),
}).strict();

/** 앱 단계 프롬프트 템플릿의 빈칸 이름 ({{ip}} 등). 채우는 법은 src/track/appCheck.ts fillPrompt */
export const APP_PROMPT_KEYS = ["ip", "data", "commands", "show", "buttons", "changes"] as const;

/** 앱 약속표 한 줄: ESP32 웹서버가 내는 주소. 읽기 = 값(JSON)을 주는 주소, 명령 = 보드에 일을 시키는 주소 */
export const AppApiSchema = z.object({
  /** /data, /cmd?led=on 처럼 / 로 시작하는 상대 주소 */
  path: z.string().regex(/^\/\S*$/, "주소는 / 로 시작하고 빈칸이 없어야 합니다 (예: /data, /cmd?led=on)"),
  method: z.enum(["읽기", "명령"]),
  /** 읽기 주소가 주는 JSON 키 (예: temp, hum) */
  fields: z.array(z.string().min(1)).min(1).optional(),
  note: z.string().min(1).optional(),
}).strict();
export type AppApi = z.infer<typeof AppApiSchema>;

/** 결과 HTML 읽기 체크. choice 는 채점, text 는 학생 코드마다 답이 달라 채점하지 않고 교사가 확인한다(되묻기만) */
export const AppReadQuestion = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("choice"), q: z.string().min(1), options: z.array(z.string()).min(2), answer: z.number().int().nonnegative(), hint })
    .strict(),
  z.object({ kind: z.literal("text"), q: z.string().min(1), hint }).strict(),
]);
export type AppReadQuestion = z.infer<typeof AppReadQuestion>;

const designItems = z.array(z.string().min(1)).default([]);

/**
 * 앱 만들기(AI 바이브 코딩): 화면 설계 세 칸 → 약속표 → 프롬프트 복사 → AI 결과 붙여넣기·검사 → 보드에 index.html → 읽기 체크.
 */
export const AppStep = z.object({
  ...base,
  type: z.literal("app"),
  /** 약속표 (ESP32 코드와 맞춰 챕터가 적는다) */
  api: z.array(AppApiSchema).min(1),
  /** 화면 설계 세 칸의 보기 글 (학생 칸의 예시로만 보인다) */
  design: z.object({ show: designItems, buttons: designItems, changes: designItems }).strict(),
  /** {{ip}}·{{data}}·{{commands}}·{{show}}·{{buttons}}·{{changes}} 빈칸이 있는 프롬프트 */
  promptTemplate: z.string().min(1).superRefine((t, ctx) => {
    for (const m of t.matchAll(/\{\{\s*([^}]*?)\s*\}\}/g)) {
      if (!(APP_PROMPT_KEYS as readonly string[]).includes(m[1])) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: `프롬프트 빈칸 {{${m[1]}}} 은 없는 이름입니다 (${APP_PROMPT_KEYS.join(", ")})` });
      }
    }
  }),
  /** 붙여넣기 검사 (기본: 크기 12000 바이트, 약속표 주소 모두 사용). mustUse 는 기본에 덧붙는다 */
  checks: z.object({
    maxBytes: z.number().int().positive().optional(),
    mustUse: z.array(z.string().min(1)).min(1).optional(),
  }).strict().optional(),
  /** 결과 HTML 읽기 체크 1~3문항 */
  readcheck: z.array(AppReadQuestion).min(1).max(3).superRefine((qs, ctx) => {
    qs.forEach((q, i) => {
      if (q.kind === "choice" && q.answer >= q.options.length) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: [i, "answer"], message: `답 ${q.answer} 이 선택지 범위 밖입니다` });
      }
    });
  }),
}).strict();

export const BugHuntStep = z.object({
  ...base, type: z.literal("bughunt"), targetCode: FileRef, expected: z.string(), level: z.enum(["blank", "direct"]),
  problems: z.array(z.object({ kind: z.string(), code: z.string(), line: z.number(), error: z.string().optional(), errorLine: z.number().optional(), symptom: z.string(), hints: z.array(z.string()) })).min(1),
}).strict();

export const StepSchema = z.discriminatedUnion("type", [
  ProblemStep, AnalysisStep, PredictStep, RunStep, ReadCheckStep, MissionStep, DebugStep, DesignStep, ReflectStep, AppStep, BugHuntStep,
]);
export type Step = z.infer<typeof StepSchema>;
export type StepType = Step["type"];
export type StepOf<T extends StepType> = Extract<Step, { type: T }>;

export const PartSchema = z.object({
  id: z.string().regex(/^[a-z0-9][a-z0-9-]*$/),
  title: z.string().min(1),
  steps: z.array(StepSchema).min(1),
}).strict();
export type Part = z.infer<typeof PartSchema>;

/** 챕터 id 모양 (폴더 이름, 예: 10-auto-door) */
export const ChapterId = z.string().regex(/^[a-z0-9][a-z0-9-]*$/, "챕터 id 는 영어 소문자·숫자·- 만 (예: 18-servo)");

/** 트랙: 센서 트랙(모듈 하나, 개념 하나) / 교과 융합 트랙(센서 묶기 → 교과·SDG 문제) / 피지컬 AI 트랙(AI 가 보고 판단해 보드가 움직인다) / 체험 트랙(처음 온 학생 1:1 체험 50분) */
/** project 는 학생이 부품을 골라 만드는 자율 프로젝트 (content 폴더가 아니라 src/track/projects 가 만든다) */
export const TrackId = z.enum(["sensor", "fusion", "physical", "trial", "project"]);
export type TrackId = z.infer<typeof TrackId>;

export const ChapterSchema = z.object({
  /** 폴더 이름과 같아야 한다 (예: 10-auto-door) */
  id: ChapterId,
  order: z.number().int(),
  title: z.string().min(1),
  /** 어느 트랙 목록에 보일지 */
  track: TrackId,
  /** 화면에 보일 번호 (센서 S1·S2…, 교과 융합 F1·F2…, 피지컬 AI P1·P2…, 체험 T1·T2…) */
  label: z.string().regex(/^[A-Z][0-9]{1,3}$/, "번호는 영어 대문자 하나 + 숫자 (예: S8, F3)"),
  /** 먼저 할 챕터 id (안내만 — 잠그지 않는다). 아직 없는 챕터 id 도 쓸 수 있고 목록에서 "준비 중"으로 보인다 */
  prerequisites: z.array(ChapterId).min(1).optional(),
  /** 연결 교과 (예: 과학, 수학) */
  subjects: z.array(z.string().min(1)).min(1).optional(),
  /** 유엔 지속가능발전목표 번호 1~17 */
  sdg: z.array(z.number().int().min(1).max(17)).min(1).optional(),
  /** 차시 수 */
  sessions: z.number().int().positive().optional(),
  /** draft 는 교사 모드에서만 목록에 보인다 (주소로는 누구나 열림) */
  status: z.enum(["draft", "published"]).default("published"),
  /** 교사 메모 (markdown). 교사 모드에서만 챕터 화면 아래에 보인다 */
  teacherNotes: z.string().min(1).optional(),
  subtitle: z.string().optional(),
  /** 챕터 화면·목록 카드의 한두 문장 소개 */
  summary: z.string().min(1).optional(),
  /** 표지 그림 */
  cover: ImageRef.optional(),
  /** 준비물(부품). image 는 작은 부품 그림. board 를 적으면 그 보드를 골랐을 때만 보인다 (없으면 모든 보드). expansion 준비물이 하나도 없으면 확장 보드는 devkit 준비물을 쓴다 */
  materials: z.array(z.object({
    name: z.string().min(1),
    image: ImageRef.optional(),
    note: z.string().min(1).optional(),
    board: BoardIdSchema.optional(),
  }).strict()).min(1).optional(),
  /** 배선도 */
  wiring: FigureSchema.optional(),
  /** 원리 (Keyestudio 수업의 "원리"): 챕터 화면 hero 아래 카드. body 는 markdown, image 는 왼쪽 그림 */
  principle: z.object({ body: z.string().min(1), image: ImageRef.optional() }).strict().optional(),
  /** 「왜 그럴까?」 카드 id 들 (src/track/why.ts 의 WHY_CARDS) — 원리 아래에 접힌 카드로 보인다 */
  why: z.array(z.string().regex(/^[a-z][a-z-]*$/)).min(1).optional(),
  goals: z.object({ content: z.string().min(1), thinking: z.string().min(1) }).strict().optional(),
  successCriteria: z.array(z.string().min(1)).optional(),
  parts: z.array(PartSchema).min(1),
}).strict();
export type Chapter = z.infer<typeof ChapterSchema>;
