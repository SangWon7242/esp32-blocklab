import { Annotation, EditorState, Prec, RangeSetBuilder, type Extension, type TransactionSpec } from "@codemirror/state";
import { Decoration, EditorView, ViewPlugin, WidgetType, keymap, type DecorationSet, type ViewUpdate } from "@codemirror/view";
import { BLANK, blankLines } from "@/lint/blanks";
import { stripComment } from "@/parser/normalize";
import { blankBoxClass, blankInputClass, codeTokens } from "./blankBox";

/*
 * 빈칸은 편집기 안의 진짜 입력 칸(<input>)이다. 모양과 쓰는 법은 성찰 빈칸과 같다 (blankBox.ts).
 * 한글 조합 · Ctrl+A(칸 안만) · 복사 · 잘라내기 · 붙여넣기 · Ctrl+Z 는 입력 칸이 그대로 해 주고,
 * 친 글은 그때그때 문서의 그 줄에 넣는다 (다 지우면 ____). 칸 밖의 코드는 고칠 수 없다.
 */

type Slot = { line: number; from: number; to: number; text: string | null };

/** 입력 칸에서 온 바꿈 (이것만 통과시킨다) */
const fromBlank = Annotation.define<boolean>();

/** 그 줄에서 칸 글이 놓인 자리: 시작 코드의 ____ 앞(들여쓰기)과 뒤(주석) 사이. 치는 중의 띄어쓰기도 칸 글이다 */
function slotRange(text: string, start: string | undefined): { from: number; to: number } {
  const lead = /^\s*/.exec(text)![0].length;
  if (start === undefined || !start.includes(BLANK)) {
    const code = stripComment(text).replace(/\s+$/, "");
    return { from: lead, to: Math.max(lead, code.length) };
  }
  const at = start.indexOf(BLANK);
  const prefix = start.slice(0, at);
  const suffix = start.slice(at + BLANK.length);
  const from = text.startsWith(prefix) ? prefix.length : lead;
  if (!suffix) return { from, to: text.length };
  if (text.endsWith(suffix) && text.length - suffix.length >= from) return { from, to: text.length - suffix.length };
  // 주석이 바뀐 때(핀 번호 따라감): 주석 시작(「  #」)을 뒤에서 찾는다
  const mark = suffix.slice(0, suffix.indexOf("#") + 1);
  const comment = mark ? text.lastIndexOf(mark) : -1;
  return { from, to: comment >= from ? comment : text.length };
}

/** 지금 문서의 빈칸 자리. 줄 수가 시작 코드와 다르면(옛 저장 코드) ____ 가 남은 줄만 */
export function blankSlots(state: EditorState, startCode: string): Slot[] {
  const start = startCode.split("\n");
  const same = state.doc.lines === start.length;
  const lines = same ? blankLines(startCode) : blankLines(state.doc.toString());
  return lines.filter((n) => n <= state.doc.lines).map((n) => {
    const line = state.doc.line(n);
    const { from, to } = slotRange(line.text, same ? start[n - 1] : undefined);
    const value = line.text.slice(from, to);
    return { line: n, from: line.from + from, to: line.from + to, text: !value.trim() || value === BLANK ? null : value };
  });
}

/** 빈칸에 쓴 글을 문서에 넣는 바꿈 (비었으면 ____) */
export function writeBlank(state: EditorState, startCode: string, line: number, value: string): TransactionSpec | null {
  const slot = blankSlots(state, startCode).find((s) => s.line === line);
  if (!slot) return null;
  return {
    changes: { from: slot.from, to: slot.to, insert: value.trim() ? value : BLANK },
    annotations: fromBlank.of(true),
    userEvent: "input.type",
  };
}

const inputOf = (view: EditorView, line: number) => view.dom.querySelector<HTMLInputElement>(`input[data-blank-line="${line}"]`);

/** Tab · Enter 는 다음 칸, Shift+Tab 은 앞 칸 (끝에서는 돌아간다) */
function focusSlot(view: EditorView, startCode: string, here: number, dir: 1 | -1): boolean {
  const slots = blankSlots(view.state, startCode);
  if (!slots.length) return false;
  const ordered = dir === 1 ? slots : [...slots].reverse();
  const next = ordered.find((s) => (dir === 1 ? s.line > here : s.line < here)) ?? ordered[0];
  view.dispatch({ effects: EditorView.scrollIntoView(next.from, { y: "nearest" }) });
  const focus = () => inputOf(view, next.line)?.focus();
  // 화면 밖이라 아직 안 그려진 칸이면 스크롤 뒤에
  if (inputOf(view, next.line)) focus();
  else requestAnimationFrame(focus);
  return true;
}

/** 입력 칸의 지금 글에 맞춰 거울 글과 테두리를 다시 그린다 */
function paint(box: HTMLElement, input: HTMLInputElement, readOnly: boolean) {
  const value = input.value;
  const mirror = box.firstElementChild as HTMLElement;
  mirror.replaceChildren(...(value ? codeTokens(value) : [{ text: "\u00a0" }]).map(({ text, className }) => {
    const span = document.createElement("span");
    if (className) span.className = className;
    span.textContent = text;
    return span;
  }));
  box.className = `cm-blank-box ${blankBoxClass({ filled: !!value.trim(), locked: readOnly })}`;
  input.className = blankInputClass(readOnly);
  input.readOnly = readOnly;
  input.dataset.filled = value.trim() ? "true" : "false";
}

/**
 * 줄마다 입력 칸 하나를 계속 쓴다. 줄 강조(문제 · 오류)가 바뀌면 CodeMirror 는 줄 맨 앞의 위젯을 새로 만드는데,
 * 같은 요소를 다시 내주면 치는 중인 칸의 커서 · 한글 조합이 끊기지 않는다
 */
const boxes = new WeakMap<EditorView, Map<number, HTMLElement>>();

class SlotWidget extends WidgetType {
  readonly startCode: string;
  readonly line: number;
  readonly value: string;
  readonly readOnly: boolean;
  constructor(startCode: string, line: number, value: string, readOnly: boolean) {
    super();
    this.startCode = startCode;
    this.line = line;
    this.value = value;
    this.readOnly = readOnly;
  }
  eq(o: SlotWidget) { return o.startCode === this.startCode && o.line === this.line && o.value === this.value && o.readOnly === this.readOnly; }

  toDOM(view: EditorView) {
    const mine = boxes.get(view) ?? new Map<number, HTMLElement>();
    boxes.set(view, mine);
    const kept = mine.get(this.line);
    if (kept && this.updateDOM(kept)) return kept;
    const box = document.createElement("span");
    mine.set(this.line, box);
    box.style.minWidth = "8ch";
    // 줄 높이를 거의 그대로 두어 줄 번호와 어긋나지 않게 (칸 글의 밑줄을 코드 글에 맞춘다)
    box.style.verticalAlign = "baseline";
    box.style.lineHeight = "inherit";
    box.style.marginBlock = "-1px";
    box.dataset.testid = "code-blank-box";
    const mirror = document.createElement("span");
    mirror.setAttribute("aria-hidden", "true");
    const input = document.createElement("input");
    input.dataset.testid = "code-blank";
    input.dataset.blankLine = String(this.line);
    input.dataset.start = this.startCode;
    input.setAttribute("aria-label", `${this.line}번 줄 빈칸`);
    input.size = 1;
    input.autocomplete = "off";
    input.autocapitalize = "off";
    input.setAttribute("autocorrect", "off");
    input.spellcheck = false;
    input.value = this.value;
    input.addEventListener("input", () => {
      paint(box, input, view.state.readOnly);
      const spec = view.state.readOnly ? null : writeBlank(view.state, this.startCode, this.line, input.value);
      if (spec) view.dispatch(spec);
    });
    input.addEventListener("keydown", (e) => {
      if (e.isComposing || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key !== "Enter" && e.key !== "Tab") return;
      e.preventDefault();
      focusSlot(view, this.startCode, this.line, e.key === "Tab" && e.shiftKey ? -1 : 1);
    });
    box.append(mirror, input);
    paint(box, input, this.readOnly);
    return box;
  }

  updateDOM(box: HTMLElement) {
    const input = box.querySelector("input");
    if (!input || input.dataset.blankLine !== String(this.line) || input.dataset.start !== this.startCode) return false;
    // 밖에서 바뀐 때만 값을 넣는다 (치는 중에 넣으면 커서가 튀고 한글 조합이 끊긴다)
    if ((input.value.trim() ? input.value : "") !== this.value) input.value = this.value;
    paint(box, input, this.readOnly);
    return true;
  }

  ignoreEvent() { return true; }
}

function build(view: EditorView, startCode: string): DecorationSet {
  const b = new RangeSetBuilder<Decoration>();
  for (const s of blankSlots(view.state, startCode)) {
    // 줄 수가 달라진 옛 코드는 ____ 를 글 그대로 두고 편집기에서 고친다
    if (view.state.doc.lines !== startCode.split("\n").length) break;
    const widget = new SlotWidget(startCode, s.line, s.text ?? "", view.state.readOnly);
    b.add(view.state.doc.line(s.line).from, view.state.doc.line(s.line).from, Decoration.line({ class: "cm-blank-line" }));
    if (s.to > s.from) b.add(s.from, s.to, Decoration.replace({ widget }));
    else b.add(s.from, s.from, Decoration.widget({ widget }));
  }
  return b.finish();
}

const slotTheme = EditorView.baseTheme({
  // 문제 패널의 「빈칸이 남았어요」 줄 띠는 뺀다 (점선 칸이 이미 보인다)
  ".cm-line.cm-blank-line.cm-lint-info": { backgroundColor: "transparent" },
  // 코드는 고칠 수 없으니 커서가 있는 줄 파란 띠는 뺀다
  ".cm-activeLine": { backgroundColor: "transparent" },
});

/** 빈칸 그리기 (startCode = 시작 코드) */
export function blankSlotsExtension(startCode: string): Extension {
  const lineCount = startCode.split("\n").length;
  const plugin = ViewPlugin.fromClass(class {
    decorations: DecorationSet;
    constructor(view: EditorView) { this.decorations = build(view, startCode); }
    update(u: ViewUpdate) {
      if (u.docChanged || u.startState.readOnly !== u.state.readOnly) this.decorations = build(u.view, startCode);
    }
  }, { decorations: (v) => v.decorations });
  const fromLine = (view: EditorView) => view.state.doc.lineAt(view.state.selection.main.head).number;
  const jump = (view: EditorView, dir: 1 | -1) => view.state.doc.lines === lineCount && focusSlot(view, startCode, fromLine(view), dir);
  return [
    plugin,
    slotTheme,
    // 코드 글은 고를 수는 있어도 직접 칠 수는 없다 (입력은 빈칸에서만)
    EditorView.editable.compute(["doc"], (state) => state.doc.lines !== lineCount),
    EditorView.contentAttributes.of({ tabindex: "0" }),
    Prec.highest(keymap.of([
      { key: "Tab", run: (view) => jump(view, 1) },
      { key: "Shift-Tab", run: (view) => jump(view, -1) },
      { key: "Enter", run: (view) => jump(view, 1) },
    ])),
    EditorState.transactionFilter.of((tr) => {
      if (!tr.docChanged || tr.startState.doc.lines !== lineCount || tr.annotation(fromBlank)) return tr;
      return tr.isUserEvent("input") || tr.isUserEvent("delete") || tr.isUserEvent("move") ? [] : tr;
    }),
  ];
}
