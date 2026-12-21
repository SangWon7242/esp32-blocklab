import { registerBlocks } from "@/blocks";
import { codeToBlocks } from "@/parser";
import { loadChapters, type LoadedChapter } from "../content";
import { allSteps } from "../gating";
import { judge, type JudgeResult } from "../judge";

/*
 * 시험용: 챕터 미션 · 디버깅 규칙으로 코드를 채점한다 (교차 검토에서 찾은 오답이 떨어지는지 확인).
 *   expect(gradeMission("27-led-bar", "mission1", code).pass).toBe(false);
 * 이름이 *.test.ts 가 아니라 시험으로 돌지 않는다.
 */

let registered = false;

export function chapterOf(id: string): LoadedChapter {
  if (!registered) {
    registerBlocks();
    registered = true;
  }
  const ch = loadChapters().find((c) => c.id === id);
  if (!ch) throw new Error(`챕터가 없어요: ${id}`);
  return ch;
}

function stepOf(chapterId: string, stepId: string) {
  const step = allSteps(chapterOf(chapterId)).find((s) => s.id === stepId);
  if (!step) throw new Error(`${chapterId}: 단계가 없어요: ${stepId}`);
  return step;
}

function blocksOf(code: string): unknown {
  const r = codeToBlocks(code);
  return r.ok ? r.json : undefined;
}

/** 미션 규칙으로 채점 */
export function gradeMission(chapterId: string, stepId: string, code: string): JudgeResult {
  const ch = chapterOf(chapterId);
  const step = stepOf(chapterId, stepId);
  if (step.type !== "mission") throw new Error(`${chapterId}/${stepId} 는 미션이 아니에요`);
  return judge(step.rules, { code, blocksJson: blocksOf(code) }, ch.files);
}

/** 디버깅 단계 공통 규칙 + 증상 k(0부터) 규칙으로 채점 */
export function gradeSymptom(chapterId: string, stepId: string, k: number, code: string): JudgeResult {
  const ch = chapterOf(chapterId);
  const step = stepOf(chapterId, stepId);
  if (step.type !== "debug") throw new Error(`${chapterId}/${stepId} 는 디버깅이 아니에요`);
  return judge([...step.rules, ...step.symptoms[k].rules], { code, blocksJson: blocksOf(code) }, ch.files);
}

/** 미션의 정답 파일들 (answerCode + answerVariants) */
export function missionAnswers(chapterId: string, stepId: string): string[] {
  const ch = chapterOf(chapterId);
  const step = stepOf(chapterId, stepId);
  if (step.type !== "mission" || !step.answerCode) throw new Error(`${chapterId}/${stepId}: 정답이 없어요`);
  return [step.answerCode, ...(step.answerVariants ?? []).map((v) => v.file)].map((f) => ch.files[f]);
}

/** 디버깅 증상 k 의 고장 코드와 강사 정답 코드 */
export function symptomCodes(chapterId: string, stepId: string, k: number): { broken: string; answer: string } {
  const step = stepOf(chapterId, stepId);
  if (step.type !== "debug") throw new Error(`${chapterId}/${stepId} 는 디버깅이 아니에요`);
  const s = step.symptoms[k];
  return { broken: s.code, answer: s.answer?.code ?? s.code };
}

/** 파일 내용 */
export function fileOf(chapterId: string, name: string): string {
  const f = chapterOf(chapterId).files[name];
  if (f === undefined) throw new Error(`${chapterId}: 파일이 없어요: ${name}`);
  return f;
}
