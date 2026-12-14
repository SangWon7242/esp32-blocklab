import { useRef, useState, type ReactNode } from "react";
import {
  ArrowRight, Bug, Check, CheckCircle2, CircleAlert, CircleCheck, CircleDot, FileCode2, Info, Lightbulb, Lock,
  MousePointerClick, PartyPopper, PenLine, Terminal, Undo2, Wrench, XCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { CODE_FONT_FAMILY, CODE_FONT_SIZE_DEFAULT, CODE_FONT_SIZE_VAR } from "@/host/codeFontSize";
import { cn } from "@/lib/utils";
import { bugHuntDiff, type BugHuntProblem } from "@/track/bugHunt";
import { filled, judgeIsStale, type BugHuntInput } from "@/track/completion";
import { TrackEditor, type TrackEditorHandle } from "../TrackEditor";
import { highlight } from "./CodeBlanks";
import type { StepProps } from "./types";
import { useStepInput } from "./useStepInput";

/*
 * 고장 난 코드 고치기: 증상을 읽고 → 고장 난 줄을 고르고 → 그 자리에서 고친 뒤 → 무엇이 틀렸는지 말한다.
 * 화면은 늘 「지금 할 일」 한 가지만 크게 보이고, 코드 칸은 하나(줄 고르기 → 같은 자리에서 고치기 편집기)다.
 * 힌트는 옆 칸의 사다리로, 한 칸씩만 열린다 (답을 바로 주지 않는다).
 */

function setAt<T>(old: readonly T[] | undefined, i: number, value: T, fill: T): T[] {
  const next = [...(old ?? [])];
  while (next.length <= i) next.push(fill);
  next[i] = value;
  return next;
}

const STAGES = ["증상 읽기", "고장 난 줄 찾기", "고치기", "무엇이 틀렸는지 말하기"];
const codeStyle = { fontFamily: CODE_FONT_FAMILY, fontSize: `var(${CODE_FONT_SIZE_VAR}, ${CODE_FONT_SIZE_DEFAULT}px)`, fontVariantLigatures: "none" } as const;

/** 이어진 단계 표시: 지난 단계는 체크, 지금 단계는 진한 원 */
function Stepper({ stage }: { stage: number }) {
  return (
    <ol className="flex min-w-0 flex-1 items-center" aria-label="디버깅 단계" data-testid="bughunt-progress">
      {STAGES.map((label, i) => {
        const done = i < stage;
        const now = i === stage;
        return (
          <li key={label} aria-current={now ? "step" : undefined} className={cn("flex min-w-0 items-center", i < STAGES.length - 1 && "flex-1")}>
            <span className="flex min-w-0 items-center gap-2">
              <span className={cn(
                "flex size-7 shrink-0 items-center justify-center rounded-full border-2 text-sm font-semibold",
                done ? "border-emerald-500 bg-emerald-500 text-white"
                  : now ? "border-primary bg-primary text-primary-foreground"
                    : "border-muted-foreground/30 text-muted-foreground",
              )}>
                {done ? <Check className="size-4" aria-label="마침" /> : i + 1}
              </span>
              <span className={cn("text-sm whitespace-nowrap", now ? "font-semibold" : cn("hidden @3xl:inline", done ? "text-emerald-700 dark:text-emerald-400" : "text-muted-foreground"))}>{label}</span>
            </span>
            {i < STAGES.length - 1 && <span aria-hidden="true" className={cn("mx-2 h-0.5 min-w-4 flex-1 rounded-full", done ? "bg-emerald-500" : "bg-border")} />}
          </li>
        );
      })}
    </ol>
  );
}

/** 사건 카드: 원래 기대한 동작 ↔ 실제로 일어난 일, 그리고 쉘에 뜬 오류 */
function CaseCard({ problem, expected }: { problem: BugHuntProblem; expected: string }) {
  return (
    <section className="overflow-hidden rounded-xl border bg-card shadow-xs" data-testid="bughunt-symptom">
      <header className="flex items-center gap-3 border-b bg-muted/40 px-4 py-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-300"><Bug className="size-5" /></span>
        <div className="min-w-0">
          <p className="text-xs font-medium text-muted-foreground">사건 카드</p>
          <h3 className="font-semibold">이 코드를 보드에 올렸더니…</h3>
        </div>
      </header>
      <div className="grid gap-3 p-4 @xl:grid-cols-2">
        <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-3 dark:border-emerald-900 dark:bg-emerald-950/30">
          <p className="flex items-center gap-1.5 text-sm font-semibold text-emerald-800 dark:text-emerald-300"><CircleCheck className="size-4" />원래는</p>
          <p className="mt-1 whitespace-pre-line break-keep text-emerald-950 dark:text-emerald-100">{expected}</p>
        </div>
        <div className="rounded-lg border border-red-200 bg-red-50/70 p-3 dark:border-red-900 dark:bg-red-950/30">
          <p className="flex items-center gap-1.5 text-sm font-semibold text-red-800 dark:text-red-300"><CircleAlert className="size-4" />실제로는</p>
          <p className="mt-1 break-keep text-red-950 dark:text-red-100">{problem.symptom}</p>
        </div>
      </div>
      {problem.error && (
        <div className="mx-4 mb-4 overflow-hidden rounded-lg border border-slate-800 bg-slate-950">
          <p className="flex items-center gap-1.5 border-b border-slate-800 px-3 py-1.5 text-xs text-slate-400"><Terminal className="size-3.5" />쉘에 뜬 오류</p>
          <pre className="overflow-x-auto p-3 text-sm leading-relaxed text-slate-100" style={{ fontFamily: CODE_FONT_FAMILY }}>
            {`Traceback (most recent call last):\n  File "main.py", line ${problem.errorLine}, in <module>\n`}<span className="text-red-400">{problem.error}</span>
          </pre>
        </div>
      )}
      <p className="flex items-center gap-1.5 border-t px-4 py-2.5 text-sm text-muted-foreground"><Info className="size-4 shrink-0" />고장 난 곳은 딱 한 군데예요. 바로 고치지 말고 줄부터 찾아요.</p>
    </section>
  );
}

/** 지금 할 일: 한 번에 하나만 크게 */
function NowCallout({ icon, tone = "primary", children }: { icon: ReactNode; tone?: "primary" | "success"; children: ReactNode }) {
  return (
    <div className={cn(
      "flex items-start gap-3 rounded-xl border-l-4 px-4 py-3",
      tone === "success" ? "border-emerald-500 bg-emerald-50 text-emerald-950 dark:bg-emerald-950/40 dark:text-emerald-100" : "border-blue-500 bg-blue-50/70 dark:bg-blue-950/30",
    )} data-testid="bughunt-now">
      <span className={cn("mt-0.5 shrink-0", tone === "success" ? "text-emerald-600 dark:text-emerald-400" : "text-blue-600 dark:text-blue-400")}>{icon}</span>
      <div className="min-w-0 break-keep"><p className="text-xs font-semibold text-muted-foreground">이번에 할 일</p><p className="font-semibold">{children}</p></div>
    </div>
  );
}

/** 코드 칸 머리: 파일 이름 탭 + 오른쪽 안내 */
function PanelHeader({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-b bg-muted/40 px-3 py-2">
      <span className="flex items-center gap-1.5 text-sm font-medium"><FileCode2 className="size-4 text-muted-foreground" />{children}</span>
      {right}
    </div>
  );
}

function LineList({ problem, selected, found, wrong, readOnly, onSelect }: {
  problem: BugHuntProblem; selected: number | null | undefined; found: boolean; wrong: number | null; readOnly?: boolean;
  onSelect: (line: number) => void;
}) {
  return (
    <div className="overflow-x-auto bg-background" style={codeStyle}>
      <div className="min-w-max py-1.5">
        {problem.code.replace(/\n+$/, "").split("\n").map((line, i) => {
          const number = i + 1;
          const isSelected = selected === number && !found;
          const isWrong = wrong === number;
          const isFound = found && number === problem.line;
          return (
            <button
              type="button" key={number} disabled={readOnly || found} aria-pressed={selected === number}
              aria-label={`${number}번 줄: ${line || "빈 줄"}`} data-testid="bughunt-line"
              data-state={isWrong ? "wrong" : isFound ? "found" : undefined}
              onClick={() => onSelect(number)}
              className={cn(
                "group flex min-h-10 w-full items-center whitespace-pre border-l-4 border-transparent pr-4 text-left leading-[2.1] transition-colors disabled:cursor-default",
                !readOnly && !found && "hover:bg-muted/70 focus-visible:relative focus-visible:z-10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
                isSelected && "border-blue-500 bg-blue-50 dark:bg-blue-950/40",
                isWrong && "animate-[bughunt-shake_0.3s] border-red-500 bg-red-50 dark:bg-red-950/40",
                isFound && "border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40",
              )}
            >
              <span className="sticky left-0 mr-3 flex w-12 shrink-0 items-center justify-end self-stretch border-r bg-muted/60 pr-2.5 text-muted-foreground select-none">{number}</span>
              <span className="flex-1">{highlight(line || " ")}</span>
              {isSelected && !isWrong && <span className="ml-4 rounded-full bg-blue-600 px-2 py-0.5 font-sans text-xs font-semibold text-white">고른 줄</span>}
              {isWrong && <XCircle className="ml-4 size-4 shrink-0 text-destructive" aria-label="다시 볼 줄" />}
              {isFound && <CircleDot className="ml-4 size-4 shrink-0 text-emerald-600 dark:text-emerald-400" aria-label="찾은 고장 줄" />}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/**
 * 힌트 사다리: 한 칸씩. 줄을 찾기 전에는 3칸(수상한 줄)까지, 찾은 뒤에는 4칸(무엇이 틀렸는지)까지.
 * 줄을 찾은 뒤에는 3칸 「수상한 줄」은 이미 찾았으니 열린 것으로 보고 건너뛴다.
 */
function nextHintLevel(level: number, found: boolean) {
  return found && level === 2 ? 4 : level + 1;
}

function HintLadder({ problem, level, found, readOnly, onOpen }: { problem: BugHuntProblem; level: number; found: boolean; readOnly?: boolean; onOpen: () => void }) {
  const labels = ["증상 다시 보기", "볼 곳", "수상한 줄", "무엇이 틀렸는지"];
  const isOpen = (i: number) => (found && i === 2) || i < (found ? level : Math.min(level, 3));
  const limit = found ? 4 : 3;
  const nextIndex = labels.findIndex((_, i) => !isOpen(i));
  const openCount = labels.filter((_, i) => isOpen(i)).length;
  return (
    <section className="rounded-xl border bg-card" aria-label="힌트" data-testid="bughunt-hints">
      <header className="flex items-center gap-2 border-b px-4 py-3">
        <Lightbulb className="size-4 text-amber-500" />
        <h3 className="font-semibold">막히면 힌트</h3>
        <span className="ml-auto text-xs text-muted-foreground">{openCount} / 4</span>
      </header>
      <ol className="space-y-2 p-3">
        {labels.map((label, i) => {
          const open = isOpen(i);
          const next = !open && i === nextIndex && i < limit;
          const skipped = found && i === 2;
          return (
            <li key={label} className={cn("rounded-lg border p-3 text-sm", open ? (skipped ? "bg-muted/30" : "border-amber-200 bg-amber-50/70 dark:border-amber-900 dark:bg-amber-950/30") : "border-dashed bg-muted/30")}>
              <p className={cn("flex items-center gap-2 font-semibold", (!open || skipped) && "text-muted-foreground")}>
                <span className={cn("flex size-5 shrink-0 items-center justify-center rounded-full text-xs", open && !skipped ? "bg-amber-500 text-white" : "bg-muted text-muted-foreground")}>{skipped ? <Check className="size-3" /> : i + 1}</span>
                {label}
                {!open && !next && <Lock className="ml-auto size-3.5" aria-label="잠김" />}
              </p>
              {open && <p className={cn("mt-1.5 break-keep", skipped && "text-muted-foreground")}>{skipped ? "이미 찾은 줄이에요" : problem.hints[i]}</p>}
              {next && !readOnly && <Button variant="outline" size="sm" className="mt-2 w-full" onClick={onOpen}>힌트 {i + 1} 열기</Button>}
              {!open && !next && i === 3 && !found && <p className="mt-1 text-xs text-muted-foreground">고장 난 줄을 찾으면 열려요</p>}
            </li>
          );
        })}
      </ol>
      <p className="border-t px-4 py-2.5 text-xs text-muted-foreground break-keep">힌트는 한 칸씩 열려요. 먼저 스스로 생각해 본 뒤에 열어요.</p>
    </section>
  );
}

function ReviewSummary({ data, index, problem }: { data: BugHuntInput; index: number; problem: BugHuntProblem }) {
  const rows: [string, ReactNode][] = [
    ["고른 줄", `${data.selected?.[index] ? `${data.selected[index]}번 줄` : "없음"} (정답 ${problem.line}번 줄)`],
    ["줄 찾기", data.found?.[index] ? "찾았어요" : "아직 찾지 못했어요"],
    ["판정", data.passed?.[index] ? "통과했어요" : "아직 통과하지 못했어요"],
    ["틀린 횟수", `${data.wrongCounts?.[index] ?? 0}회`],
    ["본 힌트 단계", `${data.hintLevels?.[index] ?? 0}단계`],
    ["고친 코드", data.programs?.[index]?.code ?? "없음"],
    ["설명", data.explanations?.[index] || "없음"],
  ];
  return (
    <dl className="overflow-hidden rounded-xl border text-sm">
      {rows.map(([label, value]) => (
        <div key={label} className="grid gap-1 border-b p-2.5 last:border-b-0 @lg:grid-cols-[8rem_1fr]">
          <dt className="font-semibold">{label}</dt>
          <dd className={cn("min-w-0 whitespace-pre-wrap break-words", label === "고친 코드" && "overflow-x-auto whitespace-pre")} style={label === "고친 코드" ? { fontFamily: CODE_FONT_FAMILY } : undefined}>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function BugHuntStep({ step, chapter, input, onInput, readOnly }: StepProps<"bughunt">) {
  const data = input as BugHuntInput;
  const update = useStepInput<BugHuntInput>(input, onInput);
  const solvedAt = (n: number) => !!(data.found?.[n] && data.passed?.[n] && filled(data.explanations?.[n]));
  const [current, setCurrent] = useState(() => { const i = step.problems.findIndex((_, n) => !solvedAt(n)); return i < 0 ? 0 : i; });
  const top = useRef<HTMLDivElement>(null);
  const [message, setMessage] = useState("");
  const [lineMessage, setLineMessage] = useState("");
  const [wrong, setWrong] = useState<number | null>(null);
  const [judgment, setJudgment] = useState<"pass" | "fail" | null>(null);
  const editor = useRef<TrackEditorHandle>(null);
  const problem = step.problems[current];
  const selected = data.selected?.[current];
  const found = data.found?.[current] === true;
  const passed = data.passed?.[current] === true;
  const explained = filled(data.explanations?.[current]);
  const hints = data.hintLevels?.[current] ?? 0;
  const save = (patch: (d: BugHuntInput) => Partial<BugHuntInput>, attempt = false) => update((d) => ({ level: step.level, ...patch(d) }), { attempt });
  const changeProblem = (i: number) => { setCurrent(i); setMessage(""); setLineMessage(""); setWrong(null); setJudgment(null); top.current?.scrollIntoView({ block: "start", behavior: "smooth" }); };
  const judge = () => {
    const code = editor.current?.getProgram().code ?? data.programs?.[current]?.code ?? problem.code;
    const diff = bugHuntDiff(code, chapter.files[step.targetCode]);
    const success = diff === null;
    setJudgment(success ? "pass" : "fail");
    const result = success ? "고장을 고쳤어요!" : code === problem.code ? "아직 아무것도 바꾸지 않았어요. 먼저 고장 난 줄을 고쳐요." : `아직 고장이 남았어요. ${diff}번 줄 근처를 다시 봐요.`;
    setMessage(result);
    save((d) => ({ programs: setAt(d.programs, current, { code }, null), passed: setAt(d.passed, current, success, false), judgedCodes: setAt(d.judgedCodes, current, code, null), judgeMessages: setAt(d.judgeMessages, current, result, null) }), true);
  };
  const checkLine = () => {
    const correct = selected === problem.line;
    save((d) => ({ found: setAt(d.found, current, correct, false), wrongCounts: setAt(d.wrongCounts, current, (d.wrongCounts?.[current] ?? 0) + (correct ? 0 : 1), 0) }), true);
    setLineMessage(correct ? "고장 난 줄을 찾았어요. 이제 고쳐 보세요." : "그 줄은 괜찮아요. 증상과 관계있는 줄을 다시 찾아봐요.");
    if (!correct && selected) { setWrong(selected); window.setTimeout(() => setWrong(null), 2000); }
  };
  const saveCode = (code: string) => {
    setJudgment(null); setMessage("");
    save((d) => ({ programs: setAt(d.programs, current, { code }, null), ...(judgeIsStale(d.judgedCodes?.[current], code) ? { passed: setAt(d.passed, current, false, false), judgedCodes: setAt(d.judgedCodes, current, null, null), judgeMessages: setAt(d.judgeMessages, current, null, null) } : {}) }));
  };
  const reset = () => {
    editor.current?.replaceCode(problem.code);
    setMessage(""); setJudgment(null);
    save((d) => ({ programs: setAt(d.programs, current, { code: problem.code }, null), passed: setAt(d.passed, current, false, false), judgedCodes: setAt(d.judgedCodes, current, null, null), judgeMessages: setAt(d.judgeMessages, current, null, null) }));
  };

  if (readOnly) {
    return (
      <div className="@container space-y-6">
        {step.problems.map((p, i) => (
          <section key={i} className="space-y-3">
            <h3 className="font-semibold">문제 {i + 1} / {step.problems.length}</h3>
            <CaseCard problem={p} expected={step.expected} />
            <div className="overflow-hidden rounded-xl border"><PanelHeader>main.py · 고장 난 줄 {p.line}번</PanelHeader><LineList problem={p} selected={data.selected?.[i]} found wrong={null} readOnly onSelect={() => {}} /></div>
            <ReviewSummary data={data} index={i} problem={p} />
          </section>
        ))}
      </div>
    );
  }

  const last = current === step.problems.length - 1;
  const stage = passed && explained ? 4 : passed ? 3 : found ? 2 : selected ? 1 : 0;
  const judgeText = message || data.judgeMessages?.[current] || "";
  const failShown = judgment === "fail" || (!passed && !!data.judgeMessages?.[current]);

  const now = stage === 4
    ? <NowCallout tone="success" icon={<PartyPopper className="size-5" />}>{last ? "모든 문제를 해결했어요. 아래 완료 버튼을 눌러 주세요." : `문제 ${current + 1}을 해결했어요. 다음 문제로 가요.`}</NowCallout>
    : stage === 3 ? <NowCallout tone="success" icon={<PenLine className="size-5" />}>고장을 고쳤어요! 무엇이 틀렸고 어떻게 고쳤는지 한두 문장으로 적어요.</NowCallout>
      : stage === 2 ? <NowCallout icon={<Wrench className="size-5" />}>{problem.line}번 줄을 고친 뒤 「판정 받기」를 눌러요.</NowCallout>
        : stage === 1 && lineMessage ? <NowCallout icon={<MousePointerClick className="size-5" />}>{selected}번 줄은 괜찮아요. 증상과 관계있는 다른 줄을 골라 봐요.</NowCallout>
        : stage === 1 ? <NowCallout icon={<MousePointerClick className="size-5" />}>{selected}번 줄을 골랐어요. 이 줄이 맞다면 「이 줄이에요」를 눌러요.</NowCallout>
          : <NowCallout icon={<MousePointerClick className="size-5" />}>증상을 읽고, 고장 난 것 같은 줄을 코드에서 눌러 골라요.</NowCallout>;

  return (
    <div ref={top} className="@container flex flex-1 scroll-mt-4 flex-col gap-4">
      <style>{"@keyframes bughunt-shake{0%,100%{transform:translateX(0)}25%{transform:translateX(-4px)}75%{transform:translateX(4px)}}"}</style>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <Stepper stage={stage} />
        {step.problems.length > 1 && (
          <div role="tablist" aria-label="문제" className="inline-flex shrink-0 rounded-lg border bg-muted/50 p-1">
            {step.problems.map((_, i) => {
              const locked = i > 0 && !(data.passed?.[i - 1] && filled(data.explanations?.[i - 1]));
              return (
                <button
                  key={i} type="button" role="tab" id={`bughunt-tab-${i}`} aria-controls={`bughunt-panel-${i}`} aria-selected={current === i}
                  disabled={locked} onClick={() => changeProblem(i)}
                  className={cn(
                    "flex min-h-9 items-center gap-1.5 rounded-md px-3 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50",
                    current === i ? "bg-background shadow-xs" : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {solvedAt(i) ? <CheckCircle2 className="size-4 text-emerald-600" aria-label="해결" /> : locked ? <Lock className="size-3.5" aria-label="잠김" /> : null}
                  문제 {i + 1} / {step.problems.length}
                </button>
              );
            })}
          </div>
        )}
      </div>

      <div role="tabpanel" id={`bughunt-panel-${current}`} aria-labelledby={step.problems.length > 1 ? `bughunt-tab-${current}` : undefined} className="flex flex-1 flex-col gap-4">
        <CaseCard problem={problem} expected={step.expected} />
        {now}

        <div className="grid flex-1 items-start gap-4 @3xl:grid-cols-[minmax(0,1fr)_16rem]">
          <div className="flex min-w-0 flex-col gap-4">
            {!found ? (
              <section className="overflow-hidden rounded-xl border bg-card shadow-xs" aria-label="고장 난 줄 찾기">
                <PanelHeader right={<span className="text-xs text-muted-foreground">줄을 눌러 골라요</span>}>main.py · 고장 난 줄 찾기</PanelHeader>
                <LineList problem={problem} selected={selected} found={false} wrong={wrong} onSelect={(line) => { setWrong(null); setLineMessage(""); save((d) => ({ selected: setAt(d.selected, current, line, null) })); }} />
                <div className="sticky bottom-0 flex flex-wrap items-center gap-3 border-t bg-card/95 px-3 py-2.5 backdrop-blur">
                  <Button disabled={!selected} onClick={checkLine}><CircleDot className="size-4" />이 줄이에요</Button>
                  <span role="status" className={cn("text-sm break-keep", lineMessage ? "flex items-center gap-1.5 font-medium text-destructive" : "text-muted-foreground")}>
                    {lineMessage ? <><XCircle className="size-4 shrink-0" />{lineMessage}</> : selected ? `고른 줄: ${selected}번` : "아직 고른 줄이 없어요"}
                  </span>
                </div>
              </section>
            ) : (
              <section className="flex flex-1 flex-col overflow-hidden rounded-xl border bg-card shadow-xs" aria-label="고치기">
                <PanelHeader right={<span className="flex items-center gap-1.5 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"><CircleDot className="size-3.5" />고장 난 줄 {problem.line}번</span>}>main.py · 고치기</PanelHeader>
                {lineMessage && <p role="status" className="flex items-center gap-1.5 border-b bg-emerald-50 px-3 py-2 text-sm font-medium text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200"><CheckCircle2 className="size-4 shrink-0" />{lineMessage}</p>}
                <div className="flex flex-1 flex-col p-2">
                  <TrackEditor key={current} ref={editor} track={chapter.track} codeOnly fill initialCode={data.programs?.[current]?.code ?? problem.code}
                    onCodeInput={saveCode} onProgram={(code) => { if (editor.current?.getProgram().code === code) saveCode(code); }} />
                </div>
                <div className="flex flex-wrap items-center gap-3 border-t bg-muted/30 px-3 py-2.5">
                  <Button onClick={judge}><Check className="size-4" />판정 받기</Button>
                  <Button variant="ghost" onClick={reset}><Undo2 className="size-4" />처음 코드로 되돌리기</Button>
                  <span role="status" className={cn("text-sm font-medium break-keep", passed ? "text-emerald-700 dark:text-emerald-400" : failShown ? "text-destructive" : "text-muted-foreground")}>
                    {passed ? <span className="flex items-center gap-1.5"><CheckCircle2 className="size-4 shrink-0" />{judgeText || "고장을 고쳤어요!"}</span>
                      : failShown ? <span className="flex items-center gap-1.5"><XCircle className="size-4 shrink-0" />{judgeText}</span>
                        : "고친 뒤 판정을 받아요"}
                  </span>
                </div>
              </section>
            )}
            {passed && (
              <Explanation
                value={data.explanations?.[current] ?? ""}
                onChange={(value) => save((d) => ({ explanations: setAt(d.explanations, current, value, "") }))}
                nextNumber={!last ? current + 2 : undefined}
                onNext={() => changeProblem(current + 1)}
              />
            )}
          </div>
          <div className="@3xl:sticky @3xl:top-4">
            <HintLadder problem={problem} level={hints} found={found} onOpen={() => save((d) => ({ hintLevels: setAt(d.hintLevels, current, nextHintLevel(hints, found), 0) }))} />
          </div>
        </div>
      </div>
    </div>
  );
}

/** 설명: 「어느 줄 · 무엇이 잘못 · 어떻게 고침」 세 가지를 담아 쓰게 돕는다 */
function Explanation({ value, onChange, onNext, nextNumber }: { value: string; onChange: (value: string) => void; onNext: () => void; nextNumber?: number }) {
  const ok = filled(value);
  return (
    <section className="space-y-3 rounded-xl border bg-card p-4 shadow-xs">
      <Label htmlFor="bughunt-explanation" className="text-base font-semibold">무엇이 틀렸고, 어떻게 고쳤나요?</Label>
      <ul className="flex flex-wrap gap-2 text-xs" aria-label="이렇게 써 보세요">
        {["몇 번 줄이었나요?", "무엇이 잘못됐나요?", "어떻게 고쳤나요?"].map((q, i) => (
          <li key={q} className="flex items-center gap-1.5 rounded-full border bg-muted/40 px-2.5 py-1"><span className="font-semibold text-primary">{i + 1}</span>{q}</li>
        ))}
      </ul>
      <Textarea id="bughunt-explanation" rows={3} value={value} onChange={(e) => onChange(e.target.value)} placeholder="예: 5번 줄 끝에 :이 빠져서 오류가 났어요. :을 붙였어요" className="text-base" />
      {nextNumber ? (
        <div className="flex flex-wrap items-center gap-3">
          <Button disabled={!ok} onClick={onNext}>문제 {nextNumber}로 가기<ArrowRight className="size-4" /></Button>
          {!ok && <p className="text-sm text-muted-foreground">설명을 적으면 다음 문제로 갈 수 있어요</p>}
        </div>
      ) : ok && <p className="flex items-center gap-1.5 text-sm font-medium text-emerald-700 dark:text-emerald-400"><CheckCircle2 className="size-4" />아래 완료 버튼을 눌러 주세요.</p>}
    </section>
  );
}
