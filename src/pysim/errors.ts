import { parseTraceback } from "@/device/traceback";
import { errorMeaning } from "@/track/bugHunt";
import { sourceLine, type Transformed } from "./transform";

/*
 * 코드가 멈춘 까닭을 학생에게 보일 말로. 영어 오류 글은 보드에서 보는 것과 같게 그대로 두고,
 * 그 아래에 쉬운 풀이(고장 난 코드 고치기 단계와 같은 말 — errorMeaning)를 붙인다.
 */

export type PyError = {
  /** python: 코드의 오류 · runaway: 쉬지 않고 돌아서 끔 · crash: 인터프리터가 죽음 */
  kind: "python" | "runaway" | "crash";
  /** 오류 이름 (NameError …) */
  name: string;
  /** 원래 코드의 줄 (모르면 null) */
  line: number | null;
  /** 오류 글 한 줄 (예: "NameError: name 'ledd' isn't defined") */
  message: string;
  /** 창에 찍을 글 (한 줄씩) */
  say: string[];
};

export const RUNAWAY_TEXT = "코드가 쉬지 않고 돌아서 멈췄어요. 반복 안에 time.sleep 을 넣어 보세요.";
export const CRASH_TEXT = "화면 속 보드가 멈췄어요. 다시 실행해 보세요.";

export const runawayError = (): PyError => ({ kind: "runaway", name: "", line: null, message: RUNAWAY_TEXT, say: [RUNAWAY_TEXT] });
export const crashError = (): PyError => ({ kind: "crash", name: "", line: null, message: CRASH_TEXT, say: [CRASH_TEXT] });

export function explainPyError(text: string, name: string, t: Pick<Transformed, "lineMap">): PyError {
  const parsed = parseTraceback(text);
  const message = parsed?.message || text.trim().split("\n").at(-1) || name;
  const line = parsed?.line != null ? sourceLine(t, parsed.line) : null;
  const say = [line ? `${line}번 줄에서 멈췄어요.` : "코드가 멈췄어요.", message];
  const module = /no module named '([^']+)'/.exec(message)?.[1];
  const member = /can't import name (\w+)/.exec(message)?.[1];
  if (module || member) say.push(`「${module ?? member}」 는 화면 속 보드가 아직 몰라요. 진짜 보드에 연결해서 실행해 보세요.`);
  else if (/^OSError: (\[Errno )?116/.test(message)) say.push("센서가 대답하지 않았어요. 코드의 핀 번호가 배선과 같은지 봐요.");
  else for (const [, meaning] of errorMeaning(message)) say.push(meaning);
  return { kind: "python", name, line, message, say };
}
