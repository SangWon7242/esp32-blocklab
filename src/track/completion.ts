import { appCheckPassed, appCompleted, type AppInput } from "./appCheck";
import { checkAnswer } from "./judge";
import type { ReadQuestion, Step } from "./schema";

/*
 * 글 입력형 단계의 학생 입력 모양과 "완료" 조건. 화면(src/app/track)은 입력을 StepRecord.input 에 그대로 저장한다.
 * 편집기 단계 run·mission·debug·design 은 편집기에서 실행·판정한 결과로 끝낸다 (건너뛰기도 된다).
 */

import type { SavedAiReview } from "@/ai/claude";

export type ProblemInput = { answers?: string[] };
export type PredictInput = { answers?: string[] };
export type AnalysisInput = {
  know?: string;
  decide?: string;
  act?: string;
  /** 예시 답을 펼쳤는지 (세 칸을 다 쓴 뒤에만 펼칠 수 있다) */
  revealed?: boolean;
  /** 예시 답 항목마다 "내 답에도 있다" 체크 ("know:0" → true) */
  matched?: Record<string, boolean>;
  /** 겹치는 항목이 없어도 "대조했어요"를 눌렀는지 */
  compared?: boolean;
};
export type ReadCheckInput = {
  /** 문항마다 학생 답 (숫자·선택지 번호·줄 번호를 글로) */
  answers?: string[];
  /** 마지막 "확인" 결과. 답을 고치면 그 문항 결과는 지운다 */
  results?: (boolean | null)[];
};
export type ReflectInput = {
  /** 줄 번호(1부터) → "이 줄은 ___" (설명 조각 퍼즐이면 그 묶음 첫 줄 → 놓은 조각 글) */
  lines?: Record<string, string>;
  /** 설명 조각 퍼즐: 확인해서 맞은 묶음의 첫 줄 번호들 (맞은 조각은 그 자리에 고정) */
  checkedLines?: number[];
  /** 코드 빈칸(src/track/codeBlanks.ts): 줄 번호 → 학생이 빈칸에 넣은 코드 조각 */
  codeBlanks?: Record<string, string>;
  /** 코드 빈칸: 확인해서 맞은 줄 번호들 (맞은 칸은 고정) */
  checkedBlanks?: number[];
  prompts?: string[];
  /** "내 설명 점검 받기" AI 결과 */
  ai?: SavedAiReview;
};
export type BugHuntInput = {
  level?: "blank" | "direct";
  selected?: (number | null)[];
  found?: boolean[];
  wrongCounts?: number[];
  hintLevels?: number[];
  programs?: (SavedProgram | null)[];
  passed?: boolean[];
  judgedCodes?: (string | null)[];
  judgeMessages?: (string | null)[];
  explanations?: string[];
};

export type EditorInput = { skipped?: boolean };

/** 단계 기록에 저장한 학생 프로그램 (다시 열면 복원) */
export type SavedProgram = { code: string; blocksJson?: unknown };

export type RunInput = EditorInput & {
  program?: SavedProgram;
  /** 보드(가짜 포함)에서 실행이 오류 없이 한 번 끝났는지 (멈춤으로 끝난 것도 든다 — runSucceeded) */
  ran?: boolean;
};

/**
 * 이 실행 결과를 "실행 단계를 해냈다"로 볼 것인가. **오류만 없으면 해낸 것이다.**
 *
 * 멈춤도 센다. 실행 단계의 코드는 대개 `while True:` 로 끝없이 도는 프로그램이라(운영 챕터의 실행 단계
 * 74개 가운데 64개) 스스로 끝나지 않는다 — 깜빡이는 LED 를 보던 아이가 「멈춤」을 눌러야 끝난다. 그런데
 * 멈춤은 ok 가 아니다(useDevice: ok 는 멈춤도 오류도 없이 끝났을 때만). 그래서 ok 만 보면 그 아이는
 * 완료 버튼이 꺼진 화면 앞에서 다음 단계로 못 간다 — 가짜 보드는 `while True:` 를 한 바퀴만 훑고
 * 끝내므로(device/fake.ts) 이 막힘은 **진짜 보드에서만** 드러난다.
 *
 * 멈춤(Ctrl-C)은 오류가 아니라는 것은 보드 계층의 약속이기도 하다 — device/types.ts 의 RunResult 는
 * KeyboardInterrupt 를 오류로 보지 않는다. 오류(Traceback)로 끝난 실행만 해내지 못한 것으로 둔다.
 */
export function runSucceeded(result: { ok: boolean; stopped?: boolean; error?: unknown }): boolean {
  if (result.error !== undefined) return false;
  return result.ok || result.stopped === true;
}
export type MissionInput = EditorInput & {
  program?: SavedProgram;
  /** 마지막 판정에서 실패한 규칙의 fail 문장 */
  failures?: string[];
  /** 한 번이라도 판정에 실패했는지 (힌트는 그 뒤에만 보인다) */
  failedOnce?: boolean;
  /** 마지막 판정 통과 */
  passed?: boolean;
  /** 마지막으로 판정한 코드 (코드가 바뀌면 판정 결과를 지운다) */
  judgedCode?: string;
  /** 통과한 판정에 덧붙인 주의 (검사 warning·notes.ts). 완료를 막지 않는다 */
  notes?: string[];
  /** 1분 설명 관문(설정 explainGate): 교사가 "설명 확인"을 눌렀는지. 코드를 바꾸면 판정과 함께 지운다 */
  explained?: boolean;
  /** 1분 설명 메모 (교사가 들은 설명을 적어 두는 칸, 선택). 제출 글 답(textAnswersOf)에 들어간다 */
  explainMemo?: string;
};
/** 디버깅: 증상마다 학생이 고치기 전에 적는 설명의 질문 (화면 · 제출 글 답 · 열람이 함께 쓴다) */
export const DEBUG_EXPLAIN_PROMPT = "왜 이렇게 됐을까요?";

export type DebugInput = EditorInput & {
  /** 증상마다 DEBUG_EXPLAIN_PROMPT 설명 */
  explanations?: string[];
  /** 증상마다 설명을 저장했는지 (저장 전에는 편집기가 잠긴다) */
  saved?: boolean[];
  /** 증상마다 학생 프로그램 */
  programs?: (SavedProgram | null)[];
  /** 증상마다 "질문 3개만 받기" AI 결과 */
  ai?: (SavedAiReview | null)[];
  /** 증상마다 마지막으로 판정한 코드 */
  judgedCodes?: (string | null)[];
  judgeMessages?: (string | null)[];
  /** 증상마다 마지막 판정의 fail 문장 */
  failures?: (string[] | null)[];
  /** 증상마다 판정 통과 */
  passed?: boolean[];
  /** 증상마다 통과한 판정에 덧붙인 주의. 완료를 막지 않는다 */
  notes?: (string[] | null)[];
  /** 1분 설명 관문: 모든 증상을 고친 뒤 교사가 "설명 확인"을 눌렀는지 (단계에 하나) */
  explained?: boolean;
  /** 1분 설명 메모 (교사가 들은 설명을 적어 두는 칸, 선택). 제출 글 답(textAnswersOf)에 들어간다 */
  explainMemo?: string;
};

/** 설계: ① 빈칸 ② 번역표 ③ 조립 판정 */
export type DesignInput = EditorInput & {
  /** 의사코드 줄마다 빈칸 답 (빈칸 없는 줄은 비어 있다) */
  blanks?: string[];
  /** 마지막 "확인"의 줄마다 채점 (빈칸 없는 줄은 null) */
  blankResults?: (boolean | null)[];
  /** 빈칸을 모두 맞혔다 → 번역표로 */
  blanksDone?: boolean;
  /** 번역표 "확인했어요" → 조립으로 */
  tableDone?: boolean;
  /** 조립 작업판 (다시 열면 블록 위치까지 복원) */
  program?: SavedProgram;
  passed?: boolean;
  failures?: string[] | null;
  /** 마지막으로 판정한 코드 */
  judgedCode?: string;
};

/**
 * 판정한 뒤 학생이 코드를 바꿨는지. 바뀌었으면 지난 판정(통과·실패 문장)은 낡았으므로 지운다
 * (통과한 뒤 코드를 망가뜨려도 완료 버튼이 켜져 있지 않게).
 */
export function judgeIsStale(judgedCode: string | null | undefined, code: string): boolean {
  return typeof judgedCode === "string" && judgedCode !== code;
}

/** 미션·설계: 코드가 바뀌었을 때의 입력 변경 (프로그램 저장 + 낡은 판정·교사 확인 지우기) */
export function onEditedProgram<
  T extends { passed?: boolean; failures?: string[] | null; judgedCode?: string; notes?: string[]; explained?: boolean },
>(cur: T, program: SavedProgram): Partial<T> {
  if (!judgeIsStale(cur.judgedCode, program.code)) return { program } as unknown as Partial<T>;
  return { program, passed: false, failures: null, judgedCode: undefined, notes: undefined, explained: undefined } as unknown as Partial<T>;
}

export const EDITOR_STEP_TYPES = ["run", "mission", "debug", "design"] as const;
export function isEditorStep(step: Step): boolean {
  return (EDITOR_STEP_TYPES as readonly string[]).includes(step.type);
}

export const filled = (s: unknown): boolean => typeof s === "string" && s.trim().length > 0;

export function analysisFilled(input: AnalysisInput): boolean {
  return filled(input.know) && filled(input.decide) && filled(input.act);
}

/** 예시 답과 대조했는지: 체크가 하나라도 있거나 "대조했어요"를 눌렀다 */
export function analysisCompared(input: AnalysisInput): boolean {
  return input.compared === true || Object.values(input.matched ?? {}).some(Boolean);
}

/** 학생이 적은 글을 문항 답 숫자로. 비었거나 숫자가 아니면 null */
export function parseGiven(text: string | undefined): number | null {
  if (text === undefined || text.trim() === "") return null;
  // "1초" · "8번" · "2 회" 처럼 숫자 뒤에 단위를 붙여 써도 숫자로 본다 (숫자가 섞인 다른 글은 그대로 null)
  const m = /^\s*([-+]?(?:\d+\.?\d*|\.\d+))\s*[^\d\s.+-]*\s*$/.exec(text);
  const n = Number(m ? m[1] : text.trim());
  return Number.isFinite(n) ? n : null;
}

/** 읽기 체크 채점: 문항마다 맞았는지 */
export function gradeReadCheck(questions: readonly ReadQuestion[], answers: readonly (string | undefined)[]): boolean[] {
  return questions.map((q, i) => {
    const given = parseGiven(answers[i]);
    return given !== null && checkAnswer(q, given);
  });
}

/** "이 줄은 ___" 을 쓸 줄 번호 (빈 줄·주석 줄 빼고, 1부터) */
export function explainableLines(code: string): number[] {
  return code
    .replace(/\n$/, "")
    .split("\n")
    .flatMap((line, i) => (line.trim() === "" || line.trim().startsWith("#") ? [] : [i + 1]));
}

/** 완료 조건에 끼는 설정 (화면 쪽 설정 저장소를 여기서 import 하지 않고 값만 받는다) */
export type CompleteOptions = {
  /** 1분 설명 관문: mission·debug 는 판정 통과에 더해 교사 "설명 확인"(explained) 이 있어야 완료 */
  explainGate?: boolean;
};

/** mission·debug 의 판정이 통과했는지 (관문을 보기 전 조건). 다른 유형은 false */
export function judgePassed(step: Step, input: Record<string, unknown>): boolean {
  switch (step.type) {
    case "mission":
      return (input as MissionInput).passed === true;
    case "debug":
      return step.symptoms.every((_, i) => (input as DebugInput).passed?.[i] === true);
    default:
      return false;
  }
}

/** 관문이 켜진 mission·debug 가 판정은 통과했지만 아직 교사 "설명 확인"을 받지 않았는지 ("확인 대기") */
export function awaitingExplain(step: Step, input: Record<string, unknown>, opts?: CompleteOptions): boolean {
  if (opts?.explainGate !== true) return false;
  if (step.type !== "mission" && step.type !== "debug") return false;
  return judgePassed(step, input) && (input as MissionInput | DebugInput).explained !== true;
}

/** 완료 버튼이 꺼져 있을 때 무엇이 남았는지 한 문장. 다 됐거나 알려 줄 말이 없으면 null */
export function completionHint(step: Step, input: Record<string, unknown>, opts?: CompleteOptions): string | null {
  if (canComplete(step, input, opts)) return null;
  const firstEmpty = (n: number, get: (i: number) => unknown) => Array.from({ length: n }, (_, i) => i).find((i) => !filled(get(i)));
  switch (step.type) {
    case "problem": {
      const i = firstEmpty(step.questions.length, (i) => (input as ProblemInput).answers?.[i]);
      return i === undefined ? null : `${i + 1}번 질문에 내 생각을 적어요`;
    }
    case "predict": {
      const i = firstEmpty(step.blanks.length, (i) => (input as PredictInput).answers?.[i]);
      return i === undefined ? null : `${i + 1}번 예상을 적어요`;
    }
    case "analysis": {
      const a = input as AnalysisInput;
      if (!analysisFilled(a)) return "세 칸을 모두 적어요";
      if (a.revealed !== true) return "「예시 답 보기」를 눌러 내 답과 견줘요";
      return "예시 답에서 내 답에도 있는 것을 체크하거나 「대조했어요」를 눌러요";
    }
    case "readcheck": {
      const results = (input as ReadCheckInput).results ?? [];
      const left = step.questions.filter((_, i) => results[i] !== true).length;
      return `문항을 모두 맞히면 끝나요 (남은 문항 ${left}개)`;
    }
    case "reflect": {
      const i = firstEmpty(step.prompts.length, (i) => (input as ReflectInput).prompts?.[i]);
      return i === undefined ? null : `${i + 1}번 칸에 오늘 생각을 적어요`;
    }
    case "run":
      return "보드를 연결하고 「실행」을 눌러 코드를 돌려 봐요";
    case "design": {
      // 설계는 빈칸 → 번역표 → 블록 조립 순서로 열린다. 아직 채점하기 버튼이 없는 단계에서는 지금 할 일을 말한다
      const d = input as DesignInput;
      if (d.blanksDone !== true) return "설계도 빈칸을 채우고 「빈칸 확인」을 눌러요";
      if (d.tableDone !== true) return "번역표를 확인하면 블록 조립이 열려요";
      return "블록을 조립하고 「채점하기」를 눌러 통과해요";
    }
    case "mission":
      return awaitingExplain(step, input, opts) ? "선생님 확인을 받으면 누를 수 있어요" : "「채점하기」를 눌러 통과해요";
    case "debug": {
      if (awaitingExplain(step, input, opts)) return "선생님 확인을 받으면 누를 수 있어요";
      const left = step.symptoms.filter((_, i) => (input as DebugInput).passed?.[i] !== true).length;
      return `고치지 않은 증상이 ${left}개 남았어요`;
    }
    case "app": {
      const a = input as AppInput;
      if (!appCheckPassed(step, a)) return "AI 결과를 붙여 넣고 「검사」를 통과해요";
      const left = step.readcheck.filter((_, i) => a.results?.[i] !== true).length;
      return `아래 읽기 체크를 모두 맞혀요 (남은 문항 ${left}개)`;
    }
    case "bughunt": {
      const b = input as BugHuntInput;
      const i = step.problems.findIndex((_, n) => !(b.found?.[n] === true && b.passed?.[n] === true && filled(b.explanations?.[n])));
      return i < 0 ? null : `문제 ${i + 1}을 끝내요`;
    }
    default:
      return null;
  }
}

/**
 * 완료 버튼을 켤 수 있는지. run 은 실행 성공, mission 은 판정 통과, debug 는 모든 증상 통과, design 은 조립 판정 통과,
 * app 은 붙여넣기 검사 통과 + 읽기 체크 통과 (보드 저장은 선택).
 * opts.explainGate 가 켜져 있으면 mission·debug 는 교사 "설명 확인"(explained) 까지 있어야 한다.
 */
export function canComplete(step: Step, input: Record<string, unknown>, opts?: CompleteOptions): boolean {
  switch (step.type) {
    case "bughunt": {
      const b = input as BugHuntInput;
      return step.problems.every((_, i) => b.found?.[i] === true && b.passed?.[i] === true && filled(b.explanations?.[i]));
    }
    case "problem":
      return step.questions.every((_, i) => filled((input as ProblemInput).answers?.[i]));
    case "predict":
      return step.blanks.every((_, i) => filled((input as PredictInput).answers?.[i]));
    case "analysis": {
      const a = input as AnalysisInput;
      return analysisFilled(a) && a.revealed === true && analysisCompared(a);
    }
    case "readcheck": {
      const results = (input as ReadCheckInput).results ?? [];
      return step.questions.every((_, i) => results[i] === true);
    }
    case "reflect":
      return step.prompts.every((_, i) => filled((input as ReflectInput).prompts?.[i]));
    case "run":
      return (input as RunInput).ran === true;
    case "mission":
    case "debug":
      return judgePassed(step, input) && !awaitingExplain(step, input, opts);
    case "design":
      return (input as DesignInput).passed === true;
    case "app":
      return appCompleted(step, input as AppInput);
    default:
      return false;
  }
}
