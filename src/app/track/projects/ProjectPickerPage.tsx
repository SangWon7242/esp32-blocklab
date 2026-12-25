import { useEffect, useMemo, useState, type ReactNode } from "react";
import { ArrowLeft, ArrowRight, Check, Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { HostLink, useHost, useHostSlots } from "@/host/HostContext";
import { cn } from "@/lib/utils";
import { bugHuntLevelFor, withBugHunt } from "@/track/bugHunt";
import { allSteps } from "@/track/gating";
import { partArt } from "@/track/projects/art";
import { getProjectChapter, projectBlurb } from "@/track/projects/chapter";
import { INPUTS, OUTPUTS, moduleById, type ProjectModule } from "@/track/projects/modules";
import { isProjectId, parseProjectId, type Recipe } from "@/track/projects/recipe";
import { projectTabs, type TabSize } from "@/track/projects/tabs";
import { WISHLIST } from "@/track/projects/wishlist";
import { rewriteLevelFor, withRewrite } from "@/track/rewrite";
import { useSettings } from "../../settings/settings";
import { PAGE_GUTTER } from "../layout";
import { useProgress } from "../progressState";

/** 마지막으로 고른 부품 (이 브라우저에만) */
export const PROJECT_PARTS_KEY = "esp32-blocklab:project-parts";
const MAX_PARTS = 3;
const KNOWN = new Set([...INPUTS, ...OUTPUTS].map((m) => m.id));

const parseParts = (value: string | null | undefined): string[] => [...new Set((value ?? "").split(",").filter((id) => KNOWN.has(id)))].slice(0, MAX_PARTS);

function readStored(): string[] {
  try {
    return parseParts(globalThis.localStorage?.getItem(PROJECT_PARTS_KEY));
  } catch {
    return [];
  }
}

type Props = {
  /** 호스트가 주소(?parts=a,b)에서 읽은 부품. 없으면 마지막으로 고른 부품 */
  parts?: string | null;
  /** 고른 부품이 바뀌면 호스트가 주소에 남긴다 */
  onPartsChange?(parts: string): void;
};

type Records = Readonly<Record<string, { status: string } | undefined>>;

/**
 * 자율 프로젝트 — 부품을 2~3개 고르면 그 부품으로 만들 수 있는 프로젝트를 보여 준다.
 * 프로젝트는 수업과 같은 단계(기획 → 설계 → 만들기 → 고치기 → 성찰)로 열린다 (src/track/projects).
 */
export function ProjectPickerPage({ parts: fromHost, onPartsChange }: Props = {}) {
  const { nav } = useHost();
  const slots = useHostSlots();
  const progress = useProgress();
  const { teacherMode } = useSettings();
  const [local, setLocal] = useState<string[]>(readStored);
  const picked = fromHost != null ? parseParts(fromHost) : local;

  useEffect(() => {
    try {
      globalThis.localStorage?.setItem(PROJECT_PARTS_KEY, picked.join(","));
    } catch {
      // 저장이 막힌 브라우저면 이 화면에서만 기억한다
    }
  }, [picked]);

  const change = (next: string[]) => {
    setLocal(next);
    onPartsChange?.(next.join(","));
  };
  const toggle = (id: string) => {
    if (picked.includes(id)) change(picked.filter((p) => p !== id));
    else if (picked.length < MAX_PARTS) change([...picked, id]);
  };

  const pickedKey = picked.join(",");
  const tabs = useMemo(() => projectTabs(pickedKey ? pickedKey.split(",") : []), [pickedKey]);
  // 손으로 고른 탭은 그 부품 조합에서만 기억한다. 부품을 바꾸면 고른 수에 맞는 탭으로 돌아간다
  const [manual, setManual] = useState<{ key: string; tab: TabSize } | null>(null);
  const tab = manual?.key === pickedKey ? manual.tab : tabs.initial;
  // 하던 프로젝트: 기록이 하나라도 있는 것
  const started = useMemo(
    () => Object.entries(progress?.chapters ?? {}).filter(([id, records]) => isProjectId(id) && Object.keys(records).length > 0).map(([id]) => parseProjectId(id)!),
    [progress],
  );
  const full = picked.length >= MAX_PARTS;

  return (
    <div className="h-full overflow-y-auto bg-background text-foreground" data-testid="project-picker">
      <header className={cn("border-b py-4 lg:py-5", PAGE_GUTTER)}>
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          {slots.headerStart && <div className="-ml-1 flex shrink-0 items-center" data-slot="blocklab-header-start">{slots.headerStart}</div>}
          <Button variant="ghost" asChild className={cn("h-11 px-3 text-sm", !slots.headerStart && "-ml-3")}>
            <HostLink to={nav.href.track()}><ArrowLeft className="size-4" />챕터 목록</HostLink>
          </Button>
          {slots.headerEnd && <div className="ml-auto flex min-w-0 flex-wrap items-center justify-end gap-2" data-slot="blocklab-header-end">{slots.headerEnd}</div>}
        </div>
        <h1 className="mt-1 text-2xl font-bold tracking-tight md:text-3xl">자율 프로젝트</h1>
        <p className="mt-1 max-w-measure text-base leading-relaxed break-keep text-muted-foreground md:text-md md:leading-relaxed">
          가진 부품을 2~3개 고르면 그 부품으로 만들 수 있는 프로젝트가 나와요. 수업처럼 기획하고, 설계하고, 만들고, 고치고, 돌아보는 차례로 해요.
        </p>
      </header>

      <div className={cn("grid gap-8 py-5 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:gap-10 lg:py-6", PAGE_GUTTER)}>
        <section aria-label="부품 고르기" className="min-w-0 space-y-5">
          <PartGroup title="알아채는 부품" hint="센서 · 버튼처럼 바깥을 살피는 것" modules={INPUTS} picked={picked} full={full} onToggle={toggle} />
          <PartGroup title="움직이는 부품" hint="불 · 소리 · 모터 · 화면처럼 일을 하는 것" modules={OUTPUTS} picked={picked} full={full} onToggle={toggle} />
        </section>

        <div className="min-w-0 space-y-8">
          <Tray picked={picked} onRemove={toggle} onClear={() => change([])} />
          {started.length > 0 && <ProjectList title="하던 프로젝트" recipes={started} chapters={progress?.chapters} testId="project-started" />}

          {picked.length < 2 ? (
            <p className="rounded-lg border border-dashed p-6 text-base leading-relaxed break-keep text-muted-foreground" data-testid="project-empty">
              부품을 {picked.length === 0 ? "두 개" : "하나 더"} 골라 주세요. 알아채는 부품 하나와 움직이는 부품 하나를 고르면 가장 쉬워요.
            </p>
          ) : (
            <Tabs value={String(tab)} onValueChange={(v) => setManual({ key: pickedKey, tab: v === "3" ? 3 : 2 })} data-testid="project-tabs">
              <TabsList className="h-11 w-full group-data-horizontal/tabs:h-11" aria-label="쓰는 부품 수">
                <TabsTrigger value="2" className="text-base" data-testid="project-tab-2">
                  부품 2개 프로젝트 <span className="tabular-nums text-muted-foreground">{tabs.two.length}</span>
                </TabsTrigger>
                <TabsTrigger value="3" className="text-base" data-testid="project-tab-3">
                  부품 3개 프로젝트 <span className="tabular-nums text-muted-foreground">{tabs.three.length}</span>
                </TabsTrigger>
              </TabsList>
              <TabsContent value="2" className="mt-2 text-base" data-testid="project-list-2">
                {tabs.two.length > 0 ? (
                  <ProjectList
                    title={picked.length === 2 ? "고른 부품 둘로 만드는 프로젝트" : "고른 부품 가운데 둘만 쓰는 프로젝트"}
                    recipes={tabs.two}
                    chapters={progress?.chapters}
                  />
                ) : (
                  <Hint testId="project-none-2">
                    {tabs.needsInput
                      ? "움직이는 부품만 골랐어요. 무엇을 보고 움직일지 정해 줄 알아채는 부품을 하나 골라야 둘로 만드는 프로젝트가 나와요."
                      : "이 조합으로는 둘로 만드는 프로젝트가 없어요. 알아채는 부품을 하나 넣어 보세요."}
                  </Hint>
                )}
              </TabsContent>
              <TabsContent value="3" className="mt-2 text-base" data-testid="project-list-3">
                {tabs.three.length > 0 ? (
                  <ProjectList
                    title={tabs.needsInput ? "알아채는 부품을 하나 더하면 할 수 있는 프로젝트" : "고른 부품 셋을 모두 쓰는 프로젝트"}
                    note={tabs.needsInput ? "움직이는 부품만 골랐어요. 무엇을 보고 움직일지 정해 줄 부품이 하나 있어야 해요." : undefined}
                    recipes={tabs.three}
                    chapters={progress?.chapters}
                  />
                ) : (
                  <Hint testId="project-none-3">
                    {picked.length < MAX_PARTS
                      ? "부품을 하나 더 고르면 셋을 함께 쓰는 프로젝트가 나와요."
                      : "이 셋을 한꺼번에 쓰는 프로젝트는 만들기 어려워요. 알아채는 부품은 두 개까지, 움직이는 부품도 두 개까지 함께 쓸 수 있어요."}
                  </Hint>
                )}
              </TabsContent>
            </Tabs>
          )}

          {teacherMode && <Wishlist />}
        </div>
      </div>
    </div>
  );
}

/** 부품 그림 (배선 그림과 같은 그림). 흰 바탕 위에 그린다 */
function PartArt({ id, className }: { id: string; className?: string }) {
  const svg = partArt(id);
  if (!svg) return null;
  // 원문은 저장소 안에서 만든 그림(scripts/wiring/project-art.mjs)
  return <span aria-hidden className={cn("flex items-center justify-center text-neutral-900 [&>svg]:max-h-full [&>svg]:max-w-full", className)} dangerouslySetInnerHTML={{ __html: svg }} />;
}

function PartGroup({
  title, hint, modules, picked, full, onToggle,
}: { title: string; hint: string; modules: readonly ProjectModule[]; picked: string[]; full: boolean; onToggle(id: string): void }) {
  return (
    <fieldset className="min-w-0">
      <legend className="text-md font-semibold">{title}</legend>
      <p className="text-sm text-muted-foreground">{hint}</p>
      <div className="mt-2 grid grid-cols-[repeat(auto-fill,minmax(6.5rem,1fr))] gap-2">
        {modules.map((m) => {
          const on = picked.includes(m.id);
          return (
            <button
              key={m.id}
              type="button"
              aria-pressed={on}
              disabled={!on && full}
              onClick={() => onToggle(m.id)}
              className={cn(
                "relative flex flex-col overflow-hidden rounded-lg border text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-40",
                on ? "border-foreground shadow-[0_0_0_1px_var(--color-foreground)]" : "hover:border-foreground/50",
              )}
              data-testid={`project-part-${m.id}`}
            >
              <PartArt id={m.id} className="h-24 w-full bg-white p-2.5 [&>svg]:h-full [&>svg]:w-full" />
              <span className="flex min-h-11 w-full items-center border-t px-2 py-1 text-sm leading-tight font-medium break-keep">{m.name}</span>
              {on && (
                <span className="absolute top-1.5 right-1.5 flex size-6 items-center justify-center rounded-full bg-foreground text-background">
                  <Check className="size-4" aria-hidden />
                </span>
              )}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

/** 고른 부품 세 칸: 그림 + 그림 + 그림. 칸을 누르면 그 부품을 뺀다 */
function Tray({ picked, onRemove, onClear }: { picked: string[]; onRemove(id: string): void; onClear(): void }) {
  const slots = Array.from({ length: MAX_PARTS }, (_, k) => picked[k]);
  return (
    <section aria-label="고른 부품" data-testid="project-tray">
      <div className="flex flex-wrap items-baseline gap-x-3">
        <h2 className="text-md font-semibold">고른 부품</h2>
        <p className="text-sm text-muted-foreground" role="status" data-testid="project-count">
          <span className="font-semibold text-foreground tabular-nums">{picked.length}</span>개 골랐어요 (2~3개)
        </p>
        {picked.length > 0 && (
          <Button variant="ghost" className="ms-auto h-11 px-3 text-sm" onClick={onClear}><X className="size-4" />모두 지우기</Button>
        )}
      </div>
      <ol className="mt-2 flex items-stretch gap-1.5">
        {slots.map((id, k) => {
          const m = id ? moduleById(id) : undefined;
          return (
            <li key={k} className="flex min-w-0 flex-1 items-center gap-1.5">
              {k > 0 && <Plus className="size-4 shrink-0 text-muted-foreground" aria-hidden />}
              {m ? (
                <button
                  type="button"
                  onClick={() => onRemove(m.id)}
                  aria-label={`${m.name} 빼기`}
                  title="누르면 빼요"
                  className="flex min-w-0 flex-1 flex-col overflow-hidden rounded-lg border border-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
                  data-testid={`project-slot-${m.id}`}
                >
                  <PartArt id={m.id} className="h-20 w-full bg-white p-2 [&>svg]:h-full [&>svg]:w-full" />
                  <span className="w-full truncate border-t px-2 py-1.5 text-left text-sm font-medium">{m.name}</span>
                </button>
              ) : (
                <span className="flex h-[7.25rem] min-w-0 flex-1 items-center justify-center rounded-lg border border-dashed px-2 text-center text-sm break-keep text-muted-foreground">
                  {k < 2 ? "부품을 골라요" : "하나 더 골라도 돼요"}
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/** 프로젝트가 없는 탭에 적는 안내 */
function Hint({ testId, children }: { testId: string; children: ReactNode }) {
  return <p className="rounded-lg border border-dashed p-6 text-base leading-relaxed break-keep text-muted-foreground" data-testid={testId}>{children}</p>;
}

function ProjectList({
  title, note, recipes, chapters, testId,
}: { title: string; note?: string; recipes: Recipe[]; chapters: Readonly<Record<string, Records>> | undefined; testId?: string }) {
  return (
    <section aria-label={title} data-testid={testId}>
      <h2 className="text-md font-semibold">{title}</h2>
      {note && <p className="mt-1 text-base break-keep text-muted-foreground">{note}</p>}
      <ul className="mt-2 divide-y border-y">
        {recipes.map((r) => <ProjectRow key={r.id} recipe={r} records={chapters?.[r.id]} />)}
      </ul>
    </section>
  );
}

function ProjectRow({ recipe, records = {} }: { recipe: Recipe; records?: Records }) {
  const { nav } = useHost();
  const { rewriteLevel } = useSettings();
  const chapter = getProjectChapter(recipe.id);
  if (!chapter) return null;
  const steps = allSteps(withBugHunt(withRewrite(chapter, rewriteLevelFor(rewriteLevel, records), records), bugHuntLevelFor(rewriteLevel, records), records));
  const done = steps.filter((s) => records[s.id]?.status === "done").length;
  const modules = [...recipe.inputs, ...recipe.picked];
  const parts = modules.map((m) => m.name).join(" + ");
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3" data-testid={`project-row-${recipe.id}`}>
      <div className="min-w-0 flex-1 basis-64">
        <p className="text-md leading-snug font-semibold break-keep">{recipe.title}</p>
        <p className="mt-0.5 text-base break-keep text-muted-foreground">{projectBlurb(recipe)}</p>
        <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
          <span className="flex shrink-0 items-center gap-1" aria-hidden>
            {modules.map((m) => <PartArt key={m.id} id={m.id} className="size-10 rounded-md border bg-white p-1 [&>svg]:h-full [&>svg]:w-full" />)}
          </span>
          <span>
            {parts}
            {recipe.picked.length === 0 && " · 보드의 파란 LED 로 확인"}
          </span>
          {done > 0 && <span className="text-foreground tabular-nums">{done} / {steps.length} 단계</span>}
        </div>
      </div>
      <Button asChild variant={done > 0 ? "default" : "outline"} className="h-11 shrink-0 px-4 text-base">
        <HostLink to={nav.href.chapter(recipe.id)}>{done > 0 ? "이어서 하기" : "시작하기"} <ArrowRight className="size-4" /></HostLink>
      </Button>
    </li>
  );
}

/** 선생님께만: 더 준비하면 좋은 부품 */
function Wishlist() {
  return (
    <section aria-label="더 준비하면 좋은 부품" data-testid="project-wishlist">
      <h2 className="text-md font-semibold">더 준비하면 좋은 부품 <span className="font-normal text-muted-foreground">(교사 모드에서만 보여요)</span></h2>
      <p className="mt-1 text-base break-keep text-muted-foreground">지금 키트에는 없지만, 있으면 자율 프로젝트가 넓어지는 부품이에요.</p>
      <ul className="mt-2 divide-y border-y">
        {WISHLIST.map((w) => (
          <li key={w.name} className="py-3 text-base break-keep">
            <p className="font-semibold">{w.name} <span className="ms-2 text-sm font-normal text-muted-foreground">{w.price}</span></p>
            <p className="mt-0.5">{w.what}</p>
            <p className="mt-1 text-sm text-muted-foreground">할 수 있는 프로젝트: {w.unlocks.join(" · ")}</p>
            <p className="text-sm text-muted-foreground">어울리는 부품: {w.pairs}</p>
            <p className="text-sm text-muted-foreground">{w.note}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
