import { expect, it } from "vitest";
import { experiments } from "@/track/experiments";
import { runExperiment } from "./experiment";
import { spawnNodeWorker } from "./testing";

const answers: Record<string, string> = {
  "01": "1 - second % 2",
  "10": "1 if cm < 15 else 0 if cm >= 20 else was_open",
  "14": "int(min(before, now) > 2500)",
  "16": "0 if abs(angle) <= 5 else (1 if angle > 0 else -1)",
  "19": "2 if button == 0 else int(x > 3000) - int(x < 1000)",
  "46": "int(sorted([a,b,c])[1] >= 10) + sensor",
  "49": "90 * (int(light >= 1500) + int(light >= 3000))",
  "56": "label if label and confidence >= 60 else -1",
};
for (const [id, task] of Object.entries(experiments)) {
  if (!task) continue;
  it(id + " 실험은 잘못된 예제를 구별하고 올바른 함수를 통과시킨다", async () => {
    const run = (source: string) => runExperiment(task, source, new AbortController().signal, spawnNodeWorker);
    const expected = task.cases.map((c) => String(c[2]));
    expect(await run(task.starter)).not.toEqual(expected);
    expect(await run(task.starter.split("\n")[0] + "\n    return " + answers[id.slice(0, 2)])).toEqual(expected);
  });
}
it("오류와 중지를 성공으로 처리하지 않는다", async () => {
  const task = experiments["01-led"]!;
  const ac = new AbortController();
  await expect(runExperiment(task, "def decide(:", ac.signal, spawnNodeWorker)).rejects.toThrow(/SyntaxError/);
  const run = runExperiment(task, "while True: pass", ac.signal, spawnNodeWorker);
  ac.abort();
  await expect(run).rejects.toThrow("중지");
});
