import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, CheckCircle2, Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { explainableLines, type ReflectInput } from "@/track/completion";
import { AiCheck } from "./AiCheck";
import { CodeBlanks } from "./CodeBlanks";
import { codeBlankAnswers, codeBlanks, wroteOwnLines } from "@/track/codeBlanks";
import type { StepProps } from "./types";
import { useStepInput } from "./useStepInput";

/** 빈칸을 다 맞힌 뒤 초록 칸을 잠깐 보여 주고 「오늘 한 생각」 탭으로 넘어간다 */
const NEXT_TAB_DELAY_MS = 1200;

type ReflectTab = "code" | "thoughts";

/**
 * 성찰: 「1. 코드 빈칸 채우기」 → 「2. 오늘 한 생각」 탭. 빈칸을 모두 맞히면 저절로 2번 탭으로 넘어간다.
 * 그 전에는 2번 탭이 잠긴다 (교사 모드 · 열람 · 예전에 줄 설명을 직접 써 둔 기록은 열림)
 */
export function Reflect({ step, chapter, input, onInput, readOnly, teacherMode }: StepProps<"reflect">) {
  const r = input as ReflectInput;
  const update = useStepInput<ReflectInput>(input, onInput);
  const lines = r.lines ?? {};
  const prompts = r.prompts ?? [];
  const code = chapter.files[step.lineExplain] ?? "";
  const source = code.split("\n");
  const ownLines = wroteOwnLines(step.lineCards, r.lines);
  const blanks = useMemo(() => codeBlanks(code), [code]);
  const solved = new Set(r.checkedBlanks ?? []);
  const blanksDone = ownLines || blanks.every((b) => solved.has(b.line));
  const locked = !blanksDone && !teacherMode && !readOnly;
  const [tab, setTab] = useState<ReflectTab>(blanksDone && !ownLines ? "thoughts" : "code");
  // 이 화면에서 빈칸을 막 다 맞혔으면 잠깐 뒤 2번 탭으로
  const wasDone = useRef(blanksDone);
  useEffect(() => {
    if (!blanksDone || wasDone.current) return;
    wasDone.current = true;
    const t = window.setTimeout(() => setTab("thoughts"), NEXT_TAB_DELAY_MS);
    return () => window.clearTimeout(t);
  }, [blanksDone]);
  const setPrompt = (i: number, text: string) => {
    const next = [...prompts];
    next[i] = text;
    onInput({ ...r, prompts: next });
  };

  return (
    <Tabs value={tab} onValueChange={(v) => setTab(v as ReflectTab)} className="flex flex-1 flex-col gap-4">
      <TabsList className="w-full sm:w-fit" data-testid="reflect-tabs">
        <TabsTrigger value="code" data-testid="reflect-tab-code">
          {blanksDone ? <CheckCircle2 className="size-4 text-emerald-600" /> : null}1. {ownLines ? "한 줄씩 내 말로" : "코드 빈칸 채우기"}
        </TabsTrigger>
        <TabsTrigger value="thoughts" disabled={locked} title={locked ? "빈칸을 모두 맞히면 열려요" : undefined} data-testid="reflect-tab-thoughts">
          {locked ? <Lock className="size-4" /> : null}2. 오늘 한 생각
        </TabsTrigger>
      </TabsList>
      <TabsContent value="code" className="flex flex-col gap-3">
        {!ownLines ? (
          <section>
            <h3 className="font-semibold">코드 빈칸 채우기</h3>
            <p className="mt-1 text-sm text-muted-foreground break-keep">
              오늘 만든 코드예요. 보기를 보고 빈칸에 알맞은 코드를 직접 쓰고 <span className="font-medium text-foreground">확인</span>을 누르세요. 줄 끝 # 뒤의 말이 힌트예요.
              빈칸을 모두 맞히면 <span className="font-medium text-foreground">오늘 한 생각</span>으로 넘어가요.
            </p>
            <CodeBlanks code={code} input={r} onInput={onInput} readOnly={readOnly} />
          </section>
        ) : (
          <section>
            <h3 className="font-semibold">한 줄씩 내 말로</h3>
            <p className="mt-1 text-sm text-muted-foreground">{step.lineExplain} 의 줄마다 "이 줄은 ___" 을 채워 보세요. 할 수 있는 만큼 써도 괜찮아요.</p>
            <ol className="mt-3 space-y-2">
              {explainableLines(code).map((n) => (
                <li key={n} className="grid gap-1 @xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] @xl:items-center @xl:gap-3">
                  <code className="block truncate rounded bg-muted px-2 py-1 text-xs whitespace-pre" title={source[n - 1]}>
                    <span className="mr-2 text-muted-foreground">{n}</span>{source[n - 1]}
                  </code>
                  <Input
                    aria-label={`${n}번 줄 설명`}
                    value={lines[n] ?? ""}
                    onChange={(e) => onInput({ ...r, lines: { ...lines, [n]: e.target.value } })}
                    placeholder="이 줄은 …"
                    className="h-8"
                  />
                </li>
              ))}
            </ol>
          </section>
        )}
        {!locked && (
          <Button className="self-start" variant={blanksDone ? "default" : "outline"} onClick={() => setTab("thoughts")} data-testid="reflect-next">
            오늘 한 생각 쓰러 가기<ArrowRight className="size-4" />
          </Button>
        )}
      </TabsContent>
      <TabsContent value="thoughts" className="flex flex-1 flex-col gap-6">
        <section className="flex flex-1 flex-col gap-3">
          <div>
            <h3 className="font-semibold">오늘 한 생각</h3>
            <p className="mt-1 text-sm text-muted-foreground">모든 칸을 써야 완료할 수 있어요.</p>
          </div>
          {/* 넓은 활동 칸에서는 2×2 격자. 칸이 남는 높이를 나눠 채운다 */}
          <div className="grid flex-1 auto-rows-fr grid-cols-1 gap-4 @lg:grid-cols-2">
            {step.prompts.map((p, i) => (
              <div key={i} className="flex flex-col gap-2 rounded-xl border bg-card p-4">
                <Label htmlFor={`prompt-${i}`} className="text-base leading-snug break-keep md:text-md">{i + 1}. {p}</Label>
                <Textarea
                  id={`prompt-${i}`}
                  value={prompts[i] ?? ""}
                  onChange={(e) => setPrompt(i, e.target.value)}
                  className="min-h-24 flex-1 resize-none"
                />
              </div>
            ))}
          </div>
        </section>
        <AiCheck
          label="내 설명 점검 받기"
          ask={(ai) => ai.reflect({ code, lines: ownLines ? lines : Object.fromEntries(codeBlankAnswers(code, r.codeBlanks, r.checkedBlanks).map((a) => [a.line, `빈칸에 쓴 코드: ${a.answer}${a.ok ? " (맞음)" : " (아직 확인 전이거나 틀림)"}`])), reflections: step.prompts.map((prompt, i) => ({ prompt, answer: prompts[i] ?? "" })) })}
          review={r.ai}
          onReview={(ai) => update(() => ({ ai }))}
        />
      </TabsContent>
    </Tabs>
  );
}
