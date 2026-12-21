/*
 * 노트북 패널(AI 눈 · 숫자로 가르치기)이 보드 함수 한 줄(on_card("…") · on_label("…") · send_data() …)을 불렀다가 오류가 났을 때 보여 줄 글.
 * 그 함수가 아예 없다는 NameError 일 때만 「실행」으로 코드를 올리라고 한다. 다른 오류(함수 안의 NameError 포함)는 보드가 낸 글을 그대로 보여 준다.
 */

/** fn 이 보드에 없다는 오류인지 (MicroPython: NameError: name 'on_label' isn't defined) */
export function isMissingFunction(fn: string, message: string): boolean {
  return new RegExp(`name '${fn}' (?:isn't|is not) defined`).test(message);
}

export function callErrorText(fn: string, message: string): string {
  if (isMissingFunction(fn, message)) return `보드가 ${fn} 를 몰라요. 먼저 「실행」을 눌러 코드를 보드에 올려 주세요`;
  return `보드 코드 오류: ${message || "알 수 없는 오류"}`;
}
