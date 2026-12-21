import { describe, expect, it } from "vitest";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parseChapter } from "../content";
import { allSteps } from "../gating";
import { judge } from "../judge";

/* 채점 규칙 되돌이 시험용: 챕터를 읽어 단계 하나를 꺼낸다 */
const CHAPTERS = join(import.meta.dirname, "../../../content/chapters");
function loadStep(id: string, stepId: string) {
  const dir = join(CHAPTERS, id);
  const files: Record<string, string> = {};
  for (const f of readdirSync(dir).filter((f) => f.endsWith(".py"))) files[f] = readFileSync(join(dir, f), "utf8");
  const img = join(dir, "images");
  const images = existsSync(img) ? readdirSync(img).filter((f) => f.endsWith(".svg")).map((f) => `images/${f}`) : [];
  const ch = parseChapter(readFileSync(join(dir, "chapter.yaml"), "utf8"), files, id, images);
  const step = allSteps(ch).find((s) => s.id === stepId);
  if (!step) throw new Error(`${id}: ${stepId} 없음`);
  return { step, files };
}

describe("P4 손 들기 투표 — 미션 1 채점 규칙", () => {
  const { step, files } = loadStep("54-hand-vote", "mission-no");
  if (step.type !== "mission") throw new Error("mission 아님");
  const answer = files["mission1_no.py"];
  it("정답과 `no += 1` 꼴은 통과한다", () => {
    expect(judge(step.rules, { code: answer }, files).pass).toBe(true);
    expect(judge(step.rules, { code: answer.replace("no = no + 1", "no += 1") }, files).pass).toBe(true);
  });
  it("기억 줄을 한 칸 더 들여 쓴 오답(손 든 채면 두 번에 한 번 표가 오름)은 떨어진다", () => {
    const wrong = answer.replace(
      "            no = no + 1\n        left_up = True\n    else:\n        left_up = False",
      "            no = no + 1\n            left_up = True\n        else:\n            left_up = False",
    );
    expect(wrong).not.toBe(answer);
    expect(judge(step.rules, { code: wrong }, files).pass).toBe(false);
  });
  it("global left_up 을 빼면 떨어진다", () => {
    const wrong = answer.replace("    global left_up\n", "");
    expect(wrong).not.toBe(answer);
    expect(judge(step.rules, { code: wrong }, files).pass).toBe(false);
  });
});

describe("P5 따라 하는 로봇 팔 — 미션 채점 규칙", () => {
  it("미션 1: <= 0 · >= 180 꼴은 통과, 180 막기를 서보로 보낸 뒤에 두면 떨어진다", () => {
    const { step, files } = loadStep("55-mirror-arm", "mission-clamp");
    if (step.type !== "mission") throw new Error("mission 아님");
    const answer = files["mission1_clamp.py"];
    for (const f of ["mission1_clamp.py", "mission1_clamp_minmax.py"]) expect(judge(step.rules, { code: files[f] }, files).pass, f).toBe(true);
    expect(judge(step.rules, { code: answer.replace("if angle < 0:", "if angle <= 0:").replace("if angle > 180:", "if angle >= 180:") }, files).pass).toBe(true);
    const late = answer.replace(
      "    if angle > 180:\n        angle = 180\n    print(\"각도\", angle)\n    set_angle(servo, angle)\n",
      "    print(\"각도\", angle)\n    set_angle(servo, angle)\n    if angle > 180:\n        angle = 180\n",
    );
    expect(late).not.toBe(answer);
    expect(judge(step.rules, { code: late }, files).pass).toBe(false);
  });
  it("미션 2: 차이 기준이 0 이면(늘 움직임) 떨어지고, 5 이상이면 통과한다", () => {
    const { step, files } = loadStep("55-mirror-arm", "mission-smooth");
    if (step.type !== "mission") throw new Error("mission 아님");
    const answer = files["mission2_smooth.py"];
    expect(judge(step.rules, { code: answer }, files).pass).toBe(true);
    expect(judge(step.rules, { code: answer.replace(">= 15:", ">= 5:") }, files).pass).toBe(true);
    expect(judge(step.rules, { code: answer.replace(">= 15:", ">= 0:") }, files).pass).toBe(false);
  });
});
