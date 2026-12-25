import { useState } from "react";
import { ChevronDown, Maximize2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { cn } from "@/lib/utils";
import { getChapter } from "@/track/content";
import type { ProjectModule } from "@/track/projects/modules";
import { movedPins } from "@/track/projects/pins";
import { parseProjectId, recipeModules, type Recipe } from "@/track/projects/recipe";
import { SafetyNotice } from "../SafetyNotice";
import { WiringFigure } from "../WiringFigure";
import { ProjectSim } from "./ProjectSim";

/*
 * 자율 프로젝트의 배선 안내.
 *   ① 3D 모형 (ProjectWiringSim — 단계 화면): 고른 부품이 보드에 이어진 모습. 보드에서 코드를 실행하면 실물을 따라 움직인다
 *   ② 핀 연결표: 부품의 어느 핀을 보드의 몇 번에 꽂는지
 *   ③ 부품마다 그 부품을 배운 수업의 배선 그림 (꽂는 법은 같고 번호만 연결표를 따른다)
 * 수업 때와 번호가 달라진 핀은 표에서 따로 알린다.
 */

type Row = { part: string; to: string; moved?: number };

function rowsOf(m: ProjectModule, r: Recipe): Row[] {
  const pins = r.pins.get(m.id) ?? {};
  const moved = new Map(movedPins(m, pins).map((x) => [x.role, x.from]));
  const signal: Row[] = m.needs.length
    ? m.needs.map((n) => ({ part: n.part, to: `${pins[n.role]}번`, moved: moved.get(n.part) }))
    : m.id === "boardled" ? [] : [{ part: "SCL", to: `${pins.scl}번`, moved: moved.get("SCL") }, { part: "SDA", to: `${pins.sda}번`, moved: moved.get("SDA") }];
  const power: Row[] = m.power ? [{ part: m.id === "servo" ? "빨강(전원)" : "VCC(+)", to: m.power }, { part: m.id === "servo" ? "갈색(GND)" : "GND(−)", to: "GND" }] : [];
  return [...signal, ...power, ...(m.also ?? []).map(([part, to]) => ({ part, to }))];
}

export function ProjectPinTable({ chapterId, className }: { chapterId: string; className?: string }) {
  const recipe = parseProjectId(chapterId);
  if (!recipe) return null;
  const modules = recipeModules(recipe);
  return (
    <table className={cn("w-full border-collapse text-base", className)} data-testid="project-pin-table">
      <caption className="sr-only">핀 연결표</caption>
      <thead>
        <tr className="border-b text-left text-sm text-muted-foreground">
          <th scope="col" className="py-1.5 pr-3 font-medium">부품</th>
          <th scope="col" className="py-1.5 pr-3 font-medium">부품의 핀</th>
          <th scope="col" className="py-1.5 font-medium">보드</th>
        </tr>
      </thead>
      <tbody>
        {modules.flatMap((m) => {
          const rows = rowsOf(m, recipe);
          if (!rows.length) {
            return [(
              <tr key={m.id} className="border-b">
                <th scope="row" className="py-1.5 pr-3 text-left align-top font-semibold">{m.name}</th>
                <td colSpan={2} className="py-1.5 text-muted-foreground">보드에 달려 있어요 (선이 필요 없어요)</td>
              </tr>
            )];
          }
          return rows.map((row, i) => (
            <tr key={`${m.id}-${row.part}`} className={cn(i === rows.length - 1 && "border-b")}>
              {i === 0 && <th scope="row" rowSpan={rows.length} className="py-1.5 pr-3 text-left align-top font-semibold">{m.name}</th>}
              <td className="py-1.5 pr-3">{row.part}</td>
              <td className="py-1.5 font-mono tabular-nums">
                {row.to}
                {row.moved !== undefined && <span className="ms-2 font-sans text-sm text-amber-700 dark:text-amber-400">수업 그림은 {row.moved}번</span>}
              </td>
            </tr>
          ));
        })}
      </tbody>
    </table>
  );
}

/**
 * 단계 화면(편집기 옆)의 3D 모형: 고른 부품이 보드에 이어진 모습. 보드에서 코드를 실행하면 실물을 따라 움직인다.
 * code(편집기에 지금 있는 코드)를 주면 모형의 실행 단추가 완성 예시 대신 그 코드를 돌린다.
 * 3D 를 그리지 못하는 기기에서는 아무것도 그리지 않는다 (아래 핀 연결표가 있다).
 */
export function ProjectWiringSim({ chapterId, code }: { chapterId: string; code?: string }) {
  const [supported, setSupported] = useState(true);
  if (!supported) return null;
  return (
    <div data-testid="project-wiring-sim">
      <ProjectSim
        chapterId={chapterId}
        follow
        compact
        code={code}
        onUnsupported={() => setSupported(false)}
        toolbar={
          <Dialog>
            <DialogTrigger asChild>
              <Button type="button" size="sm" variant="outline" className="h-8 bg-background/90" data-testid="project-sim-zoom">
                <Maximize2 className="size-3.5" />크게 보기
              </Button>
            </DialogTrigger>
            <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-[min(80rem,calc(100vw-4rem))]" data-testid="project-sim-dialog">
              <DialogTitle>3D 모형 크게 보기</DialogTitle>
              <DialogDescription className="sr-only">고른 부품이 보드에 이어진 모습을 크게 보여 줍니다. 보드에서 코드를 실행하는 동안에는 실물을 따라 움직여요. Esc 를 누르면 닫혀요.</DialogDescription>
              <ProjectSim chapterId={chapterId} follow code={code} />
            </DialogContent>
          </Dialog>
        }
      />
    </div>
  );
}

/** 핀 연결표 + 조립 안전 + 부품별 수업 배선 그림 */
export function ProjectWiring({ chapterId }: { chapterId: string }) {
  const recipe = parseProjectId(chapterId);
  if (!recipe) return null;
  const modules = recipeModules(recipe).filter((m) => m.id !== "boardled");
  const extras = [...new Set(modules.flatMap((m) => m.extras ?? []))];
  return (
    <div className="space-y-4" data-testid="project-wiring">
      <SafetyNotice chapterId={chapterId} />
      <ProjectPinTable chapterId={chapterId} />
      <ul className="list-disc space-y-1 pl-5 text-base leading-relaxed break-keep text-muted-foreground">
        <li>USB 를 뺀 채로 꽂고, GND 선을 가장 먼저 꽂아요.</li>
        <li>꽂는 법은 부품을 배운 수업과 같아요. <b className="text-foreground">핀 번호만 이 표를 따라요.</b></li>
        {extras.map((e) => <li key={e}>함께 준비: {e}</li>)}
      </ul>
      <div className="space-y-2">
        {modules.map((m) => {
          const lesson = getChapter(m.lesson);
          if (!lesson?.wiring) return null;
          return (
            <Collapsible key={m.id} className="rounded-lg border" data-testid={`project-lesson-${m.id}`}>
              <CollapsibleTrigger className="group flex min-h-11 w-full items-center gap-2 rounded-lg px-3 text-left text-base outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50">
                <span className="min-w-0 flex-1 break-keep">{m.name} 꽂는 법 <span className="text-sm text-muted-foreground">— {lesson.label} {lesson.title}</span></span>
                <ChevronDown className="size-4 shrink-0 transition-transform group-data-[state=open]:rotate-180" />
              </CollapsibleTrigger>
              <CollapsibleContent className="px-3 pb-3">
                <WiringFigure chapterId={lesson.id} image={lesson.wiring.image} className="rounded-md bg-muted/30 p-2" />
              </CollapsibleContent>
            </Collapsible>
          );
        })}
      </div>
    </div>
  );
}
