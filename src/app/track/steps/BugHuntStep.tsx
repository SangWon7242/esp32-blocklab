import { useRef, useState, type ReactNode } from "react";
import { CheckCircle2, Undo2, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { CODE_FONT_FAMILY, CODE_FONT_SIZE_DEFAULT, CODE_FONT_SIZE_VAR, CODE_LINE_HEIGHT } from "@/host/codeFontSize";
import { cn } from "@/lib/utils";
import { bugHuntDiff, errorMeaning, type BugHuntProblem } from "@/track/bugHunt";
import { filled, judgeIsStale, type BugHuntInput } from "@/track/completion";
import { InGuide } from "../guideSlot";
import { TrackEditor, type TrackEditorHandle } from "../TrackEditor";
import { highlight } from "./CodeBlanks";
import type { StepProps } from "./types";
import { useStepInput } from "./useStepInput";

/*
 * 고장 난 코드 고치기: 증상을 읽고 → 고장 난 줄을 고르고 → 그 자리에서 고친 뒤 → 무엇이 틀렸는지 말한다.
 * 화면은 블록랩 편집기의 한 부분처럼 보이게 한다: 오류는 편집기 아래 「콘솔」과 같은 흰 칸, 코드는 편집기와 같은 줄 간격.
 * 지금 할 일은 코드 칸 위 한 문장으로만 알려 주고, 힌트는 한 개씩 연다 (답을 바로 주지 않는다).
 */

function setAt<T>(old: readonly T[] | undefined, i: number, value: T, fill: T): T[] {
  const next = [...(old ?? [])];
  while (next.length <= i) next.push(fill);
  next[i] = value;
  return next;
}

const codeStyle = {
  fontFamily: CODE_FONT_FAMILY,
  fontSize: `var(${CODE_FONT_SIZE_VAR}, ${CODE_FONT_SIZE_DEFAULT}px)`,
  lineHeight: String(CODE_LINE_HEIGHT),
  fontVariantLigatures: "none",
} as const;

/** 원래는 · 실제로는 + 콘솔에 뜬 오류 */
function Situation({ problem, expected }: { problem: BugHuntProblem; expected: string }) {
  return (
    <section className="space-y-3" data-testid="bughunt-symptom">
      <h3 className="text-lg font-semibold">보드에 올렸더니 이렇게 됐어요</h3>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 break-keep">
        <dt className="text-muted-foreground">원래는</dt>
        <dd className="whitespace-pre-line">{expected}</dd>
        <dt className="text-muted-foreground">실제로는</dt>
        <dd className="font-medium">{problem.symptom}</dd>
      </dl>
      {problem.error && (
        <div className="overflow-hidden rounded-md border bg-background">
          <p className="border-b px-3 py-1.5 text-sm font-medium">콘솔</p>
          <pre className="overflow-x-auto px-3 py-2 text-sm leading-relaxed" style={{ fontFamily: CODE_FONT_FAMILY }}>
            <span className="text-red-700 dark:text-red-400">{`Traceback (most recent call last):\n  File "main.py", line ${problem.errorLine}, in <module>\n${problem.error}`}</span>
          </pre>
          {/* 영어 오류를 쉬운 말로: 낱말마다 뜻 (정답은 말하지 않는다) */}
          <dl className="space-y-2 border-t px-3 py-2.5 text-sm" data-testid="bughunt-error-meaning">
            <dt className="sr-only">오류 글 뜻</dt>
            {errorMeaning(problem.error, problem.errorLine).map(([word, meaning]) => (
              <div key={word} className="break-keep">
                <span className="mr-2 text-red-700 dark:text-red-400" style={{ fontFamily: CODE_FONT_FAMILY }}>{word}</span>
                <span className="text-muted-foreground">{meaning}</span>
              </div>
            ))}
          </dl>
        </div>
      )}
      <p className="text-sm text-muted-foreground">고장 난 곳은 한 군데예요.</p>
    </section>
  );
}

function LineList({ problem, selected, found, wrong, readOnly, onSelect }: {
  problem: BugHuntProblem; selected: number | null | undefined; found: boolean; wrong: number | null; readOnly?: boolean;
  onSelect: (line: number) => void;
}) {
  return (
    <div className="overflow-x-auto bg-background" style={codeStyle}>
      <div className="min-w-max py-1">
        {problem.code.replace(/\n+$/, "").split("\n").map((line, i) => {
          const number = i + 1;
          const isWrong = wrong === number;
          const isFound = found && number === problem.line;
          const isSelected = selected === number && !found && !isWrong;
          return (
            <button
              type="button" key={number} disabled={readOnly || found} aria-pressed={selected === number}
              aria-label={`${number}번 줄: ${line || "빈 줄"}`} data-testid="bughunt-line"
              data-state={isWrong ? "wrong" : isFound ? "found" : undefined}
              onClick={() => onSelect(number)}
              className={cn(
                "flex w-full items-stretch whitespace-pre pr-4 text-left disabled:cursor-default",
                !readOnly && !found && "hover:bg-muted/60 focus-visible:relative focus-visible:z-10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
                isSelected && "bg-sky-100 hover:bg-sky-100 dark:bg-sky-950/60",
                isWrong && "bg-red-50 dark:bg-red-950/40",
                isFound && "bg-emerald-50 dark:bg-emerald-950/40",
              )}
            >
              <span className={cn(
                "sticky left-0 mr-3 w-10 shrink-0 bg-muted/60 pr-2 text-right text-muted-foreground select-none",
                (isSelected || isFound || isWrong) && "font-semibold text-foreground",
              )}>{number}</span>
              <span>{highlight(line || " ")}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

const HINT_NAMES = ["증상 다시 보기", "볼 곳", "수상한 줄", "무엇이 틀렸는지"];

/** 줄을 찾기 전에는 3번(수상한 줄)까지, 찾은 뒤에는 4번까지. 찾은 뒤에는 3번은 건너뛴다 */
function nextHintLevel(level: number, found: boolean) {
  return found && level === 2 ? 4 : level + 1;
}

function Hints({ problem, level, found, readOnly, onOpen }: { problem: BugHuntProblem; level: number; found: boolean; readOnly?: boolean; onOpen: () => void }) {
  const shown = HINT_NAMES.map((name, i) => ({ name, i, text: problem.hints[i] }))
    .filter(({ i }) => (found ? i < level && i !== 2 : i < Math.min(level, 3)));
  const canOpen = found ? level < 4 : level < 3;
  return (
    <section className="space-y-2" aria-label="힌트" data-testid="bughunt-hints">
      <h3 className="font-semibold">힌트</h3>
      {shown.length === 0 && <p className="text-sm text-muted-foreground break-keep">먼저 스스로 찾아보고, 막히면 하나씩 열어요.</p>}
      {shown.length > 0 && (
        <ol className="space-y-2 text-sm">
          {shown.map(({ name, i, text }) => (
            <li key={name} className="break-keep">
              <span className="font-medium">{i + 1}. {name}</span>
              <p className="mt-0.5 text-muted-foreground">{text}</p>
            </li>
          ))}
        </ol>
      )}
      {!readOnly && canOpen && <Button variant="outline" size="sm" onClick={onOpen}>힌트 하나 더 보기</Button>}
      {!readOnly && !found && level >= 3 && <p className="text-xs text-muted-foreground">마지막 힌트는 고장 난 줄을 찾으면 볼 수 있어요.</p>}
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
    <dl className="rounded-md border text-sm">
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
      <div className="@container space-y-8">
        {step.problems.map((p, i) => (
          <section key={i} className="space-y-4">
            <h3 className="font-semibold">문제 {i + 1} / {step.problems.length}</h3>
            <Situation problem={p} expected={step.expected} />
            <div className="overflow-hidden rounded-md border">
              <p className="border-b px-3 py-1.5 text-sm font-medium">main.py <span className="font-normal text-muted-foreground">고장 난 줄은 {p.line}번</span></p>
              <LineList problem={p} selected={data.selected?.[i]} found wrong={null} readOnly onSelect={() => {}} />
            </div>
            <ReviewSummary data={data} index={i} problem={p} />
          </section>
        ))}
      </div>
    );
  }

  const last = current === step.problems.length - 1;
  const judgeText = message || data.judgeMessages?.[current] || "";
  const failShown = judgment === "fail" || (!passed && !!data.judgeMessages?.[current]);
  const wrongPick = !found && !!lineMessage;
  const instruction = passed && explained
    ? (last ? "모든 문제를 해결했어요. 아래 완료를 눌러 주세요." : `문제 ${current + 1}을 해결했어요. 다음 문제로 가요.`)
    : passed ? "고쳤어요. 무엇이 틀렸고 어떻게 고쳤는지 적어요."
      : found ? `${problem.line}번 줄을 고친 뒤 판정을 받아요.`
        : wrongPick ? `${selected}번 줄은 괜찮아요. 다른 줄을 골라 봐요.`
          : selected ? `${selected}번 줄을 골랐어요. 맞으면 「이 줄이에요」를 눌러요.`
            : "증상과 관계있어 보이는 줄을 눌러 골라요.";

  return (
    <div ref={top} className="@container flex flex-1 scroll-mt-4 flex-col gap-6">
      {step.problems.length > 1 && (
        <div role="tablist" aria-label="문제" className="flex gap-1 border-b">
          {step.problems.map((_, i) => {
            const locked = i > 0 && !(data.passed?.[i - 1] && filled(data.explanations?.[i - 1]));
            return (
              <button
                key={i} type="button" role="tab" id={`bughunt-tab-${i}`} aria-controls={`bughunt-panel-${i}`} aria-selected={current === i}
                disabled={locked} onClick={() => changeProblem(i)}
                title={locked ? "앞 문제를 끝내면 열려요" : undefined}
                className={cn(
                  "-mb-px flex items-center gap-1.5 border-b-2 px-3 py-2 text-sm disabled:cursor-not-allowed disabled:opacity-50",
                  current === i ? "border-foreground font-semibold" : "border-transparent text-muted-foreground hover:text-foreground",
                )}
              >
                문제 {i + 1}
                {solvedAt(i) && <CheckCircle2 className="size-4 text-emerald-600" aria-label="해결" />}
              </button>
            );
          })}
        </div>
      )}

      <div role="tabpanel" id={`bughunt-panel-${current}`} aria-labelledby={step.problems.length > 1 ? `bughunt-tab-${current}` : undefined} className="flex flex-1 flex-col gap-6">
        {/* 증상 · 오류 · 힌트는 왼쪽 안내 칸에 (오른쪽은 코드 칸을 크게) */}
        <InGuide>
          <Situation problem={problem} expected={step.expected} />
          <Hints problem={problem} level={hints} found={found} onOpen={() => save((d) => ({ hintLevels: setAt(d.hintLevels, current, nextHintLevel(hints, found), 0) }))} />
        </InGuide>

        <div className="flex flex-1 flex-col">
          <div className="flex min-w-0 flex-1 flex-col gap-3">
            <p className={cn("font-semibold break-keep", wrongPick && "text-destructive", passed && "text-emerald-700 dark:text-emerald-400")} data-testid="bughunt-now">{instruction}</p>
            {!found ? (
              <section className="overflow-hidden rounded-md border" aria-label="고장 난 줄 찾기">
                <p className="border-b px-3 py-1.5 text-sm font-medium">main.py</p>
                <LineList problem={problem} selected={selected} found={false} wrong={wrong} onSelect={(line) => { setWrong(null); setLineMessage(""); save((d) => ({ selected: setAt(d.selected, current, line, null) })); }} />
                <div className="flex flex-wrap items-center gap-3 border-t px-3 py-2">
                  <Button disabled={!selected} onClick={checkLine}>이 줄이에요</Button>
                  <span role="status" className={cn("text-sm break-keep", lineMessage ? "text-destructive" : "text-muted-foreground")}>
                    {lineMessage || (selected ? `고른 줄: ${selected}번` : "")}
                  </span>
                </div>
              </section>
            ) : (
              <section className="flex flex-1 flex-col gap-3" aria-label="고치기">
                {lineMessage && <p role="status" className="text-sm text-emerald-700 dark:text-emerald-400">{lineMessage}</p>}
                <TrackEditor key={current} liveSlot={current} ref={editor} track={chapter.track} codeOnly fill initialCode={data.programs?.[current]?.code ?? problem.code}
                  onCodeInput={saveCode} onProgram={(code) => { if (editor.current?.getProgram().code === code) saveCode(code); }} />
                <div className="flex flex-wrap items-center gap-3">
                  <Button onClick={judge}>판정 받기</Button>
                  <Button variant="outline" onClick={reset}><Undo2 className="size-4" />처음 코드로 되돌리기</Button>
                  <span role="status" className={cn("flex items-center gap-1.5 text-sm break-keep", passed ? "text-emerald-700 dark:text-emerald-400" : "text-destructive")}>
                    {passed ? <><CheckCircle2 className="size-4 shrink-0" />{judgeText || "고장을 고쳤어요!"}</>
                      : failShown ? <><XCircle className="size-4 shrink-0" />{judgeText}</> : null}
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
        </div>
      </div>
    </div>
  );
}

function Explanation({ value, onChange, onNext, nextNumber }: { value: string; onChange: (value: string) => void; onNext: () => void; nextNumber?: number }) {
  const ok = filled(value);
  return (
    <section className="mt-2 space-y-2">
      <Label htmlFor="bughunt-explanation" className="text-base font-semibold">무엇이 틀렸고, 어떻게 고쳤나요?</Label>
      <p className="text-sm text-muted-foreground">몇 번 줄의 무엇이 잘못됐고, 어떻게 고쳤는지 적어요.</p>
      <Textarea id="bughunt-explanation" rows={3} value={value} onChange={(e) => onChange(e.target.value)} placeholder="예: 5번 줄 끝에 :이 빠져서 오류가 났어요. :을 붙였어요" className="text-base" />
      {nextNumber ? (
        <div className="flex flex-wrap items-center gap-3">
          <Button disabled={!ok} onClick={onNext}>문제 {nextNumber}로 가기</Button>
          {!ok && <span className="text-sm text-muted-foreground">설명을 적으면 다음 문제로 갈 수 있어요</span>}
        </div>
      ) : ok && <p className="text-sm text-emerald-700 dark:text-emerald-400">아래 완료 버튼을 눌러 주세요.</p>}
    </section>
  );
}
