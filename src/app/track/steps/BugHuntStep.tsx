import { useRef, useState } from "react";
import { Bug, CheckCircle2, CircleDot, Undo2, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { CODE_FONT_FAMILY, CODE_FONT_SIZE_DEFAULT, CODE_FONT_SIZE_VAR } from "@/host/codeFontSize";
import { cn } from "@/lib/utils";
import { bugHuntDiff, type BugHuntProblem } from "@/track/bugHunt";
import { filled, judgeIsStale, type BugHuntInput } from "@/track/completion";
import { Label } from "@/components/ui/label";
import { TrackEditor, type TrackEditorHandle } from "../TrackEditor";
import { highlight } from "./CodeBlanks";
import type { StepProps } from "./types";
import { useStepInput } from "./useStepInput";

/** 증상을 읽고 → 고장 줄을 찾고 → 고친 뒤 → 무엇이 틀렸는지 설명한다. */
function setAt<T>(old: readonly T[] | undefined, i: number, value: T, fill: T): T[] {
  const next = [...(old ?? [])];
  while (next.length <= i) next.push(fill);
  next[i] = value;
  return next;
}

function Progress({ stage }: { stage: number }) {
  const labels = ["증상 읽기", "고장 난 줄 찾기", "고치기", "무엇이 틀렸는지 말하기"];
  return <ol className="flex flex-wrap gap-2" aria-label="디버깅 단계" data-testid="bughunt-progress">
    {labels.map((label, i) => <li key={label} aria-current={i === stage ? "step" : undefined}
      className={cn("flex items-center gap-1 rounded-full border px-3 py-1 text-sm", i === stage && "border-primary bg-primary/10 font-semibold", i < stage && "text-emerald-700 dark:text-emerald-400")}>
      {i < stage ? <CheckCircle2 className="size-4" /> : <span>{i + 1}.</span>}{label}
    </li>)}
  </ol>;
}

function SymptomCard({ problem, expected }: { problem: BugHuntProblem; expected: string }) {
  return <section className="space-y-3 rounded-lg border p-4" data-testid="bughunt-symptom">
    <h3 className="flex items-center gap-2 font-semibold"><Bug className="size-5" />이 코드를 보드에 올렸더니…</h3>
    <div className="grid gap-2 @lg:grid-cols-2">
      <div className="rounded-md bg-red-50 p-3 text-red-950 dark:bg-red-950/40 dark:text-red-200"><strong>실제로는</strong><p>{problem.symptom}</p></div>
      <div className="rounded-md bg-emerald-50 p-3 text-emerald-950 dark:bg-emerald-950/40 dark:text-emerald-200"><strong>원래는</strong><p className="whitespace-pre-line">{expected}</p></div>
    </div>
    <span className="inline-block rounded-full border px-2 py-1 text-xs">고장 난 곳은 한 군데예요</span>
    {problem.error && <pre className="overflow-x-auto rounded-md bg-slate-950 p-3 text-xs text-slate-100" style={{ fontFamily: CODE_FONT_FAMILY }}>
      {`Traceback (most recent call last):\n  File "main.py", line ${problem.errorLine}, in <module>\n`}<span className="text-red-400">{problem.error}</span>
    </pre>}
  </section>;
}

function LineFinder({ problem, selected, found, wrong, readOnly, onSelect, onCheck }: {
  problem: BugHuntProblem; selected: number | null | undefined; found: boolean; wrong: number | null; readOnly?: boolean;
  onSelect: (line: number) => void; onCheck: () => void;
}) {
  return <section className="space-y-2">
    <h3 className="font-semibold">고장 난 줄 찾기</h3>
    <div className="overflow-x-auto rounded-lg border bg-background" style={{ fontFamily: CODE_FONT_FAMILY, fontSize: `var(${CODE_FONT_SIZE_VAR}, ${CODE_FONT_SIZE_DEFAULT}px)` }}>
      <div className="min-w-max py-2">{problem.code.replace(/\n+$/, "").split("\n").map((line, i) => {
        const number = i + 1;
        return <button type="button" key={number} disabled={readOnly || found} aria-pressed={selected === number}
          aria-label={`${number}번 줄: ${line || "빈 줄"}`} data-testid="bughunt-line" data-state={wrong === number ? "wrong" : found && number === problem.line ? "found" : undefined}
          className={cn("flex min-h-11 w-full items-center whitespace-pre border border-transparent text-left leading-[2.1] hover:bg-muted/60 focus-visible:relative focus-visible:z-10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring", selected === number && "border-primary", wrong === number && "border-red-500 bg-red-50 text-red-950 dark:bg-red-950/40 dark:text-red-200", found && number === problem.line && "bg-emerald-50 text-emerald-950 dark:bg-emerald-950/40 dark:text-emerald-200")}
          onClick={() => onSelect(number)}>
          <span className="sticky left-0 mr-3 flex w-16 shrink-0 items-center justify-end gap-1 border-r bg-muted pr-2 text-muted-foreground">{number}{found && number === problem.line && <CircleDot className="size-4 text-emerald-700 dark:text-emerald-400" aria-label="찾은 고장 줄" />}{wrong === number && <XCircle className="size-4 text-destructive" aria-label="다시 볼 줄" />}</span>
          <span>{highlight(line || " ")}</span>
        </button>;
      })}</div>
    </div>
    {!readOnly && !found && <Button disabled={!selected} onClick={onCheck}>이 줄이에요</Button>}
  </section>;
}

function HintLadder({ problem, level, found, onOpen }: { problem: BugHuntProblem; level: number; found: boolean; onOpen: () => void }) {
  const labels = ["증상 다시 보기", "볼 곳", "수상한 줄", "무엇이 틀렸는지"];
  return <section className="space-y-2"><h3 className="font-semibold">힌트</h3>
    {problem.hints.slice(0, found ? level : Math.min(level, 3)).map((hint, i) => <div key={i} className={cn("rounded-md border bg-muted/50 p-3 text-sm", i === 2 && found && "text-muted-foreground")}>
      <strong>{i + 1}. {labels[i]}</strong><p>{i === 2 && found ? "이미 찾은 줄이에요" : hint}</p>
    </div>)}
    {level < (found ? 4 : 3) && <Button variant="outline" onClick={onOpen}>힌트 보기 ({found && level < 3 ? 4 : level + 1}/4)</Button>}
  </section>;
}

function ReviewSummary({ data, index, problem }: { data: BugHuntInput; index: number; problem: BugHuntProblem }) {
  const rows = [
    ["고른 줄", `${data.selected?.[index] ? `${data.selected[index]}번 줄` : "없음"} (정답 ${problem.line}번 줄)`],
    ["줄 찾기", data.found?.[index] ? "찾았어요" : "아직 찾지 못했어요"],
    ["판정", data.passed?.[index] ? "통과했어요" : "아직 통과하지 못했어요"],
    ["틀린 횟수", `${data.wrongCounts?.[index] ?? 0}회`],
    ["본 힌트 단계", `${data.hintLevels?.[index] ?? 0}단계`],
    ["고친 코드", data.programs?.[index]?.code ?? "없음"],
    ["설명", data.explanations?.[index] || "없음"],
  ];
  return <dl className="text-sm">{rows.map(([label, value]) => <div key={label} className="grid gap-1 border-b p-2 @lg:grid-cols-[8rem_1fr]"><dt className="font-semibold">{label}</dt><dd className={cn("min-w-0 whitespace-pre-wrap break-words", label === "고친 코드" && "overflow-x-auto whitespace-pre font-mono")}>{value}</dd></div>)}</dl>;
}

export function BugHuntStep({ step, chapter, input, onInput, readOnly }: StepProps<"bughunt">) {
  const data = input as BugHuntInput;
  const update = useStepInput<BugHuntInput>(input, onInput);
  const [current, setCurrent] = useState(() => { const i = step.problems.findIndex((_, n) => !(data.found?.[n] && data.passed?.[n] && filled(data.explanations?.[n]))); return i < 0 ? 0 : i; });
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
  const hints = data.hintLevels?.[current] ?? 0;
  const save = (patch: (d: BugHuntInput) => Partial<BugHuntInput>, attempt = false) => update((d) => ({ level: step.level, ...patch(d) }), { attempt });
  const changeProblem = (i: number) => { setCurrent(i); setMessage(""); setLineMessage(""); setWrong(null); setJudgment(null); top.current?.scrollIntoView({ block: "start" }); };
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
  if (readOnly) return <div className="space-y-4">{step.problems.map((p, i) => <section key={i} className="space-y-3"><h3 className="font-semibold">문제 {i + 1} / {step.problems.length}</h3><SymptomCard problem={p} expected={step.expected} /><LineFinder problem={p} selected={data.selected?.[i]} found wrong={null} readOnly onSelect={() => {}} onCheck={() => {}} /><ReviewSummary data={data} index={i} problem={p} /></section>)}</div>;
  return <div ref={top} className="flex flex-1 flex-col gap-4">
    <Progress stage={passed && filled(data.explanations?.[current]) && current === step.problems.length - 1 ? 4 : passed ? 3 : found ? 2 : selected ? 1 : 0} />
    {step.problems.length > 1 && <div role="tablist" aria-label="문제" className="flex flex-wrap gap-2">{step.problems.map((_, i) => <Button key={i} role="tab" id={`bughunt-tab-${i}`} aria-controls={`bughunt-panel-${i}`} aria-selected={current === i} variant={current === i ? "default" : "outline"} disabled={!readOnly && i > 0 && !(data.passed?.[i - 1] && data.explanations?.[i - 1]?.trim())} onClick={() => changeProblem(i)}>문제 {i + 1} / {step.problems.length}</Button>)}</div>}
    <div role="tabpanel" id={`bughunt-panel-${current}`} aria-labelledby={`bughunt-tab-${current}`} className="flex flex-col gap-4">
    <SymptomCard problem={problem} expected={step.expected} />
    <>
      {found ? <details><summary className="cursor-pointer font-semibold">고장 난 {problem.line}번 줄을 찾았어요 (코드 보기)</summary><LineFinder problem={problem} selected={selected} found wrong={null} readOnly onSelect={() => {}} onCheck={() => {}} /></details> : <LineFinder problem={problem} selected={selected} found={found} wrong={wrong} onSelect={(line) => { setWrong(null); save((d) => ({ selected: setAt(d.selected, current, line, null) })); }} onCheck={checkLine} />}
      <div role="status">{lineMessage}</div>
      <HintLadder problem={problem} level={hints} found={found} onOpen={() => save((d) => ({ hintLevels: setAt(d.hintLevels, current, found && hints < 3 ? 4 : hints + 1, 0) }))} />
      {found && <section className="flex flex-1 flex-col gap-3"><h3 className="font-semibold">고치기</h3>
        <TrackEditor key={current} ref={editor} track={chapter.track} codeOnly fill initialCode={data.programs?.[current]?.code ?? problem.code}
          onCodeInput={saveCode} onProgram={(code) => { if (editor.current?.getProgram().code === code) saveCode(code); }} />
        <div role="status" className={cn("text-sm", (message || data.judgeMessages?.[current] || passed) && "rounded-lg border p-3", passed && "border-emerald-400 bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200", (judgment === "fail" || (!passed && data.judgeMessages?.[current])) && "border-red-400 bg-red-50 text-red-800 dark:bg-red-950/40 dark:text-red-200")}>{message || data.judgeMessages?.[current] || (passed ? "고장을 고쳤어요!" : "")}</div>
        <div className="flex flex-wrap gap-2"><Button onClick={judge}>판정 받기</Button><Button variant="outline" onClick={() => { editor.current?.replaceCode(problem.code); setMessage(""); setJudgment(null); save((d) => ({ programs: setAt(d.programs, current, { code: problem.code }, null), passed: setAt(d.passed, current, false, false), judgedCodes: setAt(d.judgedCodes, current, null, null), judgeMessages: setAt(d.judgeMessages, current, null, null) })); }}><Undo2 className="size-4" />처음 코드로 되돌리기</Button></div>
        {passed && <Explanation value={data.explanations?.[current] ?? ""} onChange={(value) => save((d) => ({ explanations: setAt(d.explanations, current, value, "") }))} nextNumber={current + 1 < step.problems.length ? current + 2 : undefined} onNext={() => changeProblem(current + 1)} />}
      </section>}
    </>
    </div>
  </div>;
}

function Explanation({ value, onChange, onNext, nextNumber }: { value: string; onChange: (value: string) => void; onNext: () => void; nextNumber?: number }) {
  return <div className="space-y-2"><Label htmlFor="bughunt-explanation">무엇이 틀렸고, 어떻게 고쳤나요?</Label>
    <Textarea id="bughunt-explanation" value={value} onChange={(e) => onChange(e.target.value)} placeholder="예: 5번 줄 끝에 :이 빠져서 오류가 났어요. :을 붙였어요" />
    {nextNumber ? <><Button disabled={!filled(value)} onClick={onNext}>문제 {nextNumber}로 가기</Button>{!filled(value) && <p className="text-sm text-muted-foreground">설명을 적으면 다음 문제로 갈 수 있어요</p>}</> : filled(value) && <p className="text-sm">아래 완료 버튼을 눌러 주세요.</p>}
  </div>;
}
