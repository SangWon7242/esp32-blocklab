import { lazy, Suspense, useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Armchair, Gamepad2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { usePortalContainer } from "@/host/chrome";
import { canShow3D } from "@/track/wiring3d";
import { worldKind } from "@/track/world/registry";

/*
 * 「체험 월드」 단추: 누르면 지금 화면 위에 월드를 전체 화면으로 덮는다.
 * 단추의 이름은 열리는 것과 같아야 한다:
 *   전용 월드가 있는 수업 → 「체험 월드」
 *   전용 월드는 없고 현장 모형이 있는 수업 → 「현장 모형」 (같은 전체 화면 틀에서 현장부터 연다)
 *   회로뿐인 수업 → 단추를 내지 않는다 (열어도 브레드보드만 보이기 때문 — 회로 3D 는 배선 그림의 「크게 보기」 에 있다)
 * 길을 바꾸지 않는다 — 밑의 수업 화면(편집기 · 보드 연결 · 실행)이 그대로 살아 있어, 나오면 하던 자리로 돌아온다.
 * 월드 코드(three.js 장면)는 누를 때 받는다.
 */

const WorldShell = lazy(() => import("./WorldShell").then((m) => ({ default: m.WorldShell })));

type Props = { chapterId: string; className?: string; /** 좁은 자리: 작은 화면에서는 아이콘만 */ compact?: boolean };

export function WorldLauncher({ chapterId, className, compact = false }: Props) {
  const [open, setOpen] = useState(false);
  // 이 기기에서 3D 를 보여 줄 수 있는지는 화면이 뜬 뒤에 정한다
  const [can, setCan] = useState(false);
  useEffect(() => { setCan(canShow3D()); }, []);
  const container = usePortalContainer();
  const close = useCallback(() => setOpen(false), []);
  const kind = worldKind(chapterId);
  if (!can || !kind) return null;
  const name = kind === "world" ? "체험 월드" : "현장 모형";
  const Icon = kind === "world" ? Gamepad2 : Armchair;
  return (
    <>
      <Button type="button" variant="outline" className={cn(compact ? "h-11 shrink-0 px-3 text-sm" : "h-11 px-4 text-base", className)} onClick={() => setOpen(true)} data-testid="world-start" data-kind={kind} title={kind === "world" ? "체험 월드 시작" : "현장 모형을 전체 화면으로 열기"} aria-label={kind === "world" ? "체험 월드 시작" : "현장 모형 크게 열기"}>
        <Icon className="size-4" /><span className={cn(compact && "hidden xl:inline")}>{name}</span>
      </Button>
      {open && createPortal(
        <Suspense fallback={<div className="fixed inset-0 z-50 flex items-center justify-center bg-background text-sm text-muted-foreground">{kind === "world" ? "월드를 준비하고 있어요" : "현장 모형을 준비하고 있어요"}</div>}>
          <WorldShell chapterId={chapterId} onExit={close} />
        </Suspense>,
        container ?? document.body,
      )}
    </>
  );
}
