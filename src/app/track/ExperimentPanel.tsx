import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { CheckCircle2, Play, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Experiment } from "@/track/experiments";
import { runExperiment } from "@/pysim/experiment";

const ParkingReplay = lazy(() => import("./ParkingReplay"));

type Trial = { source: string; values: string[] };

export function ExperimentPanel({ task, chapterId }: { task: Experiment; chapterId: string }) {
  const [code, setCode] = useState(task.starter);
  const [trials, setTrials] = useState<Trial[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const active = useRef<AbortController | null>(null);
  useEffect(() => () => active.current?.abort(), []);
  const [last, prev] = trials;
  const result = last?.source === code && !error ? last : undefined;
  const score = (trial: Trial) => task.cases.filter((c, i) => String(c[2]) === trial.values[i]).length;
  const total = task.cases.length;
  const passed = result && score(result) === total;

  async function run() {
    if (active.current) return;
    const ac = new AbortController();
    active.current = ac;
    setBusy(true);
    setError("");
    try {
      const values = await runExperiment(task, code, ac.signal);
      setTrials([{ source: code, values }, ...trials.slice(0, 1)]);
    } catch (e) {
      setError(e instanceof Error ? e.message : "다시 실행해 주세요.");
    } finally {
      active.current = null;
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4 p-4 text-sm lg:p-5">
      <div className="rounded-xl border border-teal-200 bg-teal-50 p-4 text-teal-950">
        <h2 className="text-base font-bold">{task.title}</h2>
        <p className="mt-2 leading-relaxed break-keep">{task.goal}</p>
      </div>
      <p>
        먼저 실행해 보고, 틀린 상황을 찾아 함수를 고쳐 보세요. 이 탭에서만 연습하며 보드와 수업 진도에는 반영되지
        않아요.
      </p>
      <div className="overflow-hidden rounded-xl bg-[#142438] text-white">
        <div className="flex items-center justify-between border-b border-white/15 px-3 py-1">
          <label htmlFor="experiment-code" className="font-semibold">
            MicroPython
          </label>
          <button
            type="button"
            className="flex items-center gap-1 p-2 text-xs disabled:opacity-50"
            disabled={busy || code === task.starter}
            onClick={() => {
              setCode(task.starter);
              setError("");
            }}
          >
            <RotateCcw className="size-3.5" />
            처음 코드
          </button>
        </div>
        <textarea
          id="experiment-code"
          className="block min-h-32 w-full resize-y bg-transparent p-3 font-mono text-sm leading-6 text-white focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-teal-300"
          rows={Math.max(5, task.starter.split("\n").length)}
          wrap="off"
          spellCheck={false}
          autoCapitalize="off"
          autoCorrect="off"
          value={code}
          readOnly={busy}
          onChange={(e) => {
            setCode(e.target.value);
            setError("");
          }}
          onKeyDown={(e) => {
            if (e.key !== "Enter" || busy || e.nativeEvent.isComposing) return;
            if (e.ctrlKey || e.metaKey) {
              e.preventDefault();
              void run();
              return;
            }
            const input = e.currentTarget;
            const line = code.slice(0, input.selectionStart).split("\n").at(-1) ?? "";
            e.preventDefault();
            input.setRangeText(
              "\n" + (line.match(/^ */)?.[0] ?? "") + (line.trimEnd().endsWith(":") ? "    " : ""),
              input.selectionStart,
              input.selectionEnd,
              "end",
            );
            setCode(input.value);
            setError("");
          }}
        />
      </div>
      <div className="flex flex-wrap items-center gap-3">
        {busy ? (
          <Button type="button" variant="outline" onClick={() => active.current?.abort()}>
            실험 중지
          </Button>
        ) : (
          <Button type="button" disabled={!code.trim()} onClick={run}>
            <Play className="size-4" />
            실험 실행
          </Button>
        )}
        <span role="status" className="font-semibold">
          {busy
            ? "실험 중…"
            : result
              ? (prev ? "직전 " + score(prev) + "개 → " : "") + score(result) + " / " + total + " 통과"
              : last
                ? "다시 실행해서 확인해요"
                : total + "가지 상황"}
        </span>
      </div>
      {error && (
        <p role="alert" className="rounded-lg bg-orange-50 p-3 break-words text-orange-900">
          {error}
        </p>
      )}
      <details className="rounded-lg border p-3">
        <summary className="cursor-pointer font-medium">힌트 보기</summary>
        <p className="mt-2 leading-relaxed">{task.hint}</p>
      </details>
      {passed && (
        <p className="rounded-lg bg-teal-50 p-3 text-teal-950">
          <CheckCircle2 className="mr-1 inline size-4" />
          모두 통과했어요! {task.reflect}
        </p>
      )}
      {chapterId === "46-parking-spots" && result && !busy && (
        <Suspense fallback={<p>주차장을 준비하고 있어요…</p>}>
          <ParkingReplay task={task} values={result.values} />
        </Suspense>
      )}
      <table className="w-full text-left text-sm tabular-nums">
        <thead className="text-muted-foreground">
          <tr>
            <th className="pb-2">상황과 입력</th>
            <th>목표</th>
            <th>내 결과</th>
          </tr>
        </thead>
        <tbody>
          {task.cases.map(([name, args, expected], i) => {
            const value = result?.values[i];
            const ok = value === String(expected);
            return (
              <tr key={name} className="border-t">
                <td className="py-2 pr-1">
                  {name}
                  <code className="block text-xs text-muted-foreground">{args.join(", ")}</code>
                </td>
                <td className="pr-2">{expected}</td>
                <td className="max-w-24 break-all">
                  {value === undefined ? (
                    "—"
                  ) : (
                    <span className={ok ? "text-teal-700" : "text-orange-800"}>
                      {ok ? "통과" : "재도전"} {value}
                    </span>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
