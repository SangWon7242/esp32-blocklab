import type { Experiment } from "@/track/experiments";
import { explainPyError } from "./errors";
import { spawnPyWorker } from "./loader";

// 한 번의 실험마다 새 인터프리터를 쓴다. 수업 편집기, 연결된 보드, 진도 저장과 독립적이다.
export function runExperiment(task: Experiment, source: string, signal: AbortSignal, spawn = spawnPyWorker) {
  return new Promise<string[]>((resolve, reject) => {
    const worker = spawn();
    if (!worker) return reject(new Error("이 브라우저에서 파이썬을 실행할 수 없어요."));
    const cancel = () => finish("실험을 중지했어요.");
    const timeout = setTimeout(() => finish("시간이 초과됐어요. 반복문을 확인하고 다시 실행해 보세요."), 8000);
    function finish(error?: string, values: string[] = []) {
      clearTimeout(timeout);
      signal.removeEventListener("abort", cancel);
      worker?.terminate();
      if (error) reject(new Error(error));
      else resolve(values);
    }
    if (signal.aborted) return cancel();
    signal.addEventListener("abort", cancel);
    const inputs = JSON.stringify(task.cases.map(([, args]) => args));
    const code = source + "\n\nfor _args in " + inputs + ":\n    print('__result__', repr(decide(*_args)))";
    const prefix = "__result__ ";
    worker.listen(
      (m) => {
        if (m.type === "ready") return;
        if (m.type === "error") {
          const err = explainPyError(m.text, m.kind, { lineMap: source.split("\n").map((_, i) => i + 1) });
          return finish(
            err.line && err.line > source.split("\n").length
              ? "decide 함수의 이름과 입력 개수를 확인해 주세요. " + err.message
              : err.say.join(" "),
          );
        }
        if (m.type !== "done") return finish("입력값만 사용해 계산하고 return으로 답을 돌려주세요.");
        const values = m.ops.flatMap((op) =>
          op.k === "s" && op.line.startsWith(prefix) ? [op.line.slice(prefix.length, prefix.length + 40)] : [],
        );
        if (values.length !== task.cases.length)
          return finish("모든 입력에 답을 돌려주세요. print 출력이 너무 많지 않은지도 확인해요.");
        finish(undefined, values);
      },
      () => finish("파이썬을 불러오지 못했어요. 연결을 확인한 뒤 다시 실행해 주세요."),
    );
    worker.post({ type: "run", code, t: 0, cards: {} });
  });
}
