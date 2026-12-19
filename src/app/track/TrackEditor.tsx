import { toolboxForTrack } from "@/blocks";
import { useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState, type Ref } from "react";
import { useHost, useReadOnly } from "@/host/HostContext";
import { sameTarget, tailOutput, useLiveStep, type LiveEditorState, type LiveMark, type LiveSource } from "@/host/live";
import { cn } from "@/lib/utils";
import { EditorWorkbench, type EditorProgram, type EditorWorkbenchHandle } from "../lab/EditorWorkbench";
import type { RunEndResult } from "../lab/useDevice";
import { useSettings } from "../settings/settings";
import { ReadOnlyCode } from "./steps/ReadOnlyCode";
import { TrackSaveButton } from "./TrackSaveButton";

export type { EditorProgram };
export type TrackEditorHandle = EditorWorkbenchHandle;

/** 단계 기록에 프로그램을 저장하는 간격 (마지막 변경 뒤) */
export const PROGRAM_SAVE_DELAY_MS = 1000;

type Props = {
  /** 처음 실을 코드 (저장한 프로그램이 있으면 그것) */
  initialCode: string;
  /** 코드 대신 처음 실을 블록 JSON (설계 조립: 떼어 흩어 둔 블록, 저장한 작업판) */
  initialBlocks?: EditorProgram["blocksJson"];
  /** 코드·블록이 바뀌면 1초 뒤(마지막 변경 기준) 한 번. 화면을 떠날 때 기다리던 것도 저장한다 */
  onProgram(code: string, blocksJson: unknown): void;
  /** 실행 결과(오류·멈춤까지)와 그 실행의 보드 출력 */
  onRunEnd?(result: RunEndResult, output: string): void;
  /** 설계 조립: 블록 모드 고정, 떨어진 블록 경고 없음 */
  assemblyMode?: boolean;
  /** 코드로 다시 쓰기: 코드만 (블록 패널 · 탭 막음) */
  codeOnly?: boolean;
  /** 직접 쓰기 단계에서 붙여넣기와 끌어 놓기를 막는다. */
  blockTransfer?: boolean;
  /** 「코드로 다시 쓰기」 빈칸 단계의 시작 코드 (____ 를 점선 빈칸으로) */
  blankStart?: string;
  /** 지금 코드를 기다리지 않고 바로 (EditorWorkbench onCodeInput) */
  onCodeInput?(code: string): void;
  /** 높이를 줄인다 */
  compact?: boolean;
  /** 넓은 화면(lg)에서 남은 높이를 채운다 (부모가 flex 열이어야 한다). 좁은 화면은 정해진 높이 */
  fill?: boolean;
  /** 챕터의 트랙 (피지컬 AI 면 툴박스에 「AI 눈」 카테고리) */
  track?: string;
  /** 실시간 함께 보기 (lib-v1.38.0): 한 단계에 편집기가 여럿이면 그 번호 (디버깅 증상 · 고장 찾기 문제). 기본 0 */
  liveSlot?: number;
  ref?: Ref<TrackEditorHandle>;
};

/**
 * 트랙 편집기 단계(실행·미션·디버깅)의 편집기. 자유 코딩 화면과 같은 편집기(EditorWorkbench)에
 * "보드에 저장"만 숨기고, 가짜 보드(호스트 설정 fakeBoard; 체험판은 ?device=fake 도 여기에 섞는다)를 따른다.
 * 열람 모드면 편집기 대신 저장한 코드를 읽기 전용으로 보여 준다.
 */
export function TrackEditor({ initialCode, initialBlocks, assemblyMode, codeOnly, blockTransfer, blankStart, onCodeInput, onProgram, onRunEnd, compact, fill, track, liveSlot = 0, ref }: Props) {
  const { fakeBoard: fake } = useSettings();
  const readOnly = useReadOnly();
  const inner = useRef<EditorWorkbenchHandle>(null);
  useImperativeHandle(ref, () => ({
    getProgram: () => inner.current!.getProgram(),
    getSaveProgram: () => inner.current!.getSaveProgram(),
    openExample: (code: string) => inner.current?.openExample(code),
    replaceCode: (code: string) => inner.current!.replaceCode(code),
  }), []);

  const onProgramRef = useRef(onProgram);
  onProgramRef.current = onProgram;
  const timer = useRef<number | undefined>(undefined);
  const pending = useRef<EditorProgram | null>(null);
  /** 처음 실린 프로그램은 저장하지 않는다 (열어 보기만 해도 기록이 생기지 않게) */
  const first = useRef(true);

  const flush = useCallback(() => {
    window.clearTimeout(timer.current);
    const p = pending.current;
    pending.current = null;
    if (p) onProgramRef.current(p.code, p.blocksJson);
  }, []);

  const onChange = useCallback((p: EditorProgram) => {
    if (first.current) {
      first.current = false;
      return;
    }
    pending.current = p;
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(flush, PROGRAM_SAVE_DELAY_MS);
  }, [flush]);

  // 화면을 떠날 때 기다리던 저장을 마친다
  useEffect(() => flush, [flush]);

  const live = useLiveEditor(liveSlot, readOnly, initialCode, (code) => inner.current?.replaceCode(code));
  const runEnd = useCallback<NonNullable<Props["onRunEnd"]>>((result, output) => {
    live.onRunEnd(result, output);
    onRunEnd?.(result, output);
  }, [live, onRunEnd]);

  // 「작품으로 저장」 (lib-v1.0.3): 단계 화면 안 + 호스트 onSaveProject 가 있을 때만 그려진다
  const getProgram = useCallback(() => inner.current?.getSaveProgram() ?? { code: initialCode, blocksJson: null }, [initialCode]);
  const actions = useMemo(() => <TrackSaveButton getProgram={getProgram} />, [getProgram]);

  if (readOnly) {
    return <ReadOnlyCode code={initialCode} name="저장한 프로그램" panelClassName={compact ? "h-56" : "h-72"} className="min-w-0" />;
  }

  return (
    <div
      className={cn(
        "overflow-hidden rounded-lg border",
        // 쌓인 배치(태블릿 세로 md)는 터치로 블록을 끌 자리가 넉넉하게 화면 높이의 72%까지 (lib-v1.0.6)
        compact ? "h-[420px]" : "h-[min(640px,70vh)] min-h-[440px] md:h-[min(800px,72vh)]",
        // 남은 높이를 채운다(최소 440px). contain:size — 편집기 속 내용 크기가 활동 칸 높이를 밀어 올리지 않게
        fill && "lg:h-0 lg:min-h-[440px] lg:flex-1 lg:[contain:size]",
      )}
      data-testid="track-editor"
    >
      <EditorWorkbench ref={inner} initialCode={initialCode} initialBlocks={initialBlocks} assemblyMode={assemblyMode} codeOnly={codeOnly} blockTransfer={blockTransfer} blankStart={blankStart} onCodeInput={onCodeInput} fake={fake} hideSave onProgram={onChange} onLive={live.enabled ? live.onLive : undefined} onRunEnd={live.enabled || onRunEnd ? runEnd : undefined} actions={actions} toolbox={toolboxForTrack(track)} readOnly={live.driving || undefined} readOnlyLabel={live.driving ? "선생님이 고치는 중이에요" : undefined} markLines={live.mark} banner={live.banner} />
    </div>
  );
}

/**
 * 실시간 함께 보기 · 고치기 (lib-v1.38.0). 호스트 live 가 있고 단계 화면 안일 때만 켜진다.
 *   - 편집기 모습(모드 · 코드 · 마지막 실행 출력)을 publish 한다(호스트가 솎는다).
 *   - 선생님 명령: sync(지금 모습 다시) · mark(줄 강조 + 메모) · drive(편집기 잠금) · replace(코드 바꿔 넣기).
 */
function useLiveEditor(slot: number, readOnly: boolean, initialCode: string, replace: (code: string) => void) {
  const { live } = useHost();
  const step = useLiveStep();
  const enabled = Boolean(live && step && !readOnly);
  const [mark, setMark] = useState<LiveMark | null>(null);
  const [driving, setDriving] = useState(false);
  const last = useRef<LiveEditorState | null>(null);
  const replaceRef = useRef(replace);
  replaceRef.current = replace;

  const publish = useCallback((patch: Partial<Pick<LiveEditorState, "source" | "code" | "output" | "error">>) => {
    if (!live || !step) return;
    const base: LiveEditorState = last.current ?? { chapterId: step.chapterId, stepId: step.stepId, slot, source: "blocks", code: initialCode, output: "", error: null };
    const next = { ...base, ...patch, chapterId: step.chapterId, stepId: step.stepId, slot };
    last.current = next;
    live.publish(next);
  }, [live, step, slot, initialCode]);

  const onLive = useCallback((state: { source: LiveSource; code: string }) => publish(state), [publish]);
  const onRunEnd = useCallback((result: RunEndResult, output: string) => {
    publish({ output: tailOutput(output), error: result.ok ? null : result.error?.traceback || result.error?.message || null });
  }, [publish]);

  useEffect(() => {
    if (!enabled || !live || !step) return;
    const target = { chapterId: step.chapterId, stepId: step.stepId, slot };
    const off = live.subscribe((command) => {
      if (command.type === "sync") {
        if (last.current) live.publish(last.current);
        return;
      }
      if (command.type === "drive") {
        setDriving(command.on);
        return;
      }
      if (!sameTarget(command, target)) return;
      if (command.type === "mark") setMark(command.mark);
      else if (command.type === "replace") replaceRef.current(command.code);
    });
    return () => {
      off();
      setDriving(false);
      live.leave?.(target);
    };
  }, [enabled, live, step, slot]);

  const banner = enabled && (driving || mark) ? (
    <div className="space-y-1 border-b bg-muted/40 px-3 py-2 text-sm" data-testid="live-banner">
      {driving && <p className="font-medium">선생님이 함께 고치는 중이에요. 바뀌는 코드를 지켜봐 주세요.</p>}
      {mark && (
        <p className="border-l-2 border-foreground pl-2" data-testid="live-mark-note">
          <span className="mr-2 text-muted-foreground">선생님 메모 · {mark.start === mark.end ? `${mark.start}줄` : `${mark.start}–${mark.end}줄`}</span>
          {mark.note}
        </p>
      )}
    </div>
  ) : null;

  return { enabled, onLive, onRunEnd, driving: enabled && driving, mark: enabled && mark ? { start: mark.start, end: mark.end } : null, banner };
}
