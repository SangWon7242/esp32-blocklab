import { RangeSetBuilder, type EditorState, type Extension } from "@codemirror/state";
import { Decoration, EditorView, ViewPlugin, WidgetType, type DecorationSet, type ViewUpdate } from "@codemirror/view";
import { BLANK, blankLines } from "@/lint/blanks";
import { stripComment } from "@/parser/normalize";

/*
 * 「코드로 다시 쓰기」 빈칸 단계 (lib-v1.30.0): 코드의 ____ 를 글자 대신 점선 빈칸으로 그린다 (성찰 코드 빈칸과 같은 모양).
 * 빈칸 자리는 시작 코드의 ____ 줄 — 줄 수가 시작 코드와 같으면 채운 뒤에도 그 자리를 빈칸으로 보고(채운 조각은 실선 칸),
 * 줄 수가 달라졌으면 지금 ____ 가 남은 줄만.
 *   빈 칸을 누르면 그 칸을 고른다(파란 테두리) → 보기 조각을 누르면 그 칸에 들어간다
 *   채운 칸을 누르면 조각이 빠진다(다시 ____) — 편집기 되돌리기(Ctrl+Z)에 남는다
 * 칸은 한 덩어리(atomic)라 커서가 칸 안으로 들어가지 않는다. 칸을 고른 채로 직접 치면 그 칸에 들어간다.
 */

type Slot = { line: number; from: number; to: number; text: string | null };

/** 줄의 코드 부분 (들여쓰기 뒤 ~ 줄 끝 주석 앞) */
function codeRange(state: EditorState, n: number): { from: number; to: number; code: string } {
  const line = state.doc.line(n);
  const body = stripComment(line.text).replace(/\s+$/, "");
  const indent = /^\s*/.exec(body)![0].length;
  return { from: line.from + indent, to: line.from + body.length, code: body.slice(indent) };
}

/** 지금 문서의 빈칸 자리 */
export function blankSlots(state: EditorState, startCode: string): Slot[] {
  const doc = state.doc.toString();
  const start = startCode.split("\n");
  const lines = state.doc.lines === start.length ? blankLines(startCode) : blankLines(doc);
  return lines.filter((n) => n <= state.doc.lines).map((n) => {
    const r = codeRange(state, n);
    return { line: n, from: r.from, to: r.to, text: r.code === BLANK || !r.code ? null : r.code };
  });
}

class SlotWidget extends WidgetType {
  readonly line: number;
  readonly text: string | null;
  readonly active: boolean;

  constructor(line: number, text: string | null, active: boolean) {
    super();
    this.line = line;
    this.text = text;
    this.active = active;
  }

  eq(o: SlotWidget) { return o.line === this.line && o.text === this.text && o.active === this.active; }

  toDOM(view: EditorView) {
    const el = document.createElement("span");
    el.setAttribute("role", "button");
    el.setAttribute("aria-label", `${this.line}번 줄 빈칸`);
    el.dataset.testid = "code-blank";
    if (this.text) el.dataset.filled = "true";
    if (this.active) el.dataset.active = "true";
    el.className = `cm-blank-slot ${this.text ? "cm-blank-filled" : "cm-blank-empty"}${this.active ? " cm-blank-active" : ""}`;
    el.textContent = this.text ?? " ";
    el.title = this.text ? "누르면 조각이 빠져요" : "누른 뒤 보기 조각을 눌러요";
    el.addEventListener("mousedown", (e) => {
      e.preventDefault();
      if (view.state.readOnly) return;
      const pos = view.posAtDOM(el);
      const n = view.state.doc.lineAt(pos).number;
      const r = codeRange(view.state, n);
      if (this.text) {
        // 조각 빼기: 코드 부분만 ____ 로 (들여쓰기 · 힌트 주석은 그대로)
        view.dispatch({
          changes: { from: r.from, to: r.to, insert: BLANK },
          selection: { anchor: r.from, head: r.from + BLANK.length },
          userEvent: "input",
        });
      } else {
        view.dispatch({ selection: { anchor: r.from, head: r.to } });
      }
      view.focus();
    });
    return el;
  }

  /** 누르기는 칸이 맡고, 끌어 놓기는 편집기(onCodeDrop)로 보낸다 */
  ignoreEvent(e: Event) { return !e.type.startsWith("drag") && e.type !== "drop"; }
}

function build(view: EditorView, startCode: string): DecorationSet {
  const { state } = view;
  const head = state.doc.lineAt(state.selection.main.head).number;
  const b = new RangeSetBuilder<Decoration>();
  for (const s of blankSlots(state, startCode)) {
    if (s.to <= s.from) continue;
    b.add(s.from, s.to, Decoration.replace({ widget: new SlotWidget(s.line, s.text, s.line === head) }));
  }
  return b.finish();
}

const slotTheme = EditorView.baseTheme({
  ".cm-blank-slot": {
    display: "inline-block",
    minWidth: "8ch",
    padding: "0 0.6ch",
    borderRadius: "6px",
    // 테두리 대신 outline — 줄 높이를 바꾸지 않는다
    outline: "1.5px dashed #94a3b8",
    outlineOffset: "-1.5px",
    backgroundColor: "#ffffff",
    cursor: "pointer",
    lineHeight: "inherit",
    verticalAlign: "baseline",
  },
  ".cm-blank-filled": { outline: "1.5px solid #94a3b8", backgroundColor: "#f8fafc", color: "#0f172a", minWidth: "0" },
  ".cm-blank-active": { outline: "2px solid #3b82f6", outlineOffset: "-2px", backgroundColor: "rgba(59, 130, 246, 0.08)" },
  ".cm-blank-slot:hover": { backgroundColor: "rgba(59, 130, 246, 0.06)" },
});

/** 빈칸 그리기 (startCode = 시작 코드) */
export function blankSlotsExtension(startCode: string): Extension {
  const plugin = ViewPlugin.fromClass(class {
    decorations: DecorationSet;
    constructor(view: EditorView) { this.decorations = build(view, startCode); }
    update(u: ViewUpdate) {
      if (u.docChanged || u.selectionSet) this.decorations = build(u.view, startCode);
    }
  }, { decorations: (v) => v.decorations });
  return [
    plugin,
    slotTheme,
    EditorView.atomicRanges.of((view) => view.plugin(plugin)?.decorations ?? Decoration.none),
  ];
}
