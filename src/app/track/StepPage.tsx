import { BugHuntStep } from "./steps/BugHuntStep";
import { LiveStepContext } from "@/host/live";
import { withBugHunt, bugHuntLevelFor } from "@/track/bugHunt";
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import {
  ArrowLeft, ArrowRight, BookOpen, Cable, Check, CheckCircle2, ChevronDown, CircleCheck, ClipboardCheck, Clock, Hourglass, ListChecks, PanelLeftClose, PanelLeftOpen, SkipForward, Target,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { HostLink, useHost, useHostSlots } from "@/host/HostContext";
import { cn } from "@/lib/utils";
import { figureCaption, materialsForBoard } from "@/track/board";
import { awaitingExplain, canComplete, completionHint, isEditorStep, type MissionInput } from "@/track/completion";
import { getChapter, type LoadedChapter } from "@/track/content";
import { allSteps, stepStates } from "@/track/gating";
import { rewriteLevelFor, withRewrite } from "@/track/rewrite";
import { carriedPinMap } from "@/track/pinCarry";
import type { ProgressStore, StepRecord } from "@/track/progress";
import type { Step } from "@/track/schema";
import { BoardSelect, chapterShowsBoardSelect } from "../board/BoardSelect";
import { useBoardChoice } from "../board/boardChoice";
import { useSettings } from "../settings/settings";
import { ReviewBadge } from "./ReviewBadge";
import { ProjectSaveTargetContext, projectSaveTarget } from "./TrackSaveButton";
import { GuideBody } from "./GuideBody";
import { JUDGE_LABEL, JudgeActionContext } from "./judgeAction";
import { useGuideCollapsed } from "./guidePanel";
import { GuideSlotContext } from "./guideSlot";
import { WiringFigure } from "./WiringFigure";
import { WorldLauncher } from "../world/WorldLauncher";
import { isProjectId } from "@/track/projects/recipe";
import { ProjectWiring, ProjectWiringSim } from "./projects/ProjectWiring";
import { carriedStart } from "./steps/PinCarryNotice";
import { Illustration } from "./Illustration";
import { MaterialChips } from "./Materials";
import { saveStepRecord, useChapterRecords } from "./progressState";
import { STEP_TYPE_GUIDE, stepLabel } from "./stepMeta";
import { StepTypeIcon } from "./StepTypeIcon";
import { LockedNextButton } from "./TeacherUnlock";
import { AppStep } from "./steps/AppStep";
import { ANALYSIS_IMAGE, Analysis } from "./steps/Analysis";
import { DebugStep } from "./steps/DebugStep";
import { DesignStep } from "./steps/DesignStep";
import { MissionBrief, MissionStep } from "./steps/MissionStep";
import { Predict } from "./steps/Predict";
import { Problem } from "./steps/Problem";
import { ReadCheck } from "./steps/ReadCheck";
import { Reflect } from "./steps/Reflect";
import { RunStep } from "./steps/RunStep";
import type { StepProps } from "./steps/types";

export const LOCKED_MESSAGE = "앞 단계를 먼저 끝내 주세요";

/**
 * 단계 화면 — 안내 칸 + 활동 칸, 진행 줄, 이전·완료·다음 줄.
 * 배치 (lib-v1.0.6): lg(≥1024, 태블릿 가로·노트북) 두 칸 — 안내 칸 폭 clamp(320px, 34%, 520px), 나머지는 활동 칸, 칸마다 따로 스크롤.
 * md(768~1023, 태블릿 세로) 이하는 안내 → 활동으로 쌓고 화면 전체가 스크롤된다. 안내 칸 접기는 md 이상에서 쓸 수 있다
 * (태블릿 세로에서 접으면 편집기가 바로 위에 온다).
 * 열람(review) 모드는 호스트가 넘긴 학생 기록을 저장 없이 보여 준다: 모든 단계 열림, 입력·판정·저장·AI·완료 숨김.
 */
export function StepPage({ chapterId, stepId }: { chapterId: string; stepId: string }) {
  const { nav, mode, store } = useHost();
  const records = useChapterRecords(chapterId);
  const { teacherMode, explainGate, rewriteLevel } = useSettings();
  const review = mode === "review";
  const base = getChapter(chapterId);
  const level = rewriteLevelFor(rewriteLevel, records, review);
  const bugLevel = bugHuntLevelFor(rewriteLevel, records, review);
  const chapter = useMemo(() => base && withBugHunt(withRewrite(base, level, records), bugLevel, records), [base, level, bugLevel, records]);

  const steps = chapter ? allSteps(chapter) : [];
  const index = steps.findIndex((s) => s.id === stepId);
  const states = chapter ? stepStates(chapter, records ?? {}, teacherMode || review, { explainGate }) : {};
  const state = states[stepId];

  // 없는 챕터·단계, 잠긴 단계는 챕터(또는 목록)로 돌려보낸다. replace 로 바꿔 넣어 뒤로 가기가 다시 여기로 오지 않게
  useEffect(() => {
    if (!chapter) nav.go(nav.href.track(), { replace: true });
    else if (index < 0) nav.go(nav.href.chapter(chapter.id), { replace: true });
    else if (records && state === "locked") {
      // 어느 단계를 끝내야 하는지 이름으로 알려 준다 (끝내지 않은 첫 단계)
      const blocker = steps.find((s) => states[s.id] !== "done" && states[s.id] !== "locked");
      toast.warning(blocker ? `「${blocker.title}」 단계를 먼저 끝내 주세요` : LOCKED_MESSAGE, { id: "step-locked" });
      nav.go(nav.href.chapter(chapter.id), { replace: true });
    }
  }, [chapter, index, records, state, nav]);

  if (!chapter || index < 0 || !records || state === "locked") return null;
  const step = steps[index];
  // 단계가 바뀌면 입력 상태를 새로 만든다
  return (
    <StepBody
      key={`${chapter.id}/${step.id}`}
      chapter={chapter}
      step={step}
      index={index}
      steps={steps}
      record={records[step.id]}
      records={records}
      states={states}
      teacherMode={teacherMode}
      explainGate={explainGate}
      readOnly={review}
      store={store}
    />
  );
}

type BodyProps = {
  chapter: LoadedChapter;
  step: Step;
  index: number;
  steps: Step[];
  record: StepRecord | undefined;
  /** 챕터의 모든 단계 기록 (앞 단계에서 바꾼 핀을 이어 받으려고) */
  records: Record<string, StepRecord>;
  states: Record<string, string>;
  teacherMode: boolean;
  /** 설정: 미션·디버깅은 교사 "설명 확인" 뒤 완료 */
  explainGate: boolean;
  /** 열람 모드: 저장하지 않고 입력·판정·완료를 숨긴다 */
  readOnly: boolean;
  store: ProgressStore;
};

function StepBody({ chapter, step, index, steps, record, records, states, teacherMode, explainGate, readOnly, store }: BodyProps) {
  const { nav } = useHost();
  const slots = useHostSlots();
  const [input, setInput] = useState<Record<string, unknown>>(record?.input ?? {});
  const [attempts, setAttempts] = useState(record?.attempts ?? 0);
  const done = states[step.id] === "done";
  const editor = isEditorStep(step);
  const prev = steps[index - 1];
  const next = steps[index + 1];
  const nextOpen = next && states[next.id] !== "locked";
  const doneCount = steps.filter((s) => states[s.id] === "done").length;
  const boardSelect = chapterShowsBoardSelect(chapter);
  const [guideCollapsed, setGuideCollapsed] = useGuideCollapsed();
  /** 안내 칸 안 자리 (코드 쓰는 단계의 보기 · 증상이 여기로 온다) */
  const [guideSlot, setGuideSlot] = useState<HTMLElement | null>(null);
  /** 하단 줄 「채점하기」가 부를 함수 (판정 패널이 있을 때만) */
  const [judge, setJudge] = useState<(() => void) | null>(null);
  const registerJudge = useCallback((fn: (() => void) | null) => setJudge(() => fn), []);
  /** 앞 단계에서 바꾼 핀 바꿈 표. 단계를 열 때 한 번 (이 단계를 저장해도 앞 단계 기록은 그대로다) */
  const [pinMap] = useState(() => carriedPinMap(chapter, records, step.id));

  const save =(nextInput: Record<string, unknown>, nextAttempts: number, status: "open" | "done") => {
    if (readOnly) return; // 열람 모드는 학생 기록을 바꾸지 않는다
    void saveStepRecord(store, chapter.id, step.id, { status, input: nextInput, attempts: nextAttempts, updatedAt: new Date().toISOString() });
  };

  const onInput: StepProps<never>["onInput"] = (nextInput, opts) => {
    if (readOnly) return;
    const nextAttempts = attempts + (opts?.attempt ? 1 : 0);
    setInput(nextInput);
    setAttempts(nextAttempts);
    save(nextInput, nextAttempts, done ? "done" : "open");
  };

  const complete = (extra?: Record<string, unknown>) => {
    if (readOnly) return;
    const finalInput = extra ? { ...input, ...extra } : input;
    setInput(finalInput);
    save(finalInput, attempts, "done");
    toast.success(extra?.teacherUnlocked ? "선생님이 다음 단계를 열었어요" : extra?.skipped ? "건너뛰었어요. 다음 단계가 열렸어요" : "완료했어요. 다음 단계가 열렸어요", { id: "step-done" });
  };

  const saveTarget = useMemo(() => projectSaveTarget(chapter, step), [chapter, step]);
  const liveStep = useMemo(() => ({ chapterId: chapter.id, stepId: step.id }), [chapter.id, step.id]);
  const props = { chapter, input, onInput, teacherMode, attempts, onComplete: complete, readOnly, pinMap };
  let activity: ReactNode;
  switch (step.type) {
    case "problem": activity = <Problem step={step} {...props} />; break;
    case "analysis": activity = <Analysis step={step} {...props} />; break;
    case "predict": activity = <Predict step={step} {...props} />; break;
    case "readcheck": activity = <ReadCheck step={step} {...props} />; break;
    case "reflect": activity = <Reflect step={step} {...props} />; break;
    case "run": activity = <RunStep step={step} {...props} />; break;
    case "mission": activity = <MissionStep step={step} {...props} briefInActivity={guideCollapsed} />; break;
    case "bughunt": activity = <BugHuntStep step={step} {...props} />; break;
    case "debug": activity = <DebugStep step={step} {...props} />; break;
    case "design": activity = <DesignStep step={step} {...props} />; break;
    case "app": activity = <AppStep step={step} {...props} />; break;
  }
  // 편집기 단계의 「작품으로 저장」이 이 챕터·단계를 알도록 (TrackEditor 가 읽는다)
  activity = <ProjectSaveTargetContext.Provider value={saveTarget}>{activity}</ProjectSaveTargetContext.Provider>;
  // 판정 패널이 「채점하기」를 하단 줄에 올린다
  activity = <JudgeActionContext.Provider value={registerJudge}>{activity}</JudgeActionContext.Provider>;
  activity = <GuideSlotContext.Provider value={guideCollapsed ? null : guideSlot}>{activity}</GuideSlotContext.Provider>;
  // 실시간 함께 보기 (lib-v1.38.0): 편집기가 지금 챕터 · 단계를 실어 보낸다
  activity = <LiveStepContext.Provider value={liveStep}>{activity}</LiveStepContext.Provider>;

  const ready = canComplete(step, input, { explainGate });
  const showJudge = judge !== null && !readOnly;
  /** 판정은 통과했는데 교사 "설명 확인"만 남았다 */
  const awaiting = !done && awaitingExplain(step, input, { explainGate });
  const hint = done || readOnly ? null : completionHint(step, input, { explainGate });
  const part = chapter.parts.find((p) => p.steps.some((s) => s.id === step.id));

  return (
    <div className="flex h-full flex-col bg-background text-foreground">
      <div className="flex h-14 shrink-0 items-center gap-2 overflow-hidden border-b px-2 whitespace-nowrap sm:gap-3 sm:px-3">
        {/* 호스트 끼움 자리 (lib-v1.1.1): 허브의 학생 메뉴 단추 등 */}
        {slots.headerStart && <div className="flex shrink-0 items-center" data-slot="blocklab-header-start">{slots.headerStart}</div>}
        <Button variant="ghost" asChild className="h-11 min-w-0 shrink px-3 text-sm">
          <HostLink to={nav.href.chapter(chapter.id)} title={chapter.title}>
            <ArrowLeft className="size-4" />
            <span className="hidden min-w-0 truncate sm:inline">{chapter.title}</span>
            <span className="truncate sm:hidden">단계 목록</span>
          </HostLink>
        </Button>
        {readOnly && <ReviewBadge />}
        <Button
          variant="ghost"
          size="icon"
          className="hidden size-11 md:inline-flex"
          onClick={() => setGuideCollapsed(!guideCollapsed)}
          aria-controls="step-guide"
          aria-expanded={!guideCollapsed}
          aria-label={guideCollapsed ? "안내 칸 펼치기" : "안내 칸 접기"}
          title={guideCollapsed ? "안내 칸 펼치기" : "안내 칸 접기"}
          data-testid="guide-toggle"
        >
          {guideCollapsed ? <PanelLeftOpen className="size-4" /> : <PanelLeftClose className="size-4" />}
        </Button>
        {/* 안내 칸을 접으면 제목을 위 줄에 남긴다 */}
        {guideCollapsed && <span className="hidden min-w-0 truncate text-base font-medium md:block">{step.title}</span>}
        <div className="ml-auto flex min-w-0 items-center gap-2 sm:gap-3">
          {/* 체험 월드: 지금 화면 위에 덮어 연다 (편집기 · 보드 연결은 그대로) */}
          {(chapter.wiring || isProjectId(chapter.id)) && <WorldLauncher chapterId={chapter.id} compact />}
          {/* 수업 보드 (배선이 있는 챕터만, 작은 모양): 챕터 화면의 고르는 칸과 같은 값 */}
          {/* 좁아도 고르는 칸은 줄이지 않는다(줄면 「기본」 단추가 잘린다). 모자라면 진행 막대가 먼저 준다 */}
          {boardSelect && <BoardSelect compact className="shrink-0" />}
          <div className={cn("flex min-w-0 items-center gap-2 text-sm text-muted-foreground", boardSelect ? "w-28 sm:w-48 lg:w-64" : "w-40 sm:w-64")}>
            <Progress value={(doneCount / steps.length) * 100} className="h-2" aria-label="챕터 진행률" />
            <span className="shrink-0" data-testid="step-position">{index + 1} / {steps.length}</span>
          </div>
          {/* 호스트 끼움 자리 (lib-v1.1.1): 저장 상태 등. 진행 n/m 뒤 */}
          {slots.headerEnd && <div className="flex shrink-0 items-center gap-2" data-slot="blocklab-header-end">{slots.headerEnd}</div>}
        </div>
      </div>

      <div
        className={cn(
          "min-h-0 flex-1 overflow-y-auto lg:grid lg:overflow-hidden",
          guideCollapsed ? "lg:grid-cols-1" : "lg:grid-cols-[clamp(320px,34%,520px)_minmax(0,1fr)]",
        )}
      >
        <aside
          id="step-guide"
          aria-label="안내"
          data-testid="step-guide"
          className={cn("border-b p-4 sm:p-6 lg:overflow-y-auto lg:border-r lg:border-b-0", guideCollapsed && "md:hidden")}
        >
          <StepGuide chapter={chapter} step={step} partTitle={part?.title} done={done} awaiting={awaiting} input={input} teacherMode={teacherMode} slotRef={setGuideSlot} code={editorCode(chapter, step, input, readOnly ? undefined : pinMap)} />
        </aside>
        {/* 활동 칸 (기본 글자 16 → md 17px, lib-v1.0.6): 세로로 꽉 차게 (편집기·입력 칸이 남는 높이를 채운다). 칸 폭에 따라 안쪽 배치가 바뀐다(@container) */}
        <section className="@container flex min-h-0 flex-col p-4 text-base sm:p-6 md:text-md lg:overflow-y-auto" aria-label="활동" data-testid="step-activity">
          {readOnly ? (
            // 열람 모드: 안의 입력·버튼을 모두 끈다 (display:contents 로 배치는 그대로)
            <fieldset disabled className="min-w-0 border-0 p-0 [display:contents]" data-testid="review-activity">
              {activity}
            </fieldset>
          ) : (
            activity
          )}
        </section>
      </div>

      {/* 이전·채점하기·완료·다음: 터치 대상 44px (h-11). 폰(sm 미만)은 채점하기를 맨 위 한 줄 전체로 올리고,
          「이전」·「건너뛰기」는 아이콘만 (글자는 aria-label) — 버튼이 다섯 개여도 가로로 넘치지 않게 */}
      <div className="flex shrink-0 flex-wrap items-center gap-2 border-t px-3 py-2 [&_[data-slot=button]]:h-11 [&_[data-slot=button]]:px-3 [&_[data-slot=button]]:text-base sm:flex-nowrap sm:[&_[data-slot=button]]:px-4">
        {prev ? (
          <Button variant="outline" asChild><HostLink to={nav.href.step(chapter.id, prev.id)} aria-label="이전"><ArrowLeft className="size-4" /><span className="max-sm:hidden">이전</span></HostLink></Button>
        ) : (
          <Button variant="outline" disabled aria-label="이전"><ArrowLeft className="size-4" /><span className="max-sm:hidden">이전</span></Button>
        )}
        {/* 채점하기: 판정 패널이 있는 단계에서만 (judgeAction.ts). 완료(보라)와 헷갈리지 않게 초록. 완료한 뒤에도 다시 채점할 수 있다 */}
        {showJudge && (
          <Button
            onClick={judge}
            className="order-first basis-full bg-emerald-600 text-white hover:bg-emerald-700 sm:order-none sm:ml-auto sm:basis-auto dark:bg-emerald-500 dark:text-emerald-950 dark:hover:bg-emerald-400"
            data-testid="judge-button"
          >
            <ClipboardCheck className="size-4" />{JUDGE_LABEL}
          </Button>
        )}
        <div className={cn("flex items-center gap-2", showJudge ? "max-sm:ml-auto" : "ml-auto")}>
          {done ? (
            <span className="hidden items-center gap-1 text-base text-primary sm:flex"><CheckCircle2 className="size-4" />완료한 단계예요</span>
          ) : readOnly ? (
            <span className="hidden items-center gap-1 text-sm text-muted-foreground sm:flex" data-testid="step-not-done">아직 끝내지 않은 단계예요</span>
          ) : (
            <>
              {hint && !awaiting && (
                <span className="hidden max-w-xs truncate text-sm text-muted-foreground md:inline" title={hint} data-testid="step-hint">{hint}</span>
              )}
              {awaiting && (
                <span className="hidden items-center gap-1 text-sm text-amber-700 sm:flex dark:text-amber-400" data-testid="step-awaiting">
                  <Hourglass className="size-4" />확인 대기
                </span>
              )}
              {/* 건너뛰기는 선택 단계만 (§8.3). 필수 편집기 단계는 실행·판정을 통과해야 끝난다 */}
              {editor && step.optional && <Button variant="secondary" onClick={() => complete({ skipped: true })} aria-label="건너뛰기"><SkipForward className="size-4" /><span className="max-sm:hidden">건너뛰기</span></Button>}
              <Button
                onClick={() => complete()}
                disabled={!ready}
                title={ready ? undefined : hint ?? (awaiting ? "선생님 확인을 받으면 누를 수 있어요" : "활동을 마치면 누를 수 있어요")}
              >
                <Check className="size-4" />완료
              </Button>
            </>
          )}
          {next ? (
            nextOpen ? (
              <Button variant={done ? "default" : "outline"} asChild><HostLink to={nav.href.step(chapter.id, next.id)}>다음<ArrowRight className="size-4" /></HostLink></Button>
            ) : !readOnly && !done ? (
              // 선생님이 5번 누르고 비밀번호를 넣으면 이 단계를 끝낸 것으로 하고 다음을 연다
              <LockedNextButton onUnlock={() => complete({ teacherUnlocked: true })} />
            ) : (
              <Button variant="outline" disabled>다음<ArrowRight className="size-4" /></Button>
            )
          ) : (
            <Button variant={done ? "default" : "outline"} asChild><HostLink to={nav.href.chapter(chapter.id)}>단계 목록<ArrowRight className="size-4" /></HostLink></Button>
          )}
        </div>
      </div>
    </div>
  );
}

/**
 * 안내 칸: 배지·제목 → 장면 그림 → 글 → 지금 할 일 → 이렇게 되면 성공(run 의 expected) → (접힘) 부품과 배선 → 시간·완료.
 * 미션 단계는 제목 아래를 탭 두 개로 나눈다: 「미션」(지시문·힌트·장면 그림·지금 할 일, 처음 열림) · 「설명」(글).
 * 미션 지시문을 활동 칸에 따로 두지 않아 편집기가 위로 올라온다
 */
function StepGuide({
  chapter, step, partTitle, done, awaiting, input, teacherMode, slotRef, code,
}: {
  chapter: LoadedChapter; step: Step; partTitle?: string; done: boolean; awaiting: boolean;
  input: Record<string, unknown>; teacherMode: boolean; slotRef: (el: HTMLElement | null) => void;
  /** 자율 프로젝트의 편집기 단계: 편집기에 지금 있는 코드 (3D 모형이 이 코드로 움직인다) */
  code?: string;
}) {
  const board = useBoardChoice();
  const codeTask = codeTaskText(step);
  const hasKit = Boolean(materialsForBoard(chapter.materials, board).length || chapter.wiring);

  // 조건 분석의 세 칸 그림은 활동 칸에서 입력 칸 바로 위에 보인다 (두 번 그리지 않게)
  const scene = step.scene && !(step.type === "analysis" && step.scene.image === ANALYSIS_IMAGE) && (
    <Illustration
      chapterId={chapter.id}
      image={step.scene.image}
      caption={figureCaption(step.scene, board)}
      className="mt-4 max-w-xl rounded-lg border bg-muted/30 p-3"
      zoomable
    />
  );
  const body = <GuideBody text={step.body ?? STEP_TYPE_GUIDE[step.type]} className="mt-4" />;
  const wiring = step.type === "run" && chapter.wiring && figureCaption(chapter.wiring, board);
  const todo = step.todo && <StepTodo todo={wiring && ["01-led", "02-breathing-led", "03-traffic-light"].includes(chapter.id) ? [wiring, ...step.todo] : step.todo} done={done} />;

  return (
    <>
      {hasKit && !codeTask && (
        <Collapsible className="mb-3 rounded-lg border bg-background lg:sticky lg:top-0 lg:z-10" data-testid="step-kit">
          <CollapsibleTrigger asChild>
            <Button variant="ghost" className="group h-11 w-full justify-start rounded-lg text-base">
              <Cable className="size-4" />부품과 배선
              <ChevronDown className="ml-auto size-4 transition-transform group-data-[state=open]:rotate-180" />
            </Button>
          </CollapsibleTrigger>
          <CollapsibleContent className="max-h-[50dvh] space-y-4 overflow-y-auto px-3 pt-1 pb-3">
            {isProjectId(chapter.id) && <ProjectWiringSim chapterId={chapter.id} code={code} />}
            {chapter.materials && <MaterialChips chapterId={chapter.id} materials={chapter.materials} board={board} />}
            {chapter.wiring && (
              <WiringFigure chapterId={chapter.id} image={chapter.wiring.image} caption={figureCaption(chapter.wiring, board)} className="rounded-md bg-muted/30 p-2" />
            )}
            {isProjectId(chapter.id) && <ProjectWiring chapterId={chapter.id} />}
          </CollapsibleContent>
        </Collapsible>
      )}
      {partTitle && <p className="text-sm text-muted-foreground">{partTitle}</p>}
      <div className="mt-1 flex flex-wrap items-center gap-2">
        <Badge variant="secondary"><StepTypeIcon type={step.type} />{stepLabel(step)}</Badge>
        {step.optional && <Badge variant="outline">선택</Badge>}
        {/* 설명 관문: 판정은 통과, 교사 확인만 남음 (좁은 화면에서도 보이는 자리) */}
        {awaiting && <Badge variant="outline" className="border-amber-500/40 text-amber-700 dark:text-amber-400"><Hourglass />확인 대기</Badge>}
      </div>
      <h1 className="mt-3 text-xl leading-snug font-bold tracking-tight break-keep sm:text-2xl xl:text-3xl xl:leading-tight">{step.title}</h1>

      {codeTask ? (
        <>
          {/* 코드 쓰는 단계: 할 일 한두 문장 + 보기 · 증상(활동 칸이 이 자리로 옮겨 그린다). 부품과 배선은 앞 단계에서 끝냈으니 뺀다 */}
          <GuideBody text={codeTask} className="mt-3 text-base md:text-md" />
          <div ref={slotRef} className="mt-4 space-y-5" data-testid="guide-slot" />
        </>
      ) : step.type === "mission" ? (
        <Tabs defaultValue="mission" className="mt-4" data-testid="guide-tabs">
          <TabsList className="h-11 w-full group-data-horizontal/tabs:h-11">
            <TabsTrigger value="mission" className="text-base" data-testid="guide-tab-mission"><Target />미션</TabsTrigger>
            <TabsTrigger value="explain" className="text-base" data-testid="guide-tab-explain"><BookOpen />설명</TabsTrigger>
          </TabsList>
          <TabsContent value="mission" className="text-base md:text-md">
            <MissionBrief
              step={step}
              chapterId={chapter.id}
              failedOnce={(input as MissionInput).failedOnce === true}
              teacherMode={teacherMode}
              className="border-primary/30 bg-primary/5"
            />
            {scene}
            {todo}
          </TabsContent>
          <TabsContent value="explain" className="text-base md:text-md">
            {body}
          </TabsContent>
        </Tabs>
      ) : (
        <>
          {step.type === "run" && todo}
          {scene}
          {body}
          {step.type !== "run" && todo}
        </>
      )}

      {/* 실행 결과 (Keyestudio 수업의 "실행 결과"): 코드를 올리면 무엇이 보이는지 */}
      {step.type === "run" && step.expected && (
        <Card size="sm" className="mt-4" data-testid="step-expected">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-md font-semibold group-data-[size=sm]/card:text-md"><CircleCheck className="size-4 text-primary" />이렇게 되면 성공</CardTitle>
          </CardHeader>
          <CardContent>
            <GuideBody text={step.expected} />
          </CardContent>
        </Card>
      )}



      {(step.minutes || done) && (
        <div className="mt-4 flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
          {step.minutes && <span className="flex items-center gap-1"><Clock className="size-3" />{step.minutes}분</span>}
          {done && <span className="flex items-center gap-1 text-primary"><CheckCircle2 className="size-3" />완료함</span>}
        </div>
      )}
    </>
  );
}

/** 코드 쓰는 단계(코드로 다시 쓰기 · 고장 난 코드 고치기)의 짧은 할 일. 다른 단계는 null */
/**
 * 자율 프로젝트의 편집기 단계에서 3D 모형이 돌릴 코드: 편집기에 지금 있는 코드.
 * 저장한 프로그램(편집기가 고칠 때마다 넘겨 준다), 아직 고치지 않았으면 이 단계의 시작 코드(앞 단계에서 바꾼 핀을 이은 것).
 * 편집기가 없는 단계 · 다른 챕터는 undefined (모형이 완성 예시로 움직인다).
 */
function editorCode(chapter: LoadedChapter, step: Step, input: Record<string, unknown>, pinMap: Parameters<typeof carriedStart>[2]): string | undefined {
  if (!isProjectId(chapter.id) || !isEditorStep(step)) return undefined;
  const saved = (input as { program?: { code?: unknown } }).program?.code;
  if (typeof saved === "string") return saved;
  const start = (step.type === "run" || step.type === "mission") && step.code ? chapter.files[step.code] : undefined;
  return carriedStart(start, false, pinMap)?.code ?? start ?? "";
}

function codeTaskText(step: Step): string | null {
  if (step.type === "bughunt") return "고장 난 줄을 찾아 고치고, 무엇이 틀렸는지 적어요.";
  if (step.type === "debug") return "증상을 하나씩 골라 오른쪽에 **왜 이렇게 됐는지** 내 생각을 적어 저장하고, 편집기에서 고쳐 「채점하기」를 눌러요.";
  if (step.type !== "mission" || !step.rewrite) return null;
  return step.rewrite === "blank"
    ? "아래 **보기**를 보고 코드의 점선 빈칸에 직접 써요. 다 쓰면 「채점하기」를 눌러요."
    : "블록 없이 **처음부터** 코드를 써요. 주석의 이름을 그대로 쓰고, 다 쓰면 「채점하기」를 눌러요.";
}

/** 지금 할 일 카드 */
function StepTodo({ todo, done }: { todo: string[]; done: boolean }) {
  return (
    <Card size="sm" className="mt-4" data-testid="step-todo">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-md font-semibold group-data-[size=sm]/card:text-md"><ListChecks className="size-4 text-primary" />지금 할 일</CardTitle>
      </CardHeader>
      <CardContent>
        <ul className="space-y-2">
          {todo.map((t) => (
            <li key={t} className="flex items-start gap-2">
              {/* 체크 표시는 장식: 완료 조건은 유형별 규칙 그대로 */}
              <span
                aria-hidden
                className={cn(
                  "mt-1 flex size-4 shrink-0 items-center justify-center rounded border",
                  done ? "border-primary bg-primary text-primary-foreground" : "border-muted-foreground/40",
                )}
              >
                {done && <Check className="size-3" />}
              </span>
              <GuideBody text={t} className="space-y-0" />
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}
