import { useEffect, useRef, useState } from "react";
import { ArrowRight } from "lucide-react";
import { CODE_FONT_FAMILY, CODE_FONT_SIZE_DEFAULT, CODE_FONT_SIZE_VAR, CODE_LINE_HEIGHT } from "@/host/codeFontSize";
import { highlight } from "./CodeBlanks";
import { judgeInputOf } from "../judgeInput";
import { Cable, CheckCircle2, ChevronDown, Code2, Lock, Save } from "lucide-react";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { HostLink, useHost, withQuery } from "@/host/HostContext";
import { DEBUG_EXPLAIN_PROMPT, filled, judgeIsStale, type DebugInput } from "@/track/completion";
import { judge } from "@/track/judge";
import { judgeCodeOf, type CarriedCode } from "@/track/pinCarry";
import { useSettings } from "../../settings/settings";
import { GuideInline } from "../GuideBody";
import { InGuide } from "../guideSlot";
import { judgeNotes } from "../judgeNotes";
import { unusedSetup } from "@/track/notes";
import { TrackEditor, type TrackEditorHandle } from "../TrackEditor";
import { AiCheck } from "./AiCheck";
import { JudgePanel } from "./JudgePanel";
import { carriedStart, PinCarryNotice } from "./PinCarryNotice";
import type { StepProps } from "./types";
import { useStepInput } from "./useStepInput";

/** 배열의 i 번째만 바꾼 새 배열 (모자란 칸은 fill 로 채운다) */
function setAt<T>(list: readonly T[] | undefined, i: number, value: T, fill: T): T[] {
  const next = [...(list ?? [])];
  while (next.length <= i) next.push(fill);
  next[i] = value;
  return next;
}

/**
 * 디버깅: 증상마다 ① 증상 카드(고장 코드·되묻기) ② "왜 이렇게 됐을까요?" 설명 저장 → 그 전에는 편집기 잠김
 * ③ 고장 코드가 실린 편집기에서 고치고 판정. 모든 증상을 통과하면 완료할 수 있다 (설정 explainGate 면 교사 "설명 확인" 뒤에).
 * 앞 단계에서 바꾼 핀(pinMap)은 증상의 고장 코드에도 이어서 싣고(증상마다 처음 열 때 한 번 정한다), 판정은 거꾸로 표로 원래 핀 번호로 되돌려서.
 */
export function DebugStep({ step, chapter, input, onInput, teacherMode, readOnly, pinMap }: StepProps<"debug">) {
  const { nav } = useHost();
  const d = input as DebugInput;
  const update = useStepInput<DebugInput>(input, onInput);
  const { explainGate } = useSettings();
  const firstOpen = step.symptoms.findIndex((_, i) => d.passed?.[i] !== true);
  const [current, setCurrent] = useState(firstOpen < 0 ? 0 : firstOpen);
  const editor = useRef<TrackEditorHandle>(null);
  const output = useRef("");

  const symptom = step.symptoms[current];
  /** 증상마다 이어 받은 고장 코드 (처음 볼 때 한 번 정한다 — 고친 뒤에도 안내가 그대로 남게) */
  const carriedRef = useRef(new Map<number, CarriedCode | null>());
  if (!carriedRef.current.has(current)) {
    carriedRef.current.set(current, carriedStart(symptom.code, d.programs?.[current] != null, readOnly ? undefined : pinMap));
  }
  const carried = carriedRef.current.get(current) ?? null;
  const [reverted, setReverted] = useState<readonly number[]>([]);
  const symptomCode = carried && !reverted.includes(current) ? carried.code : symptom.code;
  const explanation = d.explanations?.[current] ?? "";
  const saved = d.saved?.[current] === true;
  const passed = d.passed?.[current] === true;
  /** 모든 증상을 고쳤다 → 설명 관문은 이때부터 (단계에 확인 하나) */
  const allPassed = step.symptoms.every((_, i) => d.passed?.[i] === true);

  const onJudge = () => {
    const program = editor.current?.getProgram();
    if (!program) return;
    const rules = [...symptom.rules, ...step.rules];
    // 부딪힘은 증상 코드로 보지 않는다: 증상 코드의 일부러 틀린 번호가 학생의 실제 배선 번호와 같을 수 있다 (Echo 를 14번에 꽂은 학생)
    const judged = pinMap?.size ? { ...program, code: judgeCodeOf(program.code, pinMap) } : program;
    const result = judge(rules, judgeInputOf(judged, output.current), chapter.files);
    // 통과했을 때만 주의를 모은다 (증상 코드는 한두 줄만 고치는 것이라 "바꾸지 않았어요" 는 보지 않는다)
    // 증상 코드는 프로그램의 한 조각이라 처음부터 "준비만 하고 안 쓴" 장치가 있다. 학생이 만든 것이 아니니 처음 코드에도 있던 주의는 뺀다
    const notes = result.pass ? withoutStartNotes(judgeNotes({ program, rules }), symptom.code) : null;
    // 고쳤으면 잠깐 뒤 아직 못 고친 다음 증상으로 넘어간다
    if (result.pass && nextOpen >= 0 && !readOnly) {
      window.clearTimeout(advance.current);
      const from = current;
      advance.current = window.setTimeout(() => {
        setArrived(from);
        goTo(nextOpen);
      }, ADVANCE_DELAY);
    }
    update((cur) => ({
      programs: setAt(cur.programs, current, { code: program.code, blocksJson: program.blocksJson }, null),
      passed: setAt(cur.passed, current, result.pass, false),
      failures: setAt(cur.failures, current, result.failures, null),
      notes: setAt(cur.notes, current, notes, null),
      judgedCodes: setAt(cur.judgedCodes, current, program.code, null),
    }), { attempt: true });
  };

  const top = useRef<HTMLDivElement>(null);
  const nextOpen = step.symptoms.findIndex((_, i) => i !== current && d.passed?.[i] !== true);
  /** 고친 뒤 다음 증상으로 넘어가는 타이머 */
  const advance = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(advance.current), []);
  /** 방금 고치고 넘어온 증상 번호 (넘어온 증상 위에 한 줄 알림) */
  const [arrived, setArrived] = useState<number | null>(null);
  const goTo = (i: number) => {
    window.clearTimeout(advance.current);
    output.current = "";
    setCurrent(i);
    top.current?.scrollIntoView({ block: "start", behavior: "smooth" });
  };

  return (
    <div ref={top} className="flex flex-1 scroll-mt-4 flex-col gap-4">
      {/* 증상 탭 · 증상 카드는 왼쪽 안내 칸으로 (오른쪽은 내 생각 · 편집기만 넓게) */}
      <InGuide>
        <div className="space-y-4" data-testid="debug-symptoms">
          <div className="flex flex-wrap gap-2" role="tablist" aria-label="증상">
            {step.symptoms.map((s, i) => (
              <Button
                key={i}
                role="tab"
                aria-selected={i === current}
                variant={i === current ? "default" : "outline"}
                size="sm"
                onClick={() => { setArrived(null); goTo(i); }}
                title={s.title}
              >
                {d.passed?.[i] && <CheckCircle2 className="size-4" />}증상 {i + 1}{s.focus && <span className="font-normal opacity-80">· {s.focus.label}</span>}
              </Button>
            ))}
          </div>

          {arrived !== null && arrived !== current && (
            <p className="flex items-center gap-1.5 text-sm text-muted-foreground" data-testid="symptom-advanced">
              <CheckCircle2 className="size-4 text-primary" />증상 {arrived + 1}을 고쳤어요. 이어서 증상 {current + 1}을 고쳐요.
            </p>
          )}

          <section className="rounded-lg border p-4" data-testid="symptom-card">
            <h3 className="font-semibold">증상 {current + 1}. {symptom.title}</h3>
            {symptom.focus && (
              // 무엇에 대한 증상인지: 선을 볼지 코드의 어느 줄을 볼지
              <p className="mt-2 flex items-start gap-1.5 rounded-md border border-primary/30 bg-primary/5 px-2.5 py-1.5 text-sm" data-testid="symptom-focus">
                {symptom.focus.where === "wire" ? <Cable className="mt-0.5 size-4 shrink-0 text-primary" /> : <Code2 className="mt-0.5 size-4 shrink-0 text-primary" />}
                <span><span className="font-medium">살펴볼 곳 · {symptom.focus.where === "wire" ? "선" : "코드"}</span> — <GuideInline text={symptom.focus.text} /></span>
              </p>
            )}
            {/* 고장 난 코드: 편집기와 같은 글꼴 · 크기 · 줄 간격 */}
            <pre
              className="mt-2 overflow-x-auto rounded-md border bg-background px-3 py-2"
              style={{ fontFamily: CODE_FONT_FAMILY, fontSize: `var(${CODE_FONT_SIZE_VAR}, ${CODE_FONT_SIZE_DEFAULT}px)`, lineHeight: String(CODE_LINE_HEIGHT), fontVariantLigatures: "none" }}
            >
              {symptomCode.replace(/\n+$/, "").split("\n").map((line, i) => <div key={i}>{highlight(line || " ")}</div>)}
            </pre>
            {/* 되묻기의 `코드` · **굵게** 를 글자 그대로 두지 않고 그린다 */}
            <p className="mt-2 text-sm"><GuideInline text={symptom.question} /></p>
            {teacherMode && symptom.answer && <TeacherAnswer key={current} answer={symptom.answer} broken={symptom.code} />}
          </section>
        </div>
      </InGuide>

      <section className="space-y-2">
        <Label htmlFor={`explain-${current}`} className="text-base md:text-md">{DEBUG_EXPLAIN_PROMPT}</Label>
        <p className="text-sm text-muted-foreground">고치기 전에, 어느 선이나 코드의 어느 줄이 문제 같은지 내 생각을 먼저 적어요.</p>
        <Textarea
          id={`explain-${current}`}
          key={current}
          rows={3}
          value={explanation}
          onChange={(e) => update((cur) => ({ explanations: setAt(cur.explanations, current, e.target.value, "") }))}
          placeholder="예: 코드의 핀 번호가 선을 꽂은 번호와 달라요"
        />
        {!readOnly && (
          <div className="flex items-center gap-3">
            <Button
              variant={saved ? "outline" : "default"}
              disabled={!filled(explanation)}
              onClick={() => update((cur) => ({ saved: setAt(cur.saved, current, true, false) }))}
            >
              <Save className="size-4" />설명 저장
            </Button>
            {saved && <span className="text-sm text-muted-foreground">저장했어요. 이제 아래에서 고쳐 보세요</span>}
          </div>
        )}
        <AiCheck
          key={`ai-${current}`}
          label="질문 3개만 받기"
          questionsOnly
          disabled={!filled(explanation)}
          disabledTitle="내 생각을 먼저 적어 보세요"
          ask={(ai) => ai.debug({ code: symptomCode, symptom: symptom.title, explanation })}
          review={d.ai?.[current]}
          onReview={(ai) => update((cur) => ({ ai: setAt(cur.ai, current, ai, null) }))}
        />
      </section>

      {!saved && !readOnly ? (
        <div className="flex min-h-40 flex-1 flex-col items-center justify-center gap-2 rounded-lg border border-dashed text-sm text-muted-foreground" data-testid="editor-locked">
          <Lock className="size-5" />
          설명을 저장하면 편집기가 열려요
        </div>
      ) : (
        <div className="flex flex-1 flex-col gap-4">
          <JudgePanel
            onJudge={onJudge}
            failures={d.failures?.[current]}
            passed={passed}
            passText={allPassed ? "모든 증상을 고쳤어요. 아래 완료를 누르세요." : nextOpen >= 0 ? `이 증상은 고쳤어요. 곧 증상 ${nextOpen + 1}로 넘어가요.` : "이 증상은 고쳤어요."}
            notes={d.notes?.[current]}
            explainGate={
              explainGate && allPassed
                ? { teacherMode, explained: d.explained === true, onConfirm: () => update(() => ({ explained: true })) }
                : undefined
            }
          />
          {passed && nextOpen >= 0 && !readOnly && (
            <Button variant="outline" className="self-start" onClick={() => goTo(nextOpen)}>
              증상 {nextOpen + 1}로 가기<ArrowRight className="size-4" />
            </Button>
          )}
          {carried && !reverted.includes(current) && (
            <PinCarryNotice
              carried={carried}
              onRevert={() => {
                editor.current?.replaceCode(symptom.code);
                setReverted((r) => [...r, current]);
              }}
            />
          )}
          <TrackEditor
            track={chapter.track}
            fill
            key={current}
            liveSlot={current}
            ref={editor}
            initialCode={d.programs?.[current]?.code ?? carried?.code ?? symptom.code}
            onProgram={(code, blocksJson) => update((cur) => ({
              programs: setAt(cur.programs, current, { code, blocksJson }, null),
              // 판정한 뒤 코드를 바꾸면 그 판정(통과·실패 문장)과 교사 확인은 낡았다
              ...(judgeIsStale(cur.judgedCodes?.[current], code)
                ? {
                    passed: setAt(cur.passed, current, false, false),
                    failures: setAt(cur.failures, current, null, null),
                    notes: setAt(cur.notes, current, null, null),
                    judgedCodes: setAt(cur.judgedCodes, current, null, null),
                    explained: undefined,
                  }
                : {}),
            }))}
            onRunEnd={(_, text) => { output.current = text; }}
          />
        </div>
      )}

      {teacherMode && step.answerCode && (
        <Button asChild variant="outline" size="sm">
          <HostLink to={withQuery(nav.href.lab(), { code: `${chapter.id}/${step.answerCode}` })}>정답 코드 열기 ({step.answerCode})</HostLink>
        </Button>
      )}
    </div>
  );
}

/** 고친 뒤 다음 증상으로 넘어가기까지 (통과 글을 읽을 틈) */
const ADVANCE_DELAY = 1500;

/**
 * 강사 정답 (교사 모드에서만): 무엇을 고치는지 한두 문장 + 고친 코드. 고장 코드에 없던 줄은 왼쪽 선으로 표시.
 * 학생이 볼 수도 있는 화면이라 처음에는 접어 둔다
 */
function TeacherAnswer({ answer, broken }: { answer: { fix: string; code?: string }; broken: string }) {
  const before = new Set(broken.split("\n").map((l) => l.trimEnd()));
  const lines = answer.code?.replace(/\n+$/, "").split("\n");
  return (
    <Collapsible className="mt-3 border-t pt-3" data-testid="teacher-answer">
      <CollapsibleTrigger className="group flex items-center gap-1 text-sm font-medium text-muted-foreground hover:text-foreground">
        <ChevronDown className="size-4 transition-transform group-data-[state=closed]:-rotate-90" />강사 정답
      </CollapsibleTrigger>
      <CollapsibleContent className="mt-2 space-y-2">
        <p className="text-sm"><GuideInline text={answer.fix} /></p>
        {lines ? (
          <pre
            className="overflow-x-auto rounded-md border bg-background py-2"
            style={{ fontFamily: CODE_FONT_FAMILY, fontSize: `var(${CODE_FONT_SIZE_VAR}, ${CODE_FONT_SIZE_DEFAULT}px)`, lineHeight: String(CODE_LINE_HEIGHT), fontVariantLigatures: "none" }}
          >
            {lines.map((line, i) => {
              const changed = !before.has(line.trimEnd());
              return (
                <div key={i} className={cn("border-l-2 px-3", changed ? "border-primary bg-primary/5" : "border-transparent")} data-changed={changed || undefined}>
                  {highlight(line || " ")}
                </div>
              );
            })}
          </pre>
        ) : (
          <p className="text-sm text-muted-foreground">코드는 그대로 두고 선만 고쳐요.</p>
        )}
      </CollapsibleContent>
    </Collapsible>
  );
}

/** 처음 증상 코드에서도 나오던 "준비만 하고 쓰지 않았어요" 주의는 빼고, 학생이 고치며 새로 생긴 주의만 남긴다 */
export function withoutStartNotes(notes: string[], startCode: string): string[] {
  const before = new Set(unusedSetup(startCode));
  return notes.filter((n) => !before.has(n));
}
