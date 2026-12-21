import type { Step } from "./schema";

/** 일부만 입력한 시간을 전체 수업 시간으로 안내하지 않는다. */
export function lessonDuration(steps: readonly Pick<Step, "minutes" | "optional">[]): string {
  const required = steps.filter(step => !step.optional);
  if (!required.length || required.some(step => !step.minutes)) return "";
  const total = required.reduce((sum, step) => sum + step.minutes!, 0);
  return required.length === steps.length ? `약 ${total}분` : `필수 약 ${total}분 · 선택 별도`;
}
