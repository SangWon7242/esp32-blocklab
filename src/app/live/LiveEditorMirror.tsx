import { useCallback, useEffect, useRef } from "react";
import type { LiveSource } from "@/host/live";
import { EditorWorkbench, type EditorWorkbenchHandle } from "../lab/EditorWorkbench";

export type LiveEditorMirrorProps = {
  /** 학생이 보낸 지금 모습. null 이면 아직 받지 못했다 */
  state: { source: LiveSource; code: string } | null;
  /** 함께 고치기 중: 선생님이 고칠 수 있다(학생이 보낸 코드로 덮지 않는다) */
  editable: boolean;
  /** 함께 고치기 중 선생님이 바꾼 코드 (칠 때마다 · 블록을 옮길 때마다). 호스트가 솎아 학생에게 보낸다 */
  onEdit?(code: string): void;
  /** 짚어 준 줄 (코드 칸 배경) */
  mark?: { start: number; end: number } | null;
  /** 학생 편집기가 코드만 쓰는 단계(코드로 다시 쓰기 · 고장 찾기) */
  codeOnly?: boolean;
};

/**
 * 선생님 화면 — 학생 편집기 비추기 (lib-v1.38.0, 실시간 함께 보기). 학생과 같은 편집기(EditorWorkbench)를 가짜 보드로 연다.
 * 학생이 블록 모드면 블록으로, 코드 모드면 코드로 보인다(모드가 바뀌면 새로 연다). 블록 배치는 코드에서 다시 지어서
 * 학생 작업판과 자리가 다를 수 있지만 내용은 같다.
 */
export function LiveEditorMirror({ state, editable, onEdit, mark, codeOnly }: LiveEditorMirrorProps) {
  const editor = useRef<EditorWorkbenchHandle>(null);
  /** 편집기에 실린 코드 (받은 것 · 선생님이 친 것) */
  const shown = useRef(state?.code ?? "");
  const code = state?.code;

  useEffect(() => {
    if (code === undefined || editable || code === shown.current) return;
    shown.current = code;
    editor.current?.replaceCode(code);
  }, [code, editable]);

  const onEditRef = useRef(onEdit);
  onEditRef.current = onEdit;
  const onLive = useCallback((next: { code: string }) => {
    if (next.code === shown.current) return;
    shown.current = next.code;
    onEditRef.current?.(next.code);
  }, []);

  if (!state) {
    return <div className="flex h-full items-center justify-center text-sm text-muted-foreground" data-testid="live-mirror-waiting">학생 편집기를 기다리는 중이에요</div>;
  }
  return (
    <div className="h-full" data-testid="live-mirror">
      <EditorWorkbench
        key={state.source}
        ref={editor}
        initialCode={state.code}
        initialSource={state.source}
        codeOnly={codeOnly}
        fake
        hideSave
        readOnly={!editable}
        readOnlyLabel="학생 화면이에요. 함께 고치기를 켜면 고칠 수 있어요"
        markLines={mark ?? null}
        onLive={editable ? onLive : undefined}
      />
    </div>
  );
}
