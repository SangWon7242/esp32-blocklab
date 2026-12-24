import { test, expect, type Page } from "@playwright/test";

/* 빈칸(「코드로 다시 쓰기」 · 성찰)은 입력 칸: 한글 · 칸 안 전체 선택 · 내 코드 복사 붙여넣기 */

const mod = process.platform === "darwin" ? "Meta" : "Control";

async function open(page: Page, step: "rewrite" | "reflect") {
  await page.addInitScript(() => localStorage.setItem("esp32-blocklab:settings", JSON.stringify({ rewriteLevel: "blank", fakeBoard: true, teacherMode: true })));
  await page.goto(`/#/track/12-melody-buzzer/${step}`);
  await expect(page.getByTestId("code-blank").first()).toBeVisible();
}

/** 한글 조합을 브라우저 입력기처럼 흉내 낸다 */
async function typeKorean(page: Page, syllables: string[][]) {
  const cdp = await page.context().newCDPSession(page);
  let done = "";
  for (const steps of syllables) {
    for (const s of steps) await cdp.send("Input.imeSetComposition", { text: s, selectionStart: s.length, selectionEnd: s.length });
    const last = steps[steps.length - 1];
    await cdp.send("Input.insertText", { text: last });
    done += last;
  }
  return done;
}

for (const step of ["rewrite", "reflect"] as const) {
  test(`${step}: 한글을 써도 칸이 남는다`, async ({ page }) => {
    await open(page, step);
    const blank = page.getByTestId("code-blank").first();
    await blank.click();
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Input.imeSetComposition", { text: "ㅎ", selectionStart: 1, selectionEnd: 1 });
    await expect(blank).toBeFocused();
    await expect(blank).toHaveValue("ㅎ");
    await cdp.send("Input.insertText", { text: "" });
    await blank.fill("");
    await typeKorean(page, [["ㅎ", "하", "한"], ["ㄱ", "그", "글"]]);
    await expect(blank).toHaveValue("한글");
    await expect(blank).toBeFocused();
  });

  test(`${step}: 전체 선택은 칸 안만, 내 코드는 복사 · 잘라내기 · 붙여넣기`, async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await open(page, step);
    const blanks = page.getByTestId("code-blank");
    await blanks.first().click();
    await page.keyboard.type("abc ");
    await page.keyboard.type("def");
    await expect(blanks.first()).toHaveValue("abc def");
    await page.keyboard.press(`${mod}+a`);
    expect(await page.evaluate(() => {
      const el = document.activeElement as HTMLInputElement;
      return [el.tagName, el.value.slice(el.selectionStart!, el.selectionEnd!), document.getSelection()?.toString().length ?? 0];
    })).toEqual(["INPUT", "abc def", expect.any(Number)]);
    await page.keyboard.press(`${mod}+x`);
    await expect(blanks.first()).toHaveValue("");
    await blanks.nth(1).click();
    await page.keyboard.press(`${mod}+v`);
    await expect(blanks.nth(1)).toHaveValue("abc def");
    await page.keyboard.press(`${mod}+a`);
    await page.keyboard.press(`${mod}+c`);
    await blanks.first().click();
    await page.keyboard.press(`${mod}+v`);
    await expect(blanks.first()).toHaveValue("abc def");
  });

  test(`${step}: 바깥에서 가져온 글은 붙여넣을 수 없다`, async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await open(page, step);
    await page.evaluate(() => navigator.clipboard.writeText("from_outside()"));
    const blank = page.getByTestId("code-blank").first();
    await blank.click();
    await page.keyboard.press(`${mod}+v`);
    await expect(page.getByText("여기 코드 칸에서 복사한 것만 붙여넣을 수 있어요")).toBeVisible();
    await expect(blank).toHaveValue("");
  });
}

test("rewrite: Tab 은 다음 칸, Ctrl+Z 는 칸 안 되돌리기, 코드는 직접 못 고친다", async ({ page }) => {
  await open(page, "rewrite");
  const blanks = page.getByTestId("code-blank");
  const total = await blanks.count();
  await blanks.first().click();
  await page.keyboard.type("beeper.freq(440)");
  await expect(page.getByTestId("blank-choices")).toContainText(`남은 빈칸 ${total - 1}개`);
  await page.keyboard.press("Tab");
  await expect(blanks.nth(1)).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(blanks.first()).toBeFocused();
  await page.keyboard.press(`${mod}+z`);
  await expect(blanks.first()).not.toHaveValue("beeper.freq(440)");
  await expect(blanks.first()).toBeFocused();
  const before = await page.locator(".cm-line").first().textContent();
  await page.locator(".cm-line").first().click();
  await page.keyboard.type("zzz");
  await expect(page.locator(".cm-line").first()).toHaveText(before!);
});

test("rewrite: 새로 고쳐도 쓴 칸이 남는다", async ({ page }) => {
  await open(page, "rewrite");
  await page.getByTestId("code-blank").first().click();
  await page.keyboard.type("beeper.freq(440)");
  await page.waitForTimeout(1500);
  await page.reload();
  await expect(page.getByTestId("code-blank").first()).toHaveValue("beeper.freq(440)");
});

test("rewrite: 주어진 코드 줄을 복사해 빈칸에 붙여넣는다 (들여쓰기는 뗀다)", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await open(page, "rewrite");
  await page.locator(".cm-line", { hasText: "time.sleep(0.1)" }).click({ clickCount: 3 });
  await page.keyboard.press(`${mod}+c`);
  await page.getByTestId("code-blank").first().click();
  await page.keyboard.press(`${mod}+v`);
  await expect(page.getByTestId("code-blank").first()).toHaveValue("time.sleep(0.1)");
});

test("처음부터 직접: 내가 쓴 코드는 복사 · 붙여넣기, 바깥 글은 막는다", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.addInitScript(() => localStorage.setItem("esp32-blocklab:settings", JSON.stringify({ rewriteLevel: "direct", fakeBoard: true, teacherMode: true })));
  await page.goto("/#/track/12-melody-buzzer/rewrite");
  const editor = page.locator(".cm-content");
  await editor.click();
  await page.keyboard.press(`${mod}+a`);
  await page.keyboard.press("Backspace");
  await page.keyboard.type("x = 1");
  await page.keyboard.press(`${mod}+a`);
  await page.keyboard.press(`${mod}+x`);
  await expect(editor).not.toContainText("x = 1");
  await page.keyboard.press(`${mod}+v`);
  await expect(editor).toContainText("x = 1");
  await page.evaluate(() => navigator.clipboard.writeText("from_outside()"));
  await page.keyboard.press(`${mod}+v`);
  await expect(page.getByText("여기 코드 칸에서 복사한 것만 붙여넣을 수 있어요")).toBeVisible();
  await expect(editor).not.toContainText("from_outside");
});

test("rewrite: 예측 단계의 원본 코드를 복사해 와서 붙여넣을 수 없다", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.addInitScript(() => localStorage.setItem("esp32-blocklab:settings", JSON.stringify({ rewriteLevel: "blank", fakeBoard: true, teacherMode: true })));
  await page.goto("/#/track/12-melody-buzzer/predict");
  await page.locator(".cm-line", { hasText: "import time" }).first().click({ clickCount: 3 });
  await page.keyboard.press(`${mod}+c`);
  expect((await page.evaluate(() => navigator.clipboard.readText())).trim()).toBe("import time");
  await page.evaluate(() => { location.hash = "#/track/12-melody-buzzer/rewrite"; });
  const blank = page.getByTestId("code-blank").first();
  await blank.click();
  await page.keyboard.press(`${mod}+v`);
  await expect(page.getByText("여기 코드 칸에서 복사한 것만 붙여넣을 수 있어요")).toBeVisible();
  await expect(blank).toHaveValue("");
});
