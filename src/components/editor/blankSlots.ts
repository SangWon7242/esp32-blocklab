import { RangeSetBuilder, EditorState, type Extension } from "@codemirror/state";
import { Decoration, EditorView, ViewPlugin, WidgetType, type DecorationSet, type ViewUpdate } from "@codemirror/view";
import { BLANK, blankLines } from "@/lint/blanks";
import { stripComment } from "@/parser/normalize";

/* 빈칸은 점선 위젯으로, 직접 쓴 글은 편집할 수 있는 점선 장식으로 보인다. */

type Slot = { line: number; from: number; to: number; text: string | null };

/** 줄의 코드 부분 (들여쓰기 뒤 ~ 줄 끝 주석 앞) */
function codeRange(state: EditorState, n: number): { from: number; to: number; code: string } {
  const line = state.doc.line(n);
  const body = stripComment(line.text).replace(/\s+$/, "");
  const indent = /^\s*/.exec(line.text)![0].length;
  if (!body.trim()) return { from: line.from + indent, to: line.from + indent, code: "" };
  return { from: line.from + indent, to: line.from + body.length, code: body.slice(indent) };
}

/** 지금 문서의 빈칸 자리 */
export function blankSlots(state: EditorState, startCode: string): Slot[] {
  const doc = state.doc.toString();
  const start = startCode.split("\n");
  const lines = state.doc.lines === start.length ? blankLines(startCode) : blankLines(doc);
  return lines.filter((n) => n <= state.doc.lines).map((n) => {
    const r = codeRange(state, n);
    if (!r.code && state.doc.lines === start.length) {
      // 다 지운 칸: 시작 코드의 들여쓰기 자리에 (줄 끝 주석 앞 띄어쓰기까지 들여쓰기로 세지 않게)
      const line = state.doc.line(n);
      const suffixSpace = /\s*(?=#)/.exec(start[n - 1])?.[0].length ?? 0;
      const available = Math.max(0, r.from - line.from - (line.text.trimStart().startsWith("#") ? suffixSpace : 0));
      const at = line.from + Math.min(/^\s*/.exec(start[n - 1])![0].length, available);
      return { line: n, from: at, to: at, text: null };
    }
    return { line: n, from: r.from, to: r.to, text: r.code === BLANK || !r.code ? null : r.code };
  });
}

class SlotWidget extends WidgetType {
  readonly line: number;
  readonly active: boolean;
  constructor(line: number, active: boolean) { super(); this.line = line; this.active = active; }
  eq(o: SlotWidget) { return o.line === this.line && o.active === this.active; }
  toDOM(view: EditorView) {
    const el = document.createElement("span");
    el.setAttribute("role", "button");
    el.setAttribute("aria-label", `${this.line}번 줄 빈칸`);
    el.dataset.testid = "code-blank";
    el.className = this.active ? "cm-blank-slot cm-blank-active" : "cm-blank-slot";
    el.textContent = " ";
    el.addEventListener("mousedown", (e) => {
      e.preventDefault();
      if (view.state.readOnly) return;
      const r = codeRange(view.state, this.line);
      view.dispatch({ selection: { anchor: r.from, head: r.to } });
      view.focus();
    });
    return el;
  }
  ignoreEvent() { return true; }
}

function build(view: EditorView, startCode: string, emptyOnly = false): DecorationSet {
  const b = new RangeSetBuilder<Decoration>();
  for (const s of blankSlots(view.state, startCode)) {
    if (s.to <= s.from) continue;
    if (s.text === null) {
      const active = view.state.selection.ranges.some((r) => r.from <= s.to && r.to >= s.from);
      b.add(s.from, s.to, Decoration.replace({ widget: new SlotWidget(s.line, active) }));
    }
    else if (!emptyOnly) {
      const active = view.state.selection.ranges.some((r) => r.from <= s.to && r.to >= s.from);
      b.add(s.from, s.to, Decoration.mark({ class: active ? "cm-blank-filled cm-blank-active" : "cm-blank-filled", attributes: { "data-testid": "code-blank-filled" } }));
    }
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
  // 쓴 칸은 예전처럼 실선 + 옅은 바탕 (빈 칸만 점선)
  ".cm-blank-filled": { outline: "1.5px solid #94a3b8", outlineOffset: "-1.5px", borderRadius: "6px", backgroundColor: "#f8fafc" },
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
    EditorView.atomicRanges.of((view) => build(view, startCode, true)),
    EditorState.transactionFilter.of((tr) => {
      if (!tr.docChanged || tr.state.doc.lines !== startCode.split("\n").length) return tr;
      const empty = blankSlots(tr.state, startCode).find((s) => s.text === null && s.from >= s.to);
      if (!empty) return tr;
      // 다 지운 칸은 다시 ____ 빈칸으로 (위치는 tr 뒤 문서 기준이라 sequential)
      const line = tr.state.doc.line(empty.line);
      const indent = /^\s*/.exec(startCode.split("\n")[empty.line - 1])![0].length;
      const padding = " ".repeat(Math.max(0, indent - (empty.from - line.from)));
      const from = empty.from + padding.length;
      return [tr, { changes: { from: empty.from, insert: padding + BLANK }, selection: { anchor: from, head: from + BLANK.length }, sequential: true }];
    }),
  ];
}
