import { lazy, Suspense, useMemo, useState } from "react";
import { OctagonX, Square, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getChapter } from "@/track/content";
import { isProjectId, parseProjectId } from "@/track/projects/recipe";
import { hasScene3D } from "@/track/wiring3d";
import { worldKind } from "@/track/world/registry";
import { useBoardChoice } from "../board/boardChoice";
import { useRunner } from "../lab/runner";
import { resolveBoardImage } from "../track/Illustration";
import { useScene3D } from "../track/useScene3D";
import { boardLine } from "./boardLine";
import { useBoardStop } from "./boardStop";
import { useWorldScreen } from "./screen";

/*
 * 관련 있는 전용 월드가 없는 수업: 억지로 다른 장면을 붙이지 않고, 그 수업의 3D(현장 모형이 있으면 현장부터, 없으면 회로)를
 * 같은 전체 화면 틀에서 크게 연다. 열자마자 완성 예시가 돈다 (전용 월드처럼 — 실행을 누르기 전에도 현장이 살아 있게).
 * 이름은 열리는 것을 그대로 적는다: 현장 모형이 있으면 「현장 모형」, 회로뿐이면 「3D 회로」
 * (회로뿐인 수업은 단추가 없어 여기로 오지 않는다 — 주소로 바로 열었을 때만).
 * 실행 · 조작 · 카메라는 기존 3D 보기의 것을 그대로 쓴다 (미션 · 디버깅 패널은 전용 월드에만 있다).
 * 보드에서 코드가 돌고 있으면 여기서도 멈출 수 있다 — 이 화면이 편집기의 멈춤 단추를 가리기 때문이다.
 */

const IDLE = { state: "idle" } as const;

const Wiring3DView = lazy(() => import("../track/wiring3d/Wiring3DView").then((m) => ({ default: m.Wiring3DView })));
const ProjectSim = lazy(() => import("../track/projects/ProjectSim").then((m) => ({ default: m.ProjectSim })));

export function LegacyStage({ chapterId, onExit }: { chapterId: string; onExit(): void }) {
  useWorldScreen(onExit);
  const project = isProjectId(chapterId);
  const chapter = useMemo(() => (project ? undefined : getChapter(chapterId)), [chapterId, project]);
  const board = useBoardChoice();
  const shown = chapter?.wiring ? resolveBoardImage(chapterId, chapter.wiring.image, board) : undefined;
  const has3d = !project && hasScene3D(chapterId, shown);
  const { scene, pending } = useScene3D(chapterId, shown, { enabled: has3d });
  const runner = useRunner();
  const { stop, boardRunning, stopBoard } = useBoardStop(runner);
  const status = boardLine(IDLE, stop, boardRunning, false, { lost: runner?.lost, linked: runner?.linked, safe: runner?.safe, legacy: true });
  // 자율 프로젝트: 편집기가 떠 있으면 그 코드로 움직인다 (열 때의 코드)
  const [code] = useState(() => runner?.getCode());
  const [failed, setFailed] = useState(false);
  const title = parseProjectId(chapterId)?.title ?? chapter?.title ?? "";
  const name = worldKind(chapterId) === "site" ? "현장 모형" : "3D 회로";
  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-background text-foreground" data-testid="world" data-world="legacy" role="dialog" aria-label={name}>
      <header className="flex h-12 shrink-0 items-center justify-between gap-3 border-b px-3">
        <p className="min-w-0 truncate text-sm"><span className="text-muted-foreground">{name} · </span><span className="font-medium" data-testid="world-title">{title}</span></p>
        <div className="flex shrink-0 items-center gap-1.5">
          {/* 보드가 돌고 있으면 여기서도 멈출 수 있어야 한다 */}
          {runner && boardRunning && (
            <>
              <span className="flex items-center gap-2 text-sm max-sm:hidden" data-testid="world-board" data-status={runner.status}>
                <span className="size-2 rounded-full bg-[#e8590c]" aria-hidden />{runner.starting ? "보드에서 실행을 준비하는 중" : runner.cleaning ? "보드의 실행을 정리하는 중" : "보드에서 실행 중"}{runner.fake ? " (가짜 보드)" : ""}
              </span>
              <Button size="sm" variant="outline" className="h-9 border-[#e8590c] bg-[#e8590c] text-white hover:bg-[#d9480f] hover:text-white" onClick={() => stopBoard("stop")} data-testid="world-board-stop">
                <Square className="size-3.5 fill-current" />보드 멈춤
              </Button>
              <Button size="sm" className="h-9 bg-[#c92a2a] text-white hover:bg-[#a51111]" onClick={() => stopBoard("safe")} data-testid="world-estop" data-observed={runner.linked ? "true" : "false"}
                title={runner.linked ? "보드를 멈춘 뒤 서보 · 모터 · 부저 · 릴레이로 가는 신호를 끕니다" : "이 실행은 월드와 이어지지 않아 멈춤 신호만 보냅니다"}>
                <OctagonX className="size-4" />비상 정지
              </Button>
            </>
          )}
          <Button size="icon" variant="ghost" className="size-9" onClick={onExit} aria-label="나가기 (ESC)" title="나가기 (ESC)" data-testid="world-exit"><X className="size-4" /></Button>
        </div>
      </header>
      {status && <p className="shrink-0 border-b bg-[#fff4e6] px-3 py-1.5 text-center text-sm break-keep text-[#7a3b00]" data-testid="world-hint" role="status">{status.text}</p>}
      <div className="relative min-h-0 flex-1">
        <Suspense fallback={<p className="absolute inset-0 flex items-center justify-center text-sm text-muted-foreground">3D 를 준비하고 있어요</p>}>
          {failed ? (
            <p className="absolute inset-0 flex items-center justify-center px-6 text-center text-sm break-keep text-muted-foreground">이 기기에서는 3D 를 보여 줄 수 없어요.</p>
          ) : project ? (
            <ProjectSim chapterId={chapterId} stage follow code={code} start="site" autoRun onUnsupported={() => setFailed(true)} />
          ) : scene ? (
            <Wiring3DView scene={scene} pending={pending} chapterId={chapterId} stage autoRun onUnsupported={() => setFailed(true)} />
          ) : (
            <p className="absolute inset-0 flex items-center justify-center px-6 text-center text-sm break-keep text-muted-foreground">{has3d ? "3D 를 준비하고 있어요" : "이 수업은 아직 3D 장면이 없어요."}</p>
          )}
        </Suspense>
      </div>
    </div>
  );
}
