import { readFileSync, readdirSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { parse } from "yaml";

/* 모든 챕터 성찰: 「한 줄씩 내 말로」가 설명 조각 퍼즐로 보이고, 예전에 직접 써 둔 기록은 쓰기 칸 그대로 */

const KEY = "esp32-blocklab:v1";
const SHOTS = process.env.CARDS_SHOTS;
const dir = new URL("../content/chapters/", import.meta.url);

type Step = { id: string; type: string; lineCards?: { from: number; given?: boolean }[] };
const chapters = readdirSync(dir)
  .filter((d) => /^\d/.test(d))
  .map((d) => parse(readFileSync(new URL(`${d}/chapter.yaml`, dir), "utf8")) as { id: string; parts: { steps: Step[] }[] })
  .filter((c) => c.parts.some((p) => p.steps.some((s) => s.type === "reflect")));

/** 성찰 앞 단계(코드로 다시 쓰기 포함)를 모두 끝낸 기록으로 시작한다 */
async function seed(page: Page, chapterId: string, steps: Step[], reflect?: Record<string, unknown>) {
  const at = "2026-12-10T00:00:00.000Z";
  const done = (input: Record<string, unknown> = {}) => ({ status: "done", input, attempts: 1, updatedAt: at });
  const before = steps.slice(0, steps.findIndex((s) => s.type === "reflect"));
  const records: Record<string, unknown> = Object.fromEntries([...before.map((s) => s.id), "rewrite"].map((id) => [id, done()]));
  if (reflect) records.reflect = { ...done(reflect), status: "open" };
  const progress = JSON.stringify({ version: 1, chapters: { [chapterId]: records } });
  await page.addInitScript(([key, value]) => {
    if (!sessionStorage.getItem("seeded")) {
      localStorage.setItem(key, value);
      sessionStorage.setItem("seeded", "1");
    }
  }, [KEY, progress] as const);
}

for (const c of chapters) {
  test(`${c.id}: 성찰에 설명 조각 퍼즐`, async ({ page }) => {
    const steps = c.parts.flatMap((p) => p.steps);
    const reflect = steps.find((s) => s.type === "reflect")!;
    const solve = reflect.lineCards!.filter((card) => !card.given).length;
    await seed(page, c.id, steps);
    await page.goto(`/#/track/${c.id}/${reflect.id}`);
    await expect(page.getByTestId("line-puzzle")).toBeVisible();
    await expect(page.getByTestId("puzzle-card")).toHaveCount(solve);
    await expect(page.getByTestId("puzzle-row")).toHaveCount(reflect.lineCards!.length);
    await expect(page.getByLabel(/번 줄 설명$/)).toHaveCount(0);
    if (SHOTS && ["01-led", "31-safe-fan", "52-arm-signal"].includes(c.id)) await page.screenshot({ path: `${SHOTS}/${c.id}.png` });
  });
}

test("예전에 직접 써 둔 줄 설명은 퍼즐 대신 쓰기 칸에 그대로 보인다", async ({ page }) => {
  const c = chapters.find((ch) => ch.id === "01-led")!;
  await seed(page, c.id, c.parts.flatMap((p) => p.steps), { lines: { 4: "26번 핀을 쓴다고 내가 썼어요" }, prompts: [] });
  await page.goto(`/#/track/${c.id}/reflect`);
  await expect(page.getByTestId("line-puzzle")).toHaveCount(0);
  await expect(page.getByLabel("4번 줄 설명")).toHaveValue("26번 핀을 쓴다고 내가 썼어요");
});
