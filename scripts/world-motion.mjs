#!/usr/bin/env node
/*
 * 체험 월드의 움직임 재기 (개발 서버가 떠 있어야 한다).
 *   node scripts/world-motion.mjs <챕터 id> [초=24] [--out <폴더>] [--port 5191]
 * 월드를 열고 아무것도 만지지 않은 채 매 화면의 사실 값(runtime.facts)을 적어, 값마다 범위와 한 화면에서 가장 크게 뛴 크기를 알려 준다.
 *   - 범위가 0 인 값뿐이면: 열어 놓기만 해서는 아무 일도 일어나지 않는 월드다
 *   - 이어지는 값(문이 열린 정도 · 배의 자리)이 한 화면에 크게 뛰면: 움직임이 끊겨 보인다
 * --out 을 주면 화면 12장(처음 3초는 0.5초마다)과 기록(json)을 그 폴더에 남긴다.
 */
import { chromium } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";
const [chapter, ...rest] = process.argv.slice(2);
if (!chapter) { console.error("usage: world-motion.mjs <chapter> [seconds] [--out dir] [--port 5191]"); process.exit(1); }
const opt = (name, fallback) => { const i = rest.indexOf(`--${name}`); return i >= 0 ? rest[i + 1] : fallback; };
const secs = rest[0] && !rest[0].startsWith("--") ? rest[0] : "24";
const D = opt("out", "");
if (D) mkdirSync(D, { recursive: true });
const browser = await chromium.launch({ args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] });
const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
// 기록기는 화면이 새로 불려도(개발 서버가 고친 파일을 다시 내줄 때) 다시 심기도록 처음 스크립트로 넣고, 기록은 0.5초마다 걷어 온다
await page.addInitScript(() => {
  localStorage.setItem("esp32-blocklab:3d", "on");
  const log = (window.__log = []);
  const tick = () => {
    const w = window.__world;
    if (w) {
      const f = {};
      for (const [k, v] of Object.entries(w.runtime.facts)) if (typeof v === "number" || typeof v === "boolean" || typeof v === "string") f[k] = v;
      log.push({ at: Date.now(), running: w.store.getState().running, f });
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
});
await page.goto(`http://localhost:${opt("port", "5191")}/#/world/${chapter}`);
await page.waitForSelector('[data-testid="world"] canvas', { timeout: 20000 });
const t0 = Date.now(), log = [];
const take = async () => { const part = await page.evaluate(() => (window.__log ?? []).splice(0)).catch(() => []); for (const r of part) log.push({ t: r.at - t0, running: r.running, f: r.f }); };
const wait = async (ms) => { for (const end = Date.now() + ms; Date.now() < end;) { await page.waitForTimeout(Math.min(500, Math.max(1, end - Date.now()))); await take(); } };
for (let i = 0; i < 12; i++) { await wait(i < 6 ? 500 : 2500); if (D) await page.screenshot({ path: `${D}/m-${chapter}-${String(i).padStart(2, "0")}.png` }); }
await wait(Math.max(0, Number(secs) * 1000 - 18000));
if (D) writeFileSync(`${D}/m-${chapter}.json`, JSON.stringify(log));
// 요약: 숫자 사실마다 범위 · 한 화면에서 가장 크게 뛴 값
const keys = new Set(); for (const r of log) for (const k of Object.keys(r.f)) keys.add(k);
const out = [`${chapter}: frames ${log.length}, ${log[0]?.t}..${log.at(-1)?.t} ms, errors ${errors.length}`];
for (const k of keys) {
  const vs = log.map((r) => r.f[k]).filter((v) => typeof v === "number");
  if (vs.length < 10) { const u = [...new Set(log.map((r) => String(r.f[k])))]; out.push(`  ${k.padEnd(14)} values: ${u.slice(0, 8).join(" | ")}`); continue; }
  let min = Infinity, max = -Infinity, jump = 0, at = 0;
  for (let i = 0; i < log.length; i++) { const v = log[i].f[k]; if (typeof v !== "number") continue; min = Math.min(min, v); max = Math.max(max, v); const p = log[i - 1]?.f[k]; if (typeof p === "number" && Math.abs(v - p) > jump) { jump = Math.abs(v - p); at = log[i].t; } }
  const range = max - min;
  out.push(`  ${k.padEnd(14)} ${min.toFixed(2)}..${max.toFixed(2)}  biggest step ${jump.toFixed(3)} (${range ? Math.round((jump / range) * 100) : 0}% of range) at ${at}ms`);
}
console.log(out.join("\n"));
await browser.close();
