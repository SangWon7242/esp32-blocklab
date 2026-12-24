import { useEffect, useRef } from "react";
import { EditorState, Compartment, StateEffect, StateField, type Extension } from "@codemirror/state";
import { EditorView, Decoration, type DecorationSet, keymap, lineNumbers, highlightActiveLine } from "@codemirror/view";
import { defaultKeymap, history, historyKeymap, indentWithTab } from "@codemirror/commands";
import { python } from "@codemirror/lang-python";
import { syntaxHighlighting, defaultHighlightStyle, indentUnit } from "@codemirror/language";
import { cn } from "@/lib/utils";
import { codeFontSize, CODE_FONT_FAMILY, CODE_FONT_SIZE_DEFAULT, CODE_FONT_SIZE_VAR, CODE_LINE_HEIGHT, useCodeFontSize } from "@/host/codeFontSize";
import { createEchoGuard } from "./echoGuard";
import { pinCommentFollow } from "./pinCommentFollow";
import { blankSlotsExtension } from "./blankSlots";
import { guardPaste, rememberCopy } from "./ownClipboard";

type Props = {
  value: string;
  readOnly: boolean;
  onChange: (code: string) => void;
  /** 1-based. null 이면 강조 없음 */
  errorLine?: number | null;
  /**
   * 여러 줄 장식 (1-based). 문제 줄은 수준별 색, focus 는 지금 살펴보는 줄(파란 띠 + 왼쪽 선),
   * mark 는 바깥(코치)이 고른 줄 범위(보라 띠 + 왼쪽 선, lib-v1.1.0)
   */
  highlightLines?: LineHighlight[];
  /** 줄 번호를 누르면 그 줄 (1-based) */
  onLineClick?: (line: number) => void;
  /** 학생이 고른 글자 크기가 이보다 작으면 이 크기 (px, 행사용 AiCardEditor 의 큰 글씨) */
  minFontSize?: number;
  /** 직접 쓰기 단계: 끌어 놓기를 막고, 붙여넣기는 코드 칸에서 복사한 것만 (ownClipboard.ts) */
  blockTransfer?: boolean;
  /** 「코드로 다시 쓰기」 빈칸 단계의 시작 코드. 있으면 ____ 를 입력 칸으로 그린다 (blankSlots.ts) */
  blankStart?: string;
  /** 읽기 전용(블록 모드)인데 글자를 치려 할 때. 왜 안 써지는지 알려 준다 */
  onReadOnlyEdit?: () => void;
  className?: string;
};

export type HighlightKind = "error" | "warning" | "info" | "focus" | "mark";
export type LineHighlight = { line: number; kind: HighlightKind };

const NO_HIGHLIGHTS: LineHighlight[] = [];

const setHighlights = StateEffect.define<LineHighlight[]>();
const highlightField = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(deco, tr) {
    deco = deco.map(tr.changes);
    for (const e of tr.effects) {
      if (!e.is(setHighlights)) continue;
      const ranges = e.value
        .filter((h) => h.line >= 1 && h.line <= tr.state.doc.lines)
        .map((h) => Decoration.line({ class: `cm-lint-${h.kind}` }).range(tr.state.doc.line(h.line).from));
      deco = Decoration.set(ranges, true);
    }
    return deco;
  },
  provide: (f) => EditorView.decorations.from(f),
});

const setErrorLine = StateEffect.define<number | null>();
const errorLineField = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(deco, tr) {
    deco = deco.map(tr.changes);
    for (const e of tr.effects) {
      if (!e.is(setErrorLine)) continue;
      if (e.value == null || e.value < 1 || e.value > tr.state.doc.lines) return Decoration.none;
      const line = tr.state.doc.line(e.value);
      deco = Decoration.set([Decoration.line({ class: "cm-error-line" }).range(line.from)]);
    }
    return deco;
  },
  provide: (f) => EditorView.decorations.from(f),
});

const theme = EditorView.theme({
  // 글자 크기는 .blocklab 루트의 CSS 변수 (학생이 고른 값, src/host/codeFontSize.ts). 줄 번호 칸도 같은 크기·줄 높이를 따른다
  "&": { height: "100%", fontSize: `var(${CODE_FONT_SIZE_VAR}, ${CODE_FONT_SIZE_DEFAULT}px)` },
  // 글꼴은 D2Coding (index.css @font-face). 리가처는 끈다 (학생이 != 를 한 글자로 잘못 읽지 않게)
  ".cm-scroller": { fontFamily: CODE_FONT_FAMILY, lineHeight: String(CODE_LINE_HEIGHT), fontVariantLigatures: "none", fontFeatureSettings: '"liga" 0, "calt" 0' },
  ".cm-error-line": { backgroundColor: "rgba(239, 68, 68, 0.12)" },
  ".cm-lint-info": { backgroundColor: "rgba(148, 163, 184, 0.12)" },
  ".cm-lint-warning": { backgroundColor: "rgba(245, 158, 11, 0.12)" },
  ".cm-lint-error": { backgroundColor: "rgba(239, 68, 68, 0.12)" },
  // 코치가 고른 줄 범위. 살펴보는 줄(focus)이 같은 줄에 붙으면 focus 가 앞선다 (아래에 있어서)
  ".cm-line.cm-lint-mark": { backgroundColor: "rgba(139, 92, 246, 0.16)", boxShadow: "inset 3px 0 0 #8b5cf6" },
  // 강조 줄은 문제 줄 색보다 앞선다 (같은 줄에 둘 다 붙을 수 있다)
  ".cm-line.cm-lint-focus": { backgroundColor: "rgba(59, 130, 246, 0.15)", boxShadow: "inset 3px 0 0 #3b82f6" },
  ".cm-lineNumbers .cm-gutterElement": { cursor: "pointer" },
  "&.cm-focused": { outline: "none" },
});

/** 학생이 고른 글자 크기 (px). 기본 테마의 CSS 변수보다 앞선다 */
const fontSizeTheme = (px: number) => EditorView.theme({ "&": { fontSize: `${px}px` } });

export function CodePanel({ value, readOnly, onChange, errorLine = null, highlightLines = NO_HIGHLIGHTS, onLineClick, minFontSize = 0, blockTransfer, blankStart, onReadOnlyEdit, className }: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView | null>(null);
  const readOnlyComp = useRef(new Compartment());
  const fontSizeComp = useRef(new Compartment());
  const blankComp = useRef(new Compartment());
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const onLineClickRef = useRef(onLineClick);
  onLineClickRef.current = onLineClick;
  const blockTransferRef = useRef(blockTransfer);
  blockTransferRef.current = blockTransfer;
  const onReadOnlyEditRef = useRef(onReadOnlyEdit);
  onReadOnlyEditRef.current = onReadOnlyEdit;

  /** 편집기가 보낸 글. 늦게 돌아온 메아리로 문서를 덮어 막 친 글자를 지우지 않게 한다 */
  const echoRef = useRef(createEchoGuard());
  /** value 를 문서에 넣는 동안은 onChange 를 다시 보내지 않는다 */
  const applyingRef = useRef(false);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const extensions: Extension[] = [
      EditorView.lineWrapping,
      lineNumbers({
        domEventHandlers: {
          mousedown(view, line, event) {
            onLineClickRef.current?.(view.state.doc.lineAt(line.from).number);
            // 줄 번호를 눌러도 포커스를 옮기지 않는다. 고칠 수 있는 편집기(코드 모드)면 키보드 포커스를 편집기에 둬
            // 다음 글자가 다른 곳으로 가지 않게 하고, 읽기 전용(블록 모드)이면 막 고른 블록의 선택·포커스를 지킨다
            event.preventDefault();
            if (!view.state.readOnly) view.focus();
            return true;
          },
        },
      }),
      highlightActiveLine(), history(), python(), indentUnit.of("    "),
      // 핀 숫자를 고치면 그 줄 주석의 번호도 (학생 입력에만. value 로 넣는 글은 그대로)
      pinCommentFollow(),
      syntaxHighlighting(defaultHighlightStyle), keymap.of([...defaultKeymap, ...historyKeymap, indentWithTab]),
      readOnlyComp.current.of(EditorState.readOnly.of(readOnly)),
      errorLineField, highlightField, theme, fontSizeComp.current.of(fontSizeTheme(Math.max(minFontSize, codeFontSize()))),
      blankComp.current.of(blankStart === undefined ? [] : blankSlotsExtension(blankStart)),
      EditorView.updateListener.of((u) => {
        if (!u.docChanged || applyingRef.current) return;
        const text = u.state.doc.toString();
        echoRef.current.emitted(text);
        onChangeRef.current(text);
      }),
    ];
    const view = new EditorView({ state: EditorState.create({ doc: value, extensions }), parent: host });
    viewRef.current = view;
    // 블록 모드의 코드 칸은 읽기 전용: 글자 · 지우기 · 줄 바꿈을 치면 그냥 무시되지 않고 이유를 알려 준다
    const onKey = (event: KeyboardEvent) => {
      if (!view.state.readOnly || !onReadOnlyEditRef.current || event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.key.length === 1 || ["Backspace", "Delete", "Enter", "Tab", "Process"].includes(event.key)) onReadOnlyEditRef.current();
    };
    host.addEventListener("keydown", onKey, true);
    // 직접 쓰기 단계의 붙여넣기 · 끌어 놓기. 편집기와 빈칸 입력 칸을 한 곳에서 본다
    // (먼저 막으면 CodeMirror 는 defaultPrevented 인 이벤트를 건너뛴다)
    const onPaste = (event: ClipboardEvent) => { if (blockTransferRef.current) guardPaste(event); };
    const onDrop = (event: DragEvent) => { if (blockTransferRef.current) event.preventDefault(); };
    // 복사 · 잘라내기는 편집기가 클립보드에 넣은 뒤(올라온 뒤)에 기억한다.
    // 직접 쓰는 칸에서 가져간 것만: 예측 · 실행의 원본 코드 보기를 복사해 와 붙이지 못하게
    const onCopy = (event: ClipboardEvent) => { if (blockTransferRef.current) rememberCopy(event); };
    host.addEventListener("paste", onPaste, true);
    host.addEventListener("drop", onDrop, true);
    host.addEventListener("copy", onCopy);
    host.addEventListener("cut", onCopy);
    return () => {
      host.removeEventListener("keydown", onKey, true);
      host.removeEventListener("paste", onPaste, true);
      host.removeEventListener("drop", onDrop, true);
      host.removeEventListener("copy", onCopy);
      host.removeEventListener("cut", onCopy);
      view.destroy();
      viewRef.current = null;
    };
    // value 는 아래 effect 가 따로 맞춘다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const firstBlankStart = useRef(blankStart);
  useEffect(() => {
    if (firstBlankStart.current === blankStart) return;
    firstBlankStart.current = blankStart;
    viewRef.current?.dispatch({ effects: blankComp.current.reconfigure(blankStart === undefined ? [] : blankSlotsExtension(blankStart)) });
  }, [blankStart]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    if (readOnly) echoRef.current.reset();
    view.dispatch({ effects: readOnlyComp.current.reconfigure(EditorState.readOnly.of(readOnly)) });
  }, [readOnly]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    const current = view.state.doc.toString();
    // 편집기가 보냈던 글이 debounce 뒤 돌아온 것이면 문서가 이미 더 앞서 있으니 그대로 둔다
    if (current === value || echoRef.current.isEcho(value)) return;
    applyingRef.current = true;
    try {
      view.dispatch({ changes: { from: 0, to: current.length, insert: value } });
    } finally {
      applyingRef.current = false;
    }
  }, [value]);

  useEffect(() => {
    viewRef.current?.dispatch({ effects: setErrorLine.of(errorLine) });
  }, [errorLine, value]);

  useEffect(() => {
    viewRef.current?.dispatch({ effects: setHighlights.of(highlightLines) });
  }, [highlightLines, value]);

  // 글자 크기를 바꾸면 크기 테마를 바꿔 끼운다. CSS 변수만 바뀌면 편집기가 줄 높이를 다시 재지 않아 줄 번호가 어긋난다
  // (테마가 바뀌면 CodeMirror 가 줄 높이·글자 폭을 다시 잰다)
  const fontSize = Math.max(minFontSize, useCodeFontSize());
  useEffect(() => {
    viewRef.current?.dispatch({ effects: fontSizeComp.current.reconfigure(fontSizeTheme(fontSize)) });
  }, [fontSize]);

  // 새로 강조한 줄이 화면 밖이면 보이게 스크롤한다
  // 살펴보는 줄이 없으면 코치가 고른 범위의 첫 줄
  const firstFocus = (highlightLines.find((h) => h.kind === "focus") ?? highlightLines.find((h) => h.kind === "mark"))?.line ?? null;
  useEffect(() => {
    const view = viewRef.current;
    if (!view || firstFocus == null || firstFocus > view.state.doc.lines) return;
    view.dispatch({ effects: EditorView.scrollIntoView(view.state.doc.line(firstFocus).from, { y: "nearest" }) });
  }, [firstFocus]);

  return <div ref={hostRef} className={cn("h-full w-full overflow-hidden", className)} data-testid="code-panel" />;
}
