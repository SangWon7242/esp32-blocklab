import { toast } from "sonner";

/*
 * 직접 쓰기 단계의 복사 · 붙여넣기: 코드 칸에서 복사 · 잘라낸 글(내 코드)만 다시 붙여넣을 수 있다.
 * 바깥에서 가져온 글(다른 창의 정답 코드 등)은 막는다. 「보기」 조각은 애초에 복사되지 않는다(BlankChoices).
 */

const KEEP = 50;
let copies: string[] = [];

const same = (text: string) => text.replace(/\r\n?/g, "\n").trim();

export function rememberText(text: string): void {
  const t = same(text);
  if (!t) return;
  copies = [...copies.filter((c) => c !== t), t].slice(-KEEP);
}

export const canPaste = (text: string): boolean => copies.includes(same(text));

export function forgetCopies(): void {
  copies = [];
}

/** 한 줄짜리 빈칸에 붙일 글: 여러 줄은 한 줄로, 앞 들여쓰기는 뗀다 */
export function oneLine(text: string): string {
  if (!/^\s|[\r\n]/.test(text)) return text;
  return text.trim().replace(/\s*[\r\n]+\s*/g, " ");
}

/** 코드 칸의 copy · cut 때: 무엇을 가져갔는지 기억한다 (편집기 복사 처리 뒤에 부를 것) */
export function rememberCopy(event: ClipboardEvent): void {
  const t = event.target;
  if (t instanceof HTMLInputElement) rememberText(t.value.slice(t.selectionStart ?? 0, t.selectionEnd ?? 0));
  else rememberText(event.clipboardData?.getData("text/plain") || document.getSelection()?.toString() || "");
}

/** 코드 칸의 paste 때: 내 코드가 아니면 막고 알린다. 빈칸(input)에는 한 줄로 다듬어 넣는다 */
export function guardPaste(event: ClipboardEvent): void {
  const text = event.clipboardData?.getData("text/plain") ?? "";
  if (!canPaste(text)) {
    event.preventDefault();
    toast.info("여기 코드 칸에서 복사한 것만 붙여넣을 수 있어요", { id: "write-code" });
    return;
  }
  if (event.target instanceof HTMLInputElement && oneLine(text) !== text) {
    event.preventDefault();
    // execCommand 는 되돌리기(Ctrl+Z) 기록이 남는다
    document.execCommand("insertText", false, oneLine(text));
  }
}
