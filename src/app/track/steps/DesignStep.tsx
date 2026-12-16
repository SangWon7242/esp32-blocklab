import { Fragment, useRef, useState } from "react";
import { canonicalLines } from "../canonical";
import { Blocks, CheckCircle2, ClipboardList, ListChecks, Lock, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { HostLink, useHost, withQuery } from "@/host/HostContext";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { onEditedProgram, type DesignInput } from "@/track/completion";
import { DESIGN_FAIL, gradeBlanks, scatterStartBody } from "@/track/design";
import { judge } from "@/track/judge";
import { applyPinMap, judgeCodeOf } from "@/track/pinCarry";
import { codeToBlocks } from "@/parser";
import { TrackEditor, type EditorProgram, type TrackEditorHandle } from "../TrackEditor";
import { JudgePanel } from "./JudgePanel";
import type { StepProps } from "./types";
import { useStepInput } from "./useStepInput";

/** 조립 작업판의 처음 블록: 기대 코드를 블록으로 바꾼 뒤 시작 블록 몸통을 떼어 흩어 둔다 */
function scatteredBlocks(code: string): EditorProgram["blocksJson"] {
  const r = codeToBlocks(code);
  return r.ok ? scatterStartBody(r.json) : null;
}

type DesignTab = "mission" | "code";

/**
 * 설계(Parsons): 「미션」 탭(① 의사코드 빈칸 → ② 번역표 확인)과 「코드」 탭(③ 흩어진 블록을 시작 블록에 이어 조립하고 판정).
 * 탭으로 나눠 블록 작업대가 활동 칸 높이를 다 쓴다. 조립 판정(codeEquals targetCode)을 통과하면 완료할 수 있다.
 * 앞 단계에서 바꾼 핀(pinMap — 미션에서 경고 LED 를 27번에 꽂은 학생)은 흩어 둘 블록에 싣고, 판정은 거꾸로 표로 원래 번호로 되돌려서.
 */
export function DesignStep({ step, chapter, input, onInput, teacherMode, readOnly, pinMap }: StepProps<"design">) {
  const { nav } = useHost();
  const d = input as DesignInput;
  const update = useStepInput<DesignInput>(input, onInput);
  const editor = useRef<TrackEditorHandle>(null);
  const target = chapter.files[step.targetCode] ?? "";
  const carried = !readOnly && pinMap?.size ? pinMap : undefined;
  // 처음 한 번만 흩어 둔다 (다시 그릴 때마다 위치가 바뀌지 않게). 저장한 작업판이 있으면 그것
  const [initialBlocks] = useState(() => (d.program?.blocksJson as EditorProgram["blocksJson"] | undefined) ?? scatteredBlocks(carried ? applyPinMap(target, carried).code : target));
  const unlocked = d.blanksDone === true && d.tableDone === true;
  const [tab, setTab] = useState<DesignTab>(unlocked ? "code" : "mission");

  const blanks = d.blanks ?? [];
  const results = d.blankResults;
  const setBlank = (i: number, text: string) =>
    update((cur) => {
      const next = [...(cur.blanks ?? [])];
      while (next.length <= i) next.push("");
      next[i] = text;
      return { blanks: next };
    });
  const checkBlanks = () => {
    const graded = gradeBlanks(step, blanks);
    update(() => ({ blankResults: graded, blanksDone: graded.every((g) => g !== false) }), { attempt: true });
  };

  const onJudge = () => {
    const program = editor.current?.getProgram();
    if (!program) return;
    const code = carried ? judgeCodeOf(program.code, carried, target) : program.code;
    const result = judge([{ codeEquals: { file: step.targetCode }, fail: DESIGN_FAIL }], { code, blocksJson: program.blocksJson, canonical: canonicalLines }, chapter.files);
    update(() => ({ program: { code: program.code, blocksJson: program.blocksJson }, passed: result.pass, failures: result.failures, judgedCode: program.code }), { attempt: true });
  };

  return (
    <Tabs value={tab} onValueChange={(v) => setTab(v as DesignTab)} className="flex flex-1 flex-col gap-4" data-testid="design-tabs">
      <TabsList className="h-11 w-full group-data-horizontal/tabs:h-11">
        <TabsTrigger value="mission" className="text-base" data-testid="design-tab-mission" aria-label="미션 (설계도 · 번역표)">
          <ClipboardList />미션{unlocked && <CheckCircle2 className="text-primary" aria-label="마침" />}
        </TabsTrigger>
        <TabsTrigger value="code" className="text-base" data-testid="design-tab-code" aria-label="코드 (블록 조립)">
          {unlocked ? <Blocks /> : <Lock />}코드{d.passed && <CheckCircle2 className="text-primary" aria-label="통과" />}
        </TabsTrigger>
      </TabsList>

      <TabsContent value="mission" className="flex flex-col gap-6">
      {/* 넓은 활동 칸에서는 설계도 빈칸과 번역표를 나란히 둔다 */}
      <div className="grid grid-cols-1 gap-6 @3xl:grid-cols-2 @3xl:items-start">
        <section className="rounded-lg border p-4" data-testid="design-blanks">
          <h3 className="font-semibold">1. 우리말 설계도의 빈칸 채우기</h3>
          <ol className="mt-3 space-y-2">
            {step.pseudocode.map((line, i) => {
              const parts = line.text.split("__");
              const r = results?.[i];
              return (
                <li key={i} className="flex items-start gap-1 text-sm">
                  <span className="w-6 shrink-0 leading-9 text-muted-foreground">{i + 1}</span>
                  {/* 글과 빈칸을 한 흐름으로 (좁은 칸에서 줄이 꺾여도 빈칸이 글 사이에 남게) */}
                  <span className="min-w-0 flex-1 leading-9 break-keep">
                  {line.blank ? (
                    parts.map((part, j) => (
                      <Fragment key={j}>
                        {part && <span className="whitespace-pre-wrap">{part}</span>}
                        {j < parts.length - 1 && (
                          <Input
                            aria-label={`${i + 1}번 줄 빈칸`}
                            className="mx-1 inline-flex h-8 w-24 align-middle"
                            value={blanks[i] ?? ""}
                            disabled={d.blanksDone}
                            placeholder={teacherMode && line.blank?.answer !== undefined ? String(line.blank.answer) : undefined}
                            onChange={(e) => setBlank(i, e.target.value)}
                            // 칸에서 Enter 를 누르면 「빈칸 확인」 (입력 칸에서 Enter 로 내는 흔한 습관)
                            onKeyDown={(e) => { if (e.key === "Enter" && !e.nativeEvent.isComposing && !readOnly) { e.preventDefault(); checkBlanks(); } }}
                          />
                        )}
                      </Fragment>
                    ))
                  ) : (
                    <span className="whitespace-pre-wrap">{line.text}</span>
                  )}
                  {r === true && <CheckCircle2 className="ml-1 inline size-4 align-middle text-primary" aria-label="맞음" />}
                  {r === false && <XCircle className="ml-1 inline size-4 align-middle text-destructive" aria-label="다시 생각해 보기" />}
                  </span>
                </li>
              );
            })}
          </ol>
          {d.blanksDone ? (
            <p className="mt-3 flex items-center gap-1 text-sm text-primary"><CheckCircle2 className="size-4" />빈칸을 모두 채웠어요</p>
          ) : readOnly ? null : (
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <Button onClick={checkBlanks}><ListChecks className="size-4" />빈칸 확인</Button>
              {results && results.some((r) => r === false) && <span className="text-sm text-destructive" role="status">표시한 빈칸을 다시 생각해 보세요</span>}
            </div>
          )}
        </section>

        {d.blanksDone && (
          <section className="rounded-lg border p-4" data-testid="design-table">
            <h3 className="font-semibold">2. 우리말을 코드로 바꾸는 번역표</h3>
            <table className="mt-3 w-full text-sm">
              <thead>
                <tr className="border-b text-left text-muted-foreground">
                  <th className="py-1 pr-3 font-medium">우리말</th>
                  <th className="py-1 font-medium">코드</th>
                </tr>
              </thead>
              <tbody>
                {step.translation.map(([ko, py], i) => (
                  <tr key={i} className="border-b last:border-b-0">
                    <td className="py-1.5 pr-3">{ko}</td>
                    {/* 앞 단계에서 바꾼 핀은 번역표 코드에도 (led = Pin(27, …)) */}
                    <td className="py-1.5"><code className="rounded bg-muted px-1.5 py-0.5 text-xs">{carried ? applyPinMap(py, carried).code : py}</code></td>
                  </tr>
                ))}
              </tbody>
            </table>
            {d.tableDone ? (
              <p className="mt-3 flex items-center gap-1 text-sm text-primary"><CheckCircle2 className="size-4" />번역표를 확인했어요</p>
            ) : readOnly ? null : (
              <Button className="mt-3" onClick={() => { update(() => ({ tableDone: true })); setTab("code"); }}><CheckCircle2 className="size-4" />확인했어요</Button>
            )}
          </section>
        )}
      </div>

      {unlocked && (
        <Button variant="outline" className="self-start" onClick={() => setTab("code")} data-testid="design-go-code">
          <Blocks className="size-4" />코드 탭에서 블록 조립하기
        </Button>
      )}

      {teacherMode && (
        <Button asChild variant="outline" size="sm">
          <HostLink to={withQuery(nav.href.lab(), { code: `${chapter.id}/${step.targetCode}` })}>정답 코드 열기 ({step.targetCode})</HostLink>
        </Button>
      )}
      </TabsContent>

      {/* 작업판은 탭을 옮겨도 그대로 두어(forceMount) 조립하던 블록을 잃지 않는다 */}
      <TabsContent value="code" forceMount className="flex flex-1 flex-col gap-4 data-[state=inactive]:hidden">
      {unlocked ? (
        <section className="flex flex-1 flex-col gap-4" data-testid="design-assembly">
          <div>
            <h3 className="font-semibold">3. 블록 조립</h3>
            <p className="mt-1 text-sm text-muted-foreground">흩어진 블록을 설계도 순서대로 "프로그램이 시작되면" 블록 안에 이어 붙이고 아래 채점하기를 누르세요. 회색 블록은 아직 이어지지 않은 블록이에요.</p>
          </div>
          <JudgePanel onJudge={onJudge} failures={d.failures} passed={d.passed} passText="설계도대로 조립했어요. 아래 완료를 누르세요." />
          <TrackEditor
            track={chapter.track}
            fill
            ref={editor}
            // 열람 모드는 편집기 대신 저장한 코드를 보여 주므로 그 코드를 넘긴다
            initialCode={readOnly ? d.program?.code ?? "" : ""}
            initialBlocks={initialBlocks}
            assemblyMode
            onProgram={(code, blocksJson) => update((cur) => onEditedProgram(cur, { code, blocksJson }))}
          />
        </section>
      ) : (
        // 블록 조립 자리: 앞 칸을 마치면 열린다 (남는 높이를 채워 다음 할 일을 보여 준다)
        <div className="flex min-h-32 flex-1 flex-col items-center justify-center gap-2 rounded-lg border border-dashed p-4 text-center text-sm text-muted-foreground" data-testid="design-assembly-locked">
          <Lock className="size-5" />
          {d.blanksDone ? "미션 탭에서 번역표를 확인하면 3. 블록 조립이 열려요" : "미션 탭에서 빈칸을 모두 채우면 2. 번역표, 그다음 3. 블록 조립이 열려요"}
          <Button variant="outline" size="sm" onClick={() => setTab("mission")}><ClipboardList className="size-4" />미션 탭으로</Button>
        </div>
      )}
      </TabsContent>
    </Tabs>
  );
}
