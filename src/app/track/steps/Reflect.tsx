import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { explainableLines, type ReflectInput } from "@/track/completion";
import { AiCheck } from "./AiCheck";
import { CodeBlanks } from "./CodeBlanks";
import { codeBlankAnswers, wroteOwnLines } from "@/track/codeBlanks";
import type { StepProps } from "./types";
import { useStepInput } from "./useStepInput";

export function Reflect({ step, chapter, input, onInput, readOnly }: StepProps<"reflect">) {
  const r = input as ReflectInput;
  const update = useStepInput<ReflectInput>(input, onInput);
  const lines = r.lines ?? {};
  const prompts = r.prompts ?? [];
  const code = chapter.files[step.lineExplain] ?? "";
  const source = code.split("\n");
  const setPrompt = (i: number, text: string) => {
    const next = [...prompts];
    next[i] = text;
    onInput({ ...r, prompts: next });
  };

  return (
    <div className="flex flex-1 flex-col gap-6">
      {!wroteOwnLines(step.lineCards, r.lines) ? (
        <section>
          <h3 className="font-semibold">코드 빈칸 채우기</h3>
          <p className="mt-1 text-sm text-muted-foreground break-keep">
            오늘 만든 코드예요. 코드 조각을 알맞은 빈칸에 옮겨 넣고 <span className="font-medium text-foreground">확인</span>을 누르세요. 줄 끝 # 뒤의 말이 힌트예요.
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
        ask={(ai) => ai.reflect({ code, lines: wroteOwnLines(step.lineCards, r.lines) ? lines : Object.fromEntries(codeBlankAnswers(code, r.codeBlanks, r.checkedBlanks).map((a) => [a.line, `빈칸에 넣은 코드: ${a.answer}${a.ok ? " (맞음)" : " (아직 확인 전이거나 틀림)"}`])), reflections: step.prompts.map((prompt, i) => ({ prompt, answer: prompts[i] ?? "" })) })}
        review={r.ai}
        onReview={(ai) => update(() => ({ ai }))}
      />
    </div>
  );
}
