import type * as Blockly from "blockly";
import { useCallback, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useReducer, useRef, useState, type ReactNode, type Ref } from "react";
import {
  AlertTriangle, Blocks, Code2, PanelLeftClose, PencilLine, PanelLeftOpen, PanelRightClose, PanelRightOpen,
} from "lucide-react";
import { usePanelRef, type PanelSize } from "react-resizable-panels";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from "@/components/ui/resizable";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { BlocklyWorkspace, type BlocklyHandle } from "@/components/editor/BlocklyWorkspace";
import { CodePanel } from "@/components/editor/CodePanel";
import { blankLines } from "@/lint/blanks";
import { CodeFontSizeButton } from "@/components/editor/CodeFontSize";
import { BlockDocDialog } from "@/components/editor/BlockDocDialog";
import type { BlockDocRequest } from "@/components/editor/blockDocMenu";
import { findDoc } from "@/docs/catalog";
import type { LineMap, WorkspaceJson } from "@/codegen";
import type { ConsoleEntry, Issue } from "@/lint";
import { countCodeBlocks, editorReducer, initialEditorState, initialEditorStateFromBlocks, programForSave, type EditorState, type SaveProgram, type Source } from "./editorSync";
import { BottomPanel, type BottomTab } from "./BottomPanel";
import { ConsolePanel } from "./ConsolePanel";
import { DeviceBar } from "./DeviceBar";
import { FirmwareDialogHost } from "../firmware/FirmwareInstall";
import { blockTypesIn } from "./deviceConsole";
import { useDevice, type RunEndResult } from "./useDevice";
import { ProblemsPanel } from "./ProblemsPanel";
import { blockAtLine, highlightFor, markRange, useLint, type WorkspaceSnapshot } from "./useLint";
import { useIsNarrow } from "./useViewport";

/** 넓은 화면에서 어느 패널을 펼쳐 두었는지. 좁은 화면에서는 블록·코드 대신 지금 기준(source) 쪽만 보인다 */
export type Panels = { blocks: boolean; code: boolean; bottom: boolean };
const INITIAL_PANELS: Panels = { blocks: true, code: true, bottom: false };

type PanelToggleProps = {
  label: string;
  icon: typeof PanelLeftClose;
  /** 아이콘 옆 글자 (펼치기 버튼이 바로 옆 접기 버튼과 헷갈리지 않게) */
  text?: string;
  onClick(): void;
};

function PanelToggle({ label, icon: Icon, text, onClick }: PanelToggleProps) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button variant="ghost" size={text ? "sm" : "icon"} className={text ? "h-7" : "size-7"} aria-label={label} onClick={onClick}>
          <Icon className="size-4" />{text}
        </Button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}

/** 편집기가 지금 담고 있는 프로그램 (판정·저장용) */
export type EditorProgram = { code: string; blocksJson: WorkspaceJson | null };
export type EditorWorkbenchHandle = {
  /** debounce 중인 코드까지 반영한 지금 프로그램 */
  getProgram(): EditorProgram;
  /** 「작품으로 저장」에 넘길 프로그램: 코드 모드에서 code 가 블록과 맞지 않으면 blocksJson 은 null (lib-v1.0.4) */
  getSaveProgram(): SaveProgram;
  /** 예시 프로그램(코드)을 블록·코드 패널·검사에 함께 싣는다 (?example= 이 화면 안에서 바뀔 때) */
  openExample(code: string): void;
  /**
   * 편집기 전체를 이 코드로 바꾼다 (lib-v1.1.0, 코치 제안 「적용」). 블록으로 바뀌면 블록도 함께 바꾸고 지금 모드(블록·코드)를 지킨다.
   * 블록으로 바뀌지 않으면(문법 오류) 코드 모드로 글을 그대로 둔다. 바꾼 뒤의 저장용 프로그램을 돌려준다
   */
  replaceCode(code: string): SaveProgram;

};

export type EditorWorkbenchProps = {
  /** 처음 실을 코드 (마운트할 때 한 번만 읽는다) */
  initialCode: string;
  /**
   * 처음 실을 예시 프로그램 (블록 사전의 예시: import 없는 몸통). 있으면 initialCode 대신 "예시를 편집기에 열기"와
   * 같은 길로 싣는다(작업판이 만드는 코드로 코드 패널을 맞춘다). 블록으로 바꾸지 못하면 initialCode 가 남는다
   */
  initialExample?: string;
  /** 코드 대신 처음 실을 블록 JSON (있으면 initialCode 보다 먼저. 설계 조립 작업판) */
  initialBlocks?: WorkspaceJson | null;
  /** "code" 면 initialCode 를 코드 모드로 연다 (블록으로 바꾸지 못하는 작품, lib-v1.0.4). 설계 조립에서는 무시 */
  initialSource?: Source;
  /** 가짜 보드 (?device=fake 또는 설정) */
  fake: boolean;
  /** "보드에 저장" 버튼을 숨긴다 (트랙 단계) */
  hideSave?: boolean;
  /**
   * 설계 조립: 블록 모드로 고정하고(코드 탭을 끈다, 코드 패널은 읽기 전용) 일부러 흩어 둔 블록의
   * "떨어진 블록"(orphan) 경고를 내지 않는다. 판정이 블록 조립만 보게 한다.
   */
  assemblyMode?: boolean;
  /** 코드로 다시 쓰기 (lib-v1.23.0): 코드 모드 고정, 블록 패널 · 블록 탭을 막는다 */
  codeOnly?: boolean;
  /** 직접 쓰기 단계에서 붙여넣기와 끌어 놓기를 막는다. */
  blockTransfer?: boolean;
  /** 「코드로 다시 쓰기」 빈칸 단계의 시작 코드 (코드 패널이 ____ 를 점선 빈칸으로 그린다) */
  blankStart?: string;
  /**
   * 지금 코드를 기다리지 않고 바로 (코드 패널에 치거나 되돌릴 때마다, 그 밖의 변경은 반영된 뒤).
   * 「코드로 다시 쓰기」 보기 조각의 「썼음」 표시가 Ctrl+Z 를 바로 따라가게 한다
   */
  onCodeInput?(code: string): void;
  /** 코드·블록이 바뀔 때 */
  onProgram?(program: EditorProgram): void;
  /**
   * 실시간 함께 보기 (lib-v1.38.0): 코드 칸에 칠 때마다(기다리지 않고), 블록 · 모드가 바뀔 때마다 지금 모드와 코드.
   * 호스트가 솎아 보낸다
   */
  onLive?(state: { source: "blocks" | "code"; code: string }): void;
  /** 실행이 끝날 때: 결과(오류면 Traceback)와 그 실행의 보드 출력(stdout), 실행한 코드 */
  onRunEnd?(result: RunEndResult, output: string, code: string): void;
  /** 저장용 프로그램(programForSave)이 바뀔 때 (lib-v1.1.0, 코치 편집기: 문법 오류 여부까지 넘긴다). 처음 실린 것도 한 번 알린다 */
  onSaveProgram?(program: SaveProgram): void;
  /** 머리줄 보드 버튼 앞에 둘 단추 (「작품으로 저장」 — lib-v1.0.3) */
  actions?: ReactNode;
  /** 머리줄 맨 앞·맨 끝에 둘 것 (lib-v1.1.1, 자유 코딩 화면이 호스트 끼움 자리를 넘긴다) */
  toolbarStart?: ReactNode;
  toolbarEnd?: ReactNode;
  /** 머리줄 바로 다음에 둘 띠 (lib-v1.1.0, 코치 제안 상자) */
  banner?: ReactNode;
  /** 코드 칸에서 배경을 칠할 줄 범위 (1부터, 지금 코드 패널의 줄 기준. lib-v1.1.0 코치 강조) */
  markLines?: { start: number; end: number } | null;
  /** 보기만 한다 (lib-v1.1.0): 코드·블록 편집과 보드 단추를 막는다. 블록·코드 탭은 오갈 수 있다 */
  readOnly?: boolean;
  /** 보기만 할 때 작업판 위 알림 글 (lib-v1.38.0). 기본 「보기만 할 수 있어요」 */
  readOnlyLabel?: string;
  /** 블록 툴박스 (없으면 기본). 처음 마운트할 때만 읽는다 — 피지컬 AI 트랙은 「AI 눈」 카테고리를 더한다 (lib-v1.14.0) */
  toolbox?: Blockly.utils.toolbox.ToolboxDefinition;
  ref?: Ref<EditorWorkbenchHandle>;
};

/**
 * 블록·코드 편집기 + 보드 버튼 + 하단 문제/콘솔. 자유 코딩 화면과 트랙 편집기 단계가 함께 쓴다.
 * 부모 높이를 꽉 채운다 (h-full).
 */
/** 설계 조립에서 빼는 검사 규칙 */
const ASSEMBLY_IGNORED_RULES = ["orphan"] as const;

export function EditorWorkbench({
  initialCode, initialExample, initialBlocks, initialSource, fake, hideSave, assemblyMode, codeOnly, blockTransfer, blankStart, onCodeInput, onProgram, onLive, onRunEnd, onSaveProgram, actions, toolbarStart, toolbarEnd, banner, markLines, readOnly, readOnlyLabel, toolbox, ref,
}: EditorWorkbenchProps) {
  const [variant] = useState(() => (toolbox ? { toolbox } : undefined));
  /** 핸들의 openExample 이 최신 openExample 을 부르게 (useImperativeHandle 의존성에 넣지 않으려고) */
  const openExampleRef = useRef<(code: string) => void>(() => undefined);
  const [state, dispatch] = useReducer(
    editorReducer,
    null,
    () => (initialBlocks ? initialEditorStateFromBlocks(initialBlocks) : initialEditorState(initialCode, assemblyMode ? "blocks" : codeOnly ? "code" : initialSource)),
  );
  const blocklyRef = useRef<BlocklyHandle>(null);
  const debounceRef = useRef<number | undefined>(undefined);
  /** 아직 debounce 를 기다리는 코드. 탭을 바꿀 때 먼저 반영해야 마지막 입력이 사라지지 않는다 */
  const pendingCodeRef = useRef<string | null>(null);
  /**
   * 지금 기준. Radix Tabs 는 한 번 누를 때 onValueChange 를 두 번(mousedown, focus) 부르고, 두 번째는
   * 다시 그리기 전의 state 를 보므로 옛 블록을 다시 올린다. 같은 쪽으로의 전환은 여기서 걸러 낸다.
   */
  const sourceRef = useRef(state.source);
  sourceRef.current = state.source;
  /** 지금 state (실행·저장 버튼 콜백이 debounce 중인 코드를 반영할 때 읽는다) */
  const stateRef = useRef(state);
  stateRef.current = state;

  const container = useRef<HTMLDivElement>(null);
  const narrow = useIsNarrow(container);
  const narrowRef = useRef(narrow);
  narrowRef.current = narrow;
  const [panels, setPanels] = useState<Panels>(codeOnly ? { blocks: false, code: true, bottom: false } : INITIAL_PANELS);
  const [bottomTab, setBottomTab] = useState<BottomTab>("problems");
  const blocksPanelRef = usePanelRef();
  const codePanelRef = usePanelRef();
  // 좁은 화면에서는 탭처럼 지금 기준 쪽 하나만 보인다. 숨긴 쪽도 마운트는 유지한다(작업판 상태를 지킨다).
  const showBlocks = narrow ? state.source === "blocks" : panels.blocks;
  const showCode = narrow ? state.source === "code" : panels.code;

  /** 지금 보여야 할 패널. 그룹이 크기를 잰 뒤의 onResize 에서도 읽는다 */
  const wantRef = useRef({ blocks: showBlocks, code: showCode });
  const codeOnlyRef = useRef(codeOnly);
  codeOnlyRef.current = codeOnly;
  wantRef.current = { blocks: showBlocks, code: showCode };

  // 보일 패널을 펼치고 숨길 패널을 접는다. 둘 다 접을 수는 없으므로 펼치기를 먼저 한다.
  const applyVisibility = useCallback(() => {
    const targets = [
      { panel: blocksPanelRef.current, show: wantRef.current.blocks },
      { panel: codePanelRef.current, show: wantRef.current.code },
    ];
    for (const { panel, show } of targets) if (show && panel?.isCollapsed()) panel.expand();
    for (const { panel, show } of targets) if (!show && panel && !panel.isCollapsed()) panel.collapse();
  }, [blocksPanelRef, codePanelRef]);

  useLayoutEffect(applyVisibility, [showBlocks, showCode, applyVisibility]);

  /**
   * 패널 크기가 바뀔 때. 처음 그릴 때는 위 effect 가 그룹이 크기를 재기 전에 돌아 접기가 먹지 않으므로
   * (좁은 화면에서 숨긴 코드 패널 자리가 빈 칸으로 남던 원인), 크기가 원하는 상태와 어긋나면 다시 맞춘다.
   * 넓은 화면에서 손잡이를 끌어 패널을 접거나 펼친 것이면 버튼 상태가 따라간다.
   */
  const onPanelResize = useCallback((key: "blocks" | "code", size: PanelSize) => {
    const open = size.asPercentage > 0;
    // 코드만 쓰는 단계: 작업판은 늘 접혀 있다 (처음 크기를 잴 때 펼쳐진 것으로 읽혀 작업판이 반을 차지하던 것)
    if (narrowRef.current || (codeOnlyRef.current && key === "blocks" && open)) {
      if (open !== wantRef.current[key]) requestAnimationFrame(applyVisibility);
      return;
    }
    setPanels((p) => (p[key] === open ? p : { ...p, [key]: open }));
  }, [applyVisibility]);
  const onBlocksResize = useCallback((size: PanelSize) => onPanelResize("blocks", size), [onPanelResize]);
  const onCodeResize = useCallback((size: PanelSize) => onPanelResize("code", size), [onPanelResize]);

  /** 한쪽을 접으면 다른 쪽은 반드시 펼친다 (둘 다 접힌 화면은 없다) */
  const setSidePanel = (key: "blocks" | "code", open: boolean) => {
    const other = key === "blocks" ? "code" : "blocks";
    setPanels((p) => ({ ...p, [key]: open, ...(open ? {} : { [other]: true }) }));
  };

  /** 작업판에 블록을 올린 뒤 그 작업판(블록 id)으로 코드 지도를 다시 잰다. load 는 변경 이벤트를 내지 않는다 */
  const refreshMap = useCallback(() => {
    const handle = blocklyRef.current;
    if (handle) dispatch({ type: "mapUpdated", map: handle.getCodeWithMap().map });
  }, []);

  // 코드가 기준일 때: 파싱 결과가 바뀌면 작업판에 올린다 (보던 자리는 그대로)
  useEffect(() => {
    if (state.source === "code" && state.blocks) {
      blocklyRef.current?.load(state.blocks, { keepScroll: true });
      refreshMap();
    }
  }, [state.source, state.blocks, refreshMap]);

  // 처음 한 번: 예시 블록을 작업판에 올린다 (initialExample 은 아래 openExample 이 싣는다)
  useEffect(() => {
    if (initialExample === undefined && state.blocks) {
      blocklyRef.current?.load(state.blocks);
      refreshMap();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** 검사가 읽는 살아 있는 작업판 (블록 id 가 화면의 블록과 같다) */
  const readWorkspace = useCallback((): WorkspaceSnapshot | null => {
    const handle = blocklyRef.current;
    if (!handle) return null;
    const { code, map } = handle.getCodeWithMap();
    return { json: handle.getJson(), generated: code, map };
  }, []);
  const lintState = useLint(state, readWorkspace, assemblyMode ? ASSEMBLY_IGNORED_RULES : undefined);
  const { view, viewCode, issues, focus, setTarget } = lintState;

  // 검사 결과를 블록 경고 아이콘·테두리로
  useEffect(() => {
    blocklyRef.current?.setIssues(issues);
  }, [issues]);

  // 살펴보는 블록에 파란 테두리 (선택·포커스와 따로). 검사마다 다시 맞춰 다시 만들어진 블록에도 단다
  useEffect(() => {
    blocklyRef.current?.setFocusBlock(focus.blockId ?? null);
  }, [focus.blockId, view]);

  // 오류가 처음 생기면 하단 패널을 한 번 펼쳐 준다 (그 뒤로는 학생이 접은 대로 둔다).
  // 블록 조립(설계)은 흩어 둔 블록이라 시작부터 "먼저 준비해 주세요" 오류가 있다. 아무것도 안 했는데 빨간 줄이 펼쳐져 작업판을 가리지 않게 한다
  const autoOpenedRef = useRef(false);
  useEffect(() => {
    if (assemblyMode || autoOpenedRef.current || !issues.some((i) => i.level === "error")) return;
    autoOpenedRef.current = true;
    setPanels((p) => (p.bottom ? p : { ...p, bottom: true }));
  }, [issues]);

  const markStart = markLines?.start ?? null;
  const markEnd = markLines?.end ?? null;
  const highlightLines = useMemo(
    () => [...markRange(markStart, markEnd), ...highlightFor(issues, focus.lines)],
    [issues, focus.lines, markStart, markEnd],
  );

  /**
   * 블록을 선택하고(있으면) 그 블록의 코드 줄과 line 을 강조한다. 코드 모드에서는 작업판이 오버레이 아래에 숨어 있으므로
   * 블록을 가운데로 옮기기만 하고 키보드 포커스는 코드 편집기에 남긴다 (다음 글자·Backspace 가 숨은 블록을 지우지 않게).
   */
  const reveal = useCallback((blockId: string | undefined, line: number | undefined) => {
    const focus = sourceRef.current !== "code";
    const selected = blockId ? blocklyRef.current?.selectBlock(blockId, { focus }) ?? null : null;
    setTarget({ blockId: selected ?? blockId, line });
  }, [setTarget]);

  const onProblemSelect = useCallback((issue: Issue) => reveal(issue.blockId, issue.line), [reveal]);
  const onConsoleSelect = useCallback((entry: ConsoleEntry) => {
    if (entry.line === undefined && !entry.blockId) return;
    reveal(entry.blockId ?? (entry.line !== undefined ? blockAtLine(view, entry.line) : undefined), entry.line);
  }, [reveal, view]);
  const onLineClick = useCallback((line: number) => reveal(blockAtLine(view, line), line), [reveal, view]);

  /**
   * 보드 Traceback 이 가리킨 줄. 실행 직전에 반영한 코드는 검사(100ms 뒤)가 끝나야 줄 ↔ 블록 지도가 그 코드와 맞으므로
   * 그 코드로 잰 검사 결과가 나올 때까지 기다렸다가 강조한다. 그사이 코드가 바뀌었으면 줄이 어긋나므로 강조하지 않는다.
   */
  const [errorLine, setErrorLine] = useState<{ code: string; line: number } | null>(null);
  useEffect(() => {
    if (!errorLine) return;
    if (state.code !== errorLine.code) {
      setErrorLine(null);
      return;
    }
    if (viewCode !== errorLine.code) return;
    setErrorLine(null);
    reveal(blockAtLine(view, errorLine.line), errorLine.line);
  }, [errorLine, state.code, view, viewCode, reveal]);

  const onRunEndRef = useRef(onRunEnd);
  onRunEndRef.current = onRunEnd;
  const onProgramRef = useRef(onProgram);
  onProgramRef.current = onProgram;
  useEffect(() => {
    onProgramRef.current?.({ code: state.code, blocksJson: state.blocks });
  }, [state.code, state.blocks]);
  const onCodeInputRef = useRef(onCodeInput);
  onCodeInputRef.current = onCodeInput;
  const onLiveRef = useRef(onLive);
  onLiveRef.current = onLive;
  // 실시간 함께 보기: 반영된 코드 · 모드가 바뀌면(블록 · 바꿔 넣기 · 모드 전환). 코드 칸 입력은 onCodeChange 가 바로 알린다
  useEffect(() => {
    if (pendingCodeRef.current === null) onLiveRef.current?.({ source: state.source, code: state.code });
  }, [state.source, state.code]);
  // 코드 패널 밖에서 바뀐 코드(블록 · 코드 바꿔 넣기)도 알린다. 아직 반영 안 된 입력이 있으면 그쪽이 더 새것
  useEffect(() => {
    if (pendingCodeRef.current === null) onCodeInputRef.current?.(state.code);
  }, [state.code]);
  const onSaveProgramRef = useRef(onSaveProgram);
  onSaveProgramRef.current = onSaveProgram;
  useEffect(() => {
    onSaveProgramRef.current?.(programForSave({ source: state.source, code: state.code, blocks: state.blocks, parseError: state.parseError, unparsed: [], map: null }));
  }, [state.source, state.code, state.blocks, state.parseError]);

  const device = useDevice({
    fake,
    getProgram: () => {
      const current = flushPendingCode();
      // 「코드로 다시 쓰기」 빈칸(____)이 남았으면 보드에 올리지 않는다 (문법 오류보다 먼저 알린다)
      const blanks = current.source === "code" ? blankLines(current.code).length : 0;
      if (blanks) {
        toast.info(`빈칸 ${blanks}개를 모두 채운 뒤에 실행해요`, { id: "blank-device" });
        return null;
      }
      // 코드 모드 문법 오류: 보드도 SyntaxError 만 낼 것이고 검사가 이미 콘솔에 보여 준다
      if (current.source === "code" && current.parseError) {
        toast.error("문법 오류를 고친 뒤에 보드에 올릴 수 있어요", { id: "parse-error-device" });
        return null;
      }
      return { code: current.code, blockTypes: blockTypesIn(current.blocks) };
    },
    onErrorLine: (code, line) => setErrorLine({ code, line }),
    onRunEnd: (result, output, code) => onRunEndRef.current?.(result, output, code),
    showConsole: () => {
      setPanels((p) => (p.bottom ? p : { ...p, bottom: true }));
      setBottomTab("console");
    },
  });
  /** 검사 항목(위) 다음에 보드 행(아래) */
  const consoleEntries = useMemo(() => [...lintState.console, ...device.rows], [lintState.console, device.rows]);

  // 작업판에서 블록을 고르면 (어떤 블록이든) 그 블록이 만든 코드 줄을 강조한다. 같은 블록이면 줄 강조를 지키고, 선택을 풀면 지운다
  const onBlockSelect = useCallback((blockId: string | null) => {
    setTarget((t) => (blockId === null ? null : t?.blockId === blockId ? t : { blockId }));
  }, [setTarget]);
  const onWarningOpen = useCallback((blockId: string) => {
    setTarget((t) => (t?.blockId === blockId ? t : { blockId }));
  }, [setTarget]);

  const onBlocksChange = useCallback((json: WorkspaceJson, code: string, map: LineMap) => {
    dispatch({ type: "blocksChanged", json, code, map });
  }, []);

  const onCodeChange = useCallback((code: string) => {
    window.clearTimeout(debounceRef.current);
    pendingCodeRef.current = code;
    onCodeInputRef.current?.(code);
    onLiveRef.current?.({ source: sourceRef.current, code });
    debounceRef.current = window.setTimeout(() => {
      pendingCodeRef.current = null;
      dispatch({ type: "codeChanged", code });
    }, 300);
  }, []);

  /** debounce 를 기다리는 코드를 바로 반영하고 반영된 state 를 돌려준다 (탭 전환·실행·저장 직전) */
  const flushPendingCode = useCallback((): EditorState => {
    let current = stateRef.current;
    if (pendingCodeRef.current !== null) {
      window.clearTimeout(debounceRef.current);
      const flush = { type: "codeChanged", code: pendingCodeRef.current } as const;
      pendingCodeRef.current = null;
      current = editorReducer(current, flush);
      stateRef.current = current;
      dispatch(flush);
    }
    return current;
  }, []);

  useImperativeHandle(ref, () => ({
    getProgram: () => {
      const current = flushPendingCode();
      return { code: current.code, blocksJson: current.blocks };
    },
    getSaveProgram: () => programForSave(flushPendingCode()),
    openExample: (code: string) => openExampleRef.current(code),
    replaceCode: (code: string) => replaceCodeRef.current(code),

  }), [flushPendingCode]);

  const switchSource = (source: Source) => {
    if (source === sourceRef.current) return;
    if (assemblyMode && source === "code") return;
    if (codeOnly && source === "blocks") return;
    const current = flushPendingCode();
    if (source === "blocks" && current.parseError) {
      // 블록으로 가면 마지막 성공 블록의 코드로 덮인다. 코드 모드에 머물고 오류 줄은 그대로 강조한다.
      // (Radix 가 한 번 누를 때 두 번 부르므로 같은 id 로 토스트를 하나만 띄운다)
      toast.error("문법 오류를 고친 뒤에 블록으로 돌아갈 수 있어요", { id: "parse-error-switch" });
      return;
    }
    sourceRef.current = source;
    if (source === "blocks" && blocklyRef.current && current.blocks) blocklyRef.current.load(current.blocks, { keepScroll: true });
    dispatch({ type: "switchSource", source });
    if (source === "blocks") refreshMap();
  };

  /** 블록 우클릭 → "이 블록 설명 보기" 로 연 블록 (null 이면 팝업 닫힘) */
  const [docRequest, setDocRequest] = useState<BlockDocRequest | null>(null);
  const doc = useMemo(() => (docRequest ? findDoc(docRequest.type) : undefined), [docRequest]);
  /** 예시를 작업판에 싣는 것은 자유 코딩에서만 (트랙 단계·설계 조립은 정해진 작업판이 있다) */
  const canOpenExample = !hideSave && !assemblyMode && !codeOnly;

  /**
   * 예시 프로그램을 작업판에 싣는다: initialCode 처럼 코드 → 블록(loadCode)으로 바꿔 작업판에 올리고,
   * 코드 패널·검사가 작업판과 같은 줄을 보도록 그 작업판이 만드는 코드(import 포함)와 지도로 맞춘다.
   */
  const openExample = useCallback((code: string) => {
    window.clearTimeout(debounceRef.current);
    pendingCodeRef.current = null;
    const next = editorReducer(stateRef.current, { type: "loadCode", code });
    if (next.parseError || !next.blocks) {
      toast.error("예시를 블록으로 바꾸지 못했어요");
      return;
    }
    sourceRef.current = "blocks";
    stateRef.current = next;
    dispatch({ type: "loadCode", code });
    const handle = blocklyRef.current;
    if (handle) {
      handle.load(next.blocks);
      const generated = handle.getCodeWithMap();
      dispatch({ type: "blocksChanged", json: handle.getJson(), code: generated.code, map: generated.map });
    }
    setDocRequest(null);
  }, []);

  openExampleRef.current = openExample;

  /** 핸들의 replaceCode (코치 제안 적용). openExample 과 달리 실패해도 코드 모드로 글을 싣고, 작업판 코드로 덮지 않는다 */
  const replaceCodeRef = useRef<(code: string) => SaveProgram>(() => ({ code: "", blocksJson: null, unconvertible: false }));
  replaceCodeRef.current = (code: string) => {
    window.clearTimeout(debounceRef.current);
    pendingCodeRef.current = null;
    const action = { type: "replaceCode", code } as const;
    const next = editorReducer(stateRef.current, action);
    sourceRef.current = next.source;
    stateRef.current = next;
    dispatch(action);
    // 블록 모드: 작업판에 바로 올린다 (코드 모드는 위 effect 가 state.blocks 를 보고 올린다). load 는 변경 이벤트를 내지 않아
    // 코드 패널은 제안 코드 글 그대로다 (처음 열 때와 같은 규칙)
    if (next.source === "blocks" && next.blocks) {
      blocklyRef.current?.load(next.blocks, { keepScroll: true });
      refreshMap();
    }
    return programForSave(next);
  };

  // 처음 한 번: 블록 사전에서 넘어온 예시 프로그램을 싣는다
  useEffect(() => {
    if (initialExample !== undefined) openExample(initialExample);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const codeMode = state.source === "code";
  // 「코드로 다시 쓰기」 빈칸(____)이 남은 줄: 문법 오류 배지 · 빨간 줄 대신 빈칸 안내
  const blanks = useMemo(() => (codeMode ? blankLines(state.code) : []), [codeMode, state.code]);
  // 블록 모드에서는 지금 작업판에 남은 코드 블록 수 (지난 파싱의 unparsed 는 블록을 지우면 낡는다)
  const unconvertedCount = codeMode ? state.unparsed.length : countCodeBlocks(state.blocks);

  return (
    <div ref={container} className="@container/workbench flex h-full min-w-0 flex-col bg-background text-foreground">
      <div className={cn("flex h-12 shrink-0 items-center overflow-x-auto border-b px-2 whitespace-nowrap", toolbarStart || toolbarEnd ? "gap-2 sm:gap-3" : "gap-3")}>
        {toolbarStart && <div className="flex shrink-0 items-center gap-1" data-slot="blocklab-header-start">{toolbarStart}</div>}
        <Tabs value={state.source} onValueChange={(v) => switchSource(v as Source)}>
          <TabsList>
            {/* 아주 좁은 화면(sm 미만)은 아이콘만 — 머리줄에 보드 단추와 「작품으로 저장」이 다 들어가게. 이름은 화면 읽기 프로그램에 남는다 */}
            <TabsTrigger value="blocks" disabled={codeOnly} title={codeOnly ? "이번에는 블록 없이 코드로만 써요" : undefined}><Blocks className="size-4" /><span className="max-sm:sr-only">블록</span></TabsTrigger>
            <TabsTrigger value="code" disabled={assemblyMode} title={assemblyMode ? "조립은 블록으로만 해요" : undefined}><Code2 className="size-4" /><span className="max-sm:sr-only">코드</span></TabsTrigger>
          </TabsList>
        </Tabs>
        <span className="hidden truncate text-sm text-muted-foreground @[920px]/workbench:inline">
          {assemblyMode ? "블록을 이어 붙이면 코드가 바로 바뀝니다" : codeOnly ? "블록 없이 코드로만 써요" : codeMode ? "코드를 고치면 블록이 따라옵니다" : "블록을 놓으면 코드가 바로 바뀝니다"}
        </span>
        <div className="ml-auto flex items-center gap-2">
          {actions}
          {!readOnly && <DeviceBar
            status={device.status}
            canToggleConnection={device.canToggleConnection}
            canRun={device.canRun}
            canSave={device.canSave}
            hideSave={hideSave}
            canStop={device.canStop}
            onConnect={device.connect}
            onDisconnect={device.disconnect}
            onRun={device.run}
            onSave={device.save}
            onStop={device.stop}
          />}
          {toolbarEnd && <div className="flex shrink-0 items-center gap-2" data-slot="blocklab-header-end">{toolbarEnd}</div>}
        </div>
      </div>
      {/* 보드 연결이 "대답하지 않아요"(MicroPython 없음)로 실패하면 알림의 「펌웨어 설치」 단추가 이 창을 연다 */}
      {!readOnly && <FirmwareDialogHost fake={fake} />}
      {banner}

      <ResizablePanelGroup orientation="horizontal" className="min-h-0 flex-1">
        <ResizablePanel
          panelRef={blocksPanelRef}
          defaultSize={codeOnly ? "0" : "62"}
          minSize="35"
          collapsible
          collapsedSize="0"
          onResize={onBlocksResize}
          className="flex flex-col"
        >
          {/* 접혀도 작업판은 언마운트하지 않고 display:none 으로 숨긴다 */}
          <div className={cn("flex h-full min-h-0 flex-col", !showBlocks && "hidden")}>
            {!narrow && (
              <div className="flex h-9 shrink-0 items-center gap-2 border-b px-3 text-sm">
                <span className="font-medium">작업판</span>
                <div className="ml-auto flex items-center">
                  {!panels.code && <PanelToggle label="코드 패널 펼치기" icon={PanelRightOpen} text="코드" onClick={() => setSidePanel("code", true)} />}
                  <PanelToggle label="블록 패널 접기" icon={PanelLeftClose} onClick={() => setSidePanel("blocks", false)} />
                </div>
              </div>
            )}
            <div className="relative min-h-0 flex-1">
              <BlocklyWorkspace ref={blocklyRef} variant={variant} onChange={onBlocksChange} onSelect={onBlockSelect} onWarningOpen={onWarningOpen} onDocRequest={setDocRequest} />
              {readOnly ? (
                <div className="pointer-events-auto absolute inset-0 flex items-start justify-center bg-background/20 pt-6" data-testid="blocks-readonly">
                  <Badge variant="secondary">{readOnlyLabel ?? "보기만 할 수 있어요"}</Badge>
                </div>
              ) : codeMode && (
                <div className="pointer-events-auto absolute inset-0 flex items-start justify-end bg-background/40 px-3 pt-3" data-testid="blocks-overlay">
                  <Badge variant="secondary" className="h-auto max-w-[70%] py-1 text-center leading-snug whitespace-normal">코드를 고치는 중이에요. 블록은 코드를 따라 바뀌어요</Badge>
                </div>
              )}
            </div>
          </div>
        </ResizablePanel>
        <ResizableHandle withHandle className={cn((narrow || codeOnly) && "hidden")} disabled={narrow || codeOnly} />
        <ResizablePanel
          panelRef={codePanelRef}
          defaultSize={codeOnly ? "100" : "38"}
          minSize="25"
          collapsible
          collapsedSize="0"
          onResize={onCodeResize}
          className="flex flex-col"
        >
          <div className={cn("@container/code flex h-full min-h-0 flex-col", !showCode && "hidden")}>
            <div className="flex h-9 shrink-0 items-center gap-2 overflow-hidden border-b px-3 text-sm whitespace-nowrap">
              {!narrow && !codeOnly && !panels.blocks && <PanelToggle label="블록 패널 펼치기" icon={PanelLeftOpen} text="블록" onClick={() => setSidePanel("blocks", true)} />}
              <span className="font-medium">main.py</span>
              {unconvertedCount > 0 && !codeOnly && (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Badge variant="outline" className="shrink-0 gap-1 whitespace-nowrap" data-testid="unconverted-badge" aria-label={`블록으로 바꾸지 못한 줄 ${unconvertedCount}개`}>
                      <AlertTriangle className="size-3 shrink-0" />
                      {/* 좁은 코드 칸에서는 끝(개수)이 잘리지 않게 짧은 말로 */}
                      <span className="hidden @md/code:inline">블록으로 바꾸지 못한 줄 {unconvertedCount}개</span>
                      <span className="hidden @xs/code:inline @md/code:hidden">블록 안 된 줄 {unconvertedCount}개</span>
                      <span className="@xs/code:hidden">{unconvertedCount}줄</span>
                    </Badge>
                  </TooltipTrigger>
                  <TooltipContent className="whitespace-pre-line">
                    {codeMode ? state.unparsed.map((u) => `${u.line}줄: ${u.text}`).join("\n") : "작업판에 코드 블록으로 남아 있어요"}
                  </TooltipContent>
                </Tooltip>
              )}
              {blanks.length > 0 ? (
                <Badge variant="secondary" className="gap-1" data-testid="blank-left">
                  <PencilLine className="size-3" />빈칸 {blanks.length}개 남았어요
                </Badge>
              ) : state.parseError && (
                <Badge variant="destructive" className="gap-1" data-testid="parse-error">
                  <AlertTriangle className="size-3" />{state.parseError.line}줄 {state.parseError.message}
                </Badge>
              )}
              <div className="ml-auto flex shrink-0 items-center gap-1">
                <CodeFontSizeButton />
                {!narrow && !codeOnly && <PanelToggle label="코드 패널 접기" icon={PanelRightClose} onClick={() => setSidePanel("code", false)} />}
              </div>
            </div>
            <div className="min-h-0 flex-1">
              <CodePanel
                value={state.code}
                readOnly={!codeMode || readOnly === true}
                onChange={onCodeChange}
                errorLine={blanks.length ? null : state.parseError?.line ?? null}
                blockTransfer={blockTransfer}
                blankStart={blankStart}
                highlightLines={highlightLines}
                onLineClick={onLineClick}
                onReadOnlyEdit={!codeMode && !readOnly ? () => toast.info("코드를 고치려면 위의 「코드」를 먼저 눌러요", { id: "code-readonly" }) : undefined}
              />
            </div>
          </div>
        </ResizablePanel>
      </ResizablePanelGroup>

      <BottomPanel
        open={panels.bottom}
        onToggle={() => setPanels((p) => ({ ...p, bottom: !p.bottom }))}
        counts={{ problems: issues.length, console: consoleEntries.length }}
        tab={bottomTab}
        onTabChange={setBottomTab}
      >
        <TabsContent value="problems"><ProblemsPanel issues={issues} onSelect={onProblemSelect} /></TabsContent>
        <TabsContent value="console"><ConsolePanel entries={consoleEntries} onSelect={onConsoleSelect} onClear={device.clear} /></TabsContent>
      </BottomPanel>

      <BlockDocDialog
        request={docRequest}
        doc={doc}
        onClose={() => setDocRequest(null)}
        onOpenExample={canOpenExample ? openExample : undefined}
      />
    </div>
  );
}
