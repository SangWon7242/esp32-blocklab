#!/usr/bin/env node
/*
 * 체험 월드 화면 찍기 (개발 서버가 떠 있어야 한다).
 *   node scripts/world-shot.mjs <챕터 id> <저장할 png> [--port 5191] [--size 1366x768] [--wait 3000]
 *        [--keys v,v] [--eval "<브라우저에서 실행할 JS>"] [--after 1500] [--gpu]
 * --eval 안에서는 window.__world = { store, runtime } 를 쓸 수 있다 (store.getState().sim.inputs … · runtime.facts).
 * 결과로 콘솔 오류와 runtime.facts 를 적어 준다.
 */
import { chromium } from "@playwright/test";

const [chapter, out, ...rest] = process.argv.slice(2);
if (!chapter || !out) { console.error("usage: world-shot.mjs <chapter> <out.png> [options]"); process.exit(1); }
const opt = (name, fallback) => { const i = rest.indexOf(`--${name}`); return i >= 0 ? rest[i + 1] : fallback; };
const [w, h] = opt("size", "1366x768").split("x").map(Number);
// --gpu: 이 기기의 GPU 로 그린다 (macOS Metal — 실제 빠르기로 움직인다). 없으면 소프트웨어 렌더링 (어디서나 되지만 아주 느리다)
const browser = await chromium.launch({ args: rest.includes("--gpu") ? ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] : ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const page = await browser.newPage({ viewport: { width: w, height: h } });
const errors = [];
page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
page.on("pageerror", (e) => errors.push(String(e)));
await page.addInitScript(() => localStorage.setItem("esp32-blocklab:3d", "on"));
await page.goto(`http://localhost:${opt("port", "5191")}/#/world/${chapter}`);
await page.waitForSelector('[data-testid="world"] canvas', { timeout: 20000 });
await page.waitForTimeout(Number(opt("wait", "3000")));
for (const k of (opt("keys", "") || "").split(",").filter(Boolean)) { await page.keyboard.press(k); await page.waitForTimeout(900); }
const js = opt("eval", "");
if (js) { await page.evaluate(js); await page.waitForTimeout(Number(opt("after", "1500"))); }
await page.screenshot({ path: out });
const facts = await page.evaluate(() => JSON.stringify(window.__world?.runtime?.facts ?? null));
console.log("facts:", facts);
console.log(errors.length ? `console errors:\n${errors.slice(0, 8).join("\n")}` : "no console errors");
await browser.close();
