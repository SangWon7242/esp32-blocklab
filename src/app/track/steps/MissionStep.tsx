import { useMemo, useRef, useState } from "react";
import { judgeInputOf } from "../judgeInput";
import { Lightbulb } from "lucide-react";
import { Button } from "@/components/ui/button";
import { HostLink, useHost, withQuery } from "@/host/HostContext";
import { cn } from "@/lib/utils";
import { onEditedProgram, type MissionInput } from "@/track/completion";
import { judge } from "@/track/judge";
import { applyPinMap, judgeCodeOf, missionJudgeMap } from "@/track/pinCarry";
import { useSettings } from "../../settings/settings";
import { GuideBody } from "../GuideBody";
import { judgeNotes } from "../judgeNotes";
import { TrackEditor, type TrackEditorHandle } from "../TrackEditor";
import { VisionPanel } from "../../vision/VisionPanel";
import { JudgePanel } from "./JudgePanel";
import { PinCarryNotice, useCarriedStart } from "./PinCarryNotice";
import type { StepProps } from "./types";
import { useStepInput } from "./useStepInput";
import { BlankChoices } from "./BlankChoices";
import { blankLines } from "@/lint/blanks";
import { blankChoices, planBlankFill, usedChoices } from "@/track/rewrite";

type MissionStepDef = StepProps<"mission">["step"];

/**
 * 미션 지시문 · 힌트(판정에 한 번 실패한 뒤) · 교사용 정답 코드 링크.
 * 안내 칸의 「미션」 탭에 보이고, 안내 칸을 접으면 활동 칸 위에 보인다 (편집기 자리를 넓히려고 한 곳에만 둔다)
 */
export function MissionBrief({ step, chapterId, failedOnce, teacherMode, className }: {
  step: MissionStepDef;
  chapterId: string;
  failedOnce: boolean;
  teacherMode: boolean;
  className?: string;
}) {
  const { nav } = useHost();
  return (
    <section className={cn("rounded-lg border p-4", className)} data-testid="mission-brief">
      <h3 className="font-semibold">미션</h3>
      {/* 가벼운 markdown: 시간·숫자를 **굵게**, 조건을 - 목록으로 나눠 적을 수 있다 */}
      <GuideBody text={step.instructions} className="mt-1" />
      {step.hint && failedOnce && (
        <p className="mt-2 flex items-start gap-1 text-sm text-muted-foreground" data-testid="mission-hint">
          <Lightbulb className="mt-0.5 size-4 shrink-0" />힌트: {step.hint}
        </p>
      )}
      {teacherMode && step.answerCode && (
        // 정답이 여러 꼴이면(쉬운 버전 · 함수로 묶은 버전) 단추마다 이름을 붙인다
        <div className="mt-3 flex flex-wrap gap-2" data-testid="mission-answers">
          {[{ file: step.answerCode, label: step.answerLabel }, ...(step.answerVariants ?? [])].map(({ file, label }) => (
            // 좁은 안내 칸에서도 잘리지 않게 줄바꿈을 허용한다. 이름이 있으면 파일 이름은 title 로만
            <Button key={file} asChild variant="outline" size="sm" className="h-auto min-h-8 py-1.5 text-left whitespace-normal">
              <HostLink to={withQuery(nav.href.lab(), { code: `${chapterId}/${file}` })} title={file}>
                {label ? `정답 보기 — ${label}` : `정답 코드 열기 (${file})`}
              </HostLink>
            </Button>
          ))}
        </div>
      )}
    </section>
  );
}

/**
 * 미션: 지시문 → 편집기에서 고치기 → 판정 (실패하면 되묻기 문장, 그 뒤에 힌트). 설정 explainGate 면 교사 "설명 확인" 뒤 완료.
 * 지시문은 안내 칸의 「미션」 탭에 있다. 안내 칸을 접었을 때(briefInActivity)만 여기 위에 다시 보인다.
 * 앞 단계에서 바꾼 핀(pinMap)은 시작 코드에 이어서 싣고, 판정은 거꾸로 표로 원래 핀 번호로 되돌린 코드로 한다 (서버 재판정과 같은 기준)
 */
export function MissionStep({ step, chapter, input, onInput, teacherMode, briefInActivity, pinMap, readOnly }: StepProps<"mission"> & { briefInActivity?: boolean }) {
  const m = input as MissionInput;
  const update = useStepInput<MissionInput>(input, onInput);
  const { explainGate, fakeBoard } = useSettings();
  const editor = useRef<TrackEditorHandle>(null);
  /** 마지막 실행의 보드 출력 (outputIncludes 판정용) */
  const output = useRef("");

  const startCode = step.code ? chapter.files[step.code] : undefined;
  const carry = useCarriedStart(startCode, m.program !== undefined, readOnly ? undefined : pinMap);

  const onJudge = () => {
    const program = editor.current?.getProgram();
    if (!program) return;
    // 이어 받은 핀 + 이 미션에서 새로 꽂은 부품의 핀(정답 코드와 견줘)을 원래 번호로 되돌려 판정
    const judgeMap = missionJudgeMap(step, chapter.files, pinMap, program.code);
    const judged = judgeMap.size ? { ...program, code: judgeCodeOf(program.code, judgeMap, startCode) } : program;
    const result = judge(step.rules, judgeInputOf(judged, output.current), chapter.files);
    // 주의(검사 warning·준비만 한 장치·시작 코드 그대로)는 통과했을 때만 모은다. 완료를 막지 않는다.
    // "시작 코드 그대로" 는 이어 받은 시작 코드(핀만 바뀐 것)와 비교한다
    const notesStart = startCode !== undefined && pinMap?.size && !carry.reverted ? applyPinMap(startCode, pinMap).code : startCode;
    const notes = result.pass ? judgeNotes({ program, startCode: notesStart, rules: step.rules }) : undefined;
    update((cur) => ({
      program: { code: program.code, blocksJson: program.blocksJson },
      passed: result.pass,
      failures: result.failures,
      failedOnce: cur.failedOnce || !result.pass,
      judgedCode: program.code,
      notes,
    }), { attempt: true });
  };

  const initial = m.program?.code ?? carry.start ?? "";

  // 「코드로 다시 쓰기」 빈칸 단계: 빈칸마다 들어갈 코드 조각을 보기로 준다
  const blankMode = step.rewrite === "blank" && !readOnly;
  const answerCode = step.answerCode ? chapter.files[step.answerCode] : undefined;
  const choices = useMemo(() => (blankMode && answerCode ? blankChoices(answerCode, `${chapter.id}/${step.id}`) : []), [blankMode, answerCode, chapter.id, step.id]);
  /** 보기 조각의 쓰임 · 남은 빈칸을 셀 지금 코드 (편집기에 치거나 Ctrl+Z 로 되돌릴 때마다 바로) */
  const [liveCode, setLiveCode] = useState(initial);
  const [fillNote, setFillNote] = useState<string | null>(null);
  const blankStart = startCode ?? "";
  const fill = (text: string, at: number | null, strict: boolean) => {
    const program = editor.current?.getProgram();
    if (!program) return;
    if (strict && at !== null && !planBlankFill(program.code, blankStart, text, at, true)) {
      setFillNote("조각은 점선 빈칸에 놓아요");
      return;
    }
    const plan = planBlankFill(program.code, blankStart, text, at);
    if (!plan) {
      setFillNote("빈칸을 모두 채웠어요. 바꾸려면 넣은 조각을 눌러 뺀 뒤 다른 조각을 넣어요");
      return;
    }
    const lines = program.code.split("\n");
    lines[plan.line - 1] = plan.text;
    const next = lines.join("\n");
    // 편집기가 바뀐 코드를 onCodeInput 으로 바로 알려 준다 (Ctrl+Z 도 같은 길)
    editor.current?.setLine(plan.line, plan.text, blankLines(next)[0] ?? null);
    setFillNote(null);
  };
  return (
    <div className="flex flex-1 flex-col gap-4">
      {/* 좁은 화면(md 미만)은 안내 칸이 늘 위에 쌓이므로 여기는 넓은 화면에서 접었을 때만 */}
      {briefInActivity && (
        <MissionBrief step={step} chapterId={chapter.id} failedOnce={m.failedOnce === true} teacherMode={teacherMode} className="hidden md:block" />
      )}
      <JudgePanel
        onJudge={onJudge}
        failures={m.failures}
        passed={m.passed}
        passText="통과했어요. 아래 완료를 누르세요."
        notes={m.notes}
        explainGate={explainGate ? { teacherMode, explained: m.explained === true, onConfirm: () => update(() => ({ explained: true })) } : undefined}
      />
      {carry.showNotice && carry.carried && (
        <PinCarryNotice
          carried={carry.carried}
          onRevert={() => {
            editor.current?.replaceCode(startCode ?? "");
            carry.revert();
          }}
        />
      )}
      {blankMode && choices.length > 0 && (
        <BlankChoices
          choices={choices}
          used={usedChoices(liveCode, blankStart, choices)}
          left={blankLines(liveCode).length}
          message={fillNote}
          onPick={(text) => fill(text, editor.current?.cursorLine() ?? null, false)}
        />
      )}
      {step.vision && <VisionPanel chapterId={chapter.id} vision={step.vision} fake={fakeBoard} />}
      <TrackEditor
        fill
        track={chapter.track}
        codeOnly={step.rewrite !== undefined}
        onCodeDrop={blankMode ? (line, text) => fill(text, line, true) : undefined}
        blankStart={blankMode ? blankStart : undefined}
        ref={editor}
        initialCode={initial}
        onCodeInput={blankMode ? setLiveCode : undefined}
        onProgram={(code, blocksJson) => {
          update((cur) => onEditedProgram(cur, { code, blocksJson }));
        }}
        onRunEnd={(_, text) => { output.current = text; }}
      />
    </div>
  );
}
