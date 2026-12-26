#!/usr/bin/env node
/*
 * 체험 월드 화면 빠르기 재기 (개발 서버가 떠 있어야 한다).
 *   node scripts/world-perf.mjs [--port 5191] [--size 1366x768] [--seconds 8] [--dpr 2] [--throttle 4] [--software] [챕터 id …]
 * --dpr: 화면 배율 (레티나 2). --throttle: CPU 를 그 배수만큼 느리게 (GPU 는 그대로 — 느린 CPU 만 흉내 낸다).
 * 이 기기의 GPU 로 그린다 (macOS: Metal). --software 는 GPU 없는 기기(소프트웨어 렌더링)를 흉내 낸다.
 * 재는 것: requestAnimationFrame 이 불린 횟수(브라우저가 실제로 그린 화면 수), 가장 길었던 화면 간격, 품질 단계(0 해상도 2배 · 1 1.5배 · 2 1배 · 3 그림자 끔 · 4 0.75배 — 헤드리스는 화면 배율이 1 이라 2 에서 시작한다).
 * 헤드리스 브라우저는 초당 60 화면이 위쪽 끝이다. 잰 값만 적는다 — 다른 기기의 값은 그 기기에서 다시 잰다.
 */
import { chromium } from "@playwright/test";

const args = process.argv.slice(2);
const opt = (name, fallback) => { const i = args.indexOf(`--${name}`); return i >= 0 ? args[i + 1] : fallback; };
const flags = new Set(["--port", "--size", "--seconds", "--dpr", "--throttle"]);
const chapters = args.filter((a, i) => !a.startsWith("--") && !flags.has(args[i - 1]));
const list = chapters.length ? chapters : ["01-led", "10-auto-door", "49-auto-blind", "mix-ultrasonic-servo", "mix-flame-buzzer"];
const [w, h] = opt("size", "1366x768").split("x").map(Number);
const seconds = Number(opt("seconds", "8"));
const software = args.includes("--software");
const dpr = Number(opt("dpr", "1")), throttle = Number(opt("throttle", "1"));
const browser = await chromium.launch({ args: software ? ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] : ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] });
console.log(`크기 ${w}×${h} · 배율 ${dpr} · CPU ${throttle}배 느리게 · ${seconds}초 · ${software ? "소프트웨어 렌더링" : "GPU"}`);
for (const chapter of list) {
  const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: dpr });
  if (throttle > 1) await (await page.context().newCDPSession(page)).send("Emulation.setCPUThrottlingRate", { rate: throttle });
  await page.addInitScript(() => localStorage.setItem("esp32-blocklab:3d", "on"));
  await page.goto(`http://localhost:${opt("port", "5191")}/#/world/${chapter}`);
  await page.waitForSelector('[data-testid="world"] canvas', { timeout: 60000 });
  await page.waitForTimeout(5000); // 장면을 다 받고 품질이 자리 잡을 때까지
  const r = await page.evaluate((ms) => new Promise((done) => {
    let frames = 0, worst = 0, last = performance.now();
    const start = last;
    const tick = (now) => {
      frames += 1; worst = Math.max(worst, now - last); last = now;
      if (now - start < ms) requestAnimationFrame(tick);
      else {
        const gl = document.querySelector('[data-testid="world"] canvas').getContext("webgl2");
        const info = gl?.getExtension("WEBGL_debug_renderer_info");
        done({ fps: Math.round((frames / (now - start)) * 10000) / 10, worst: Math.round(worst), quality: window.__world?.runtime?.quality ?? null, renderer: info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : "" });
      }
    };
    requestAnimationFrame(tick);
  }), seconds * 1000);
  console.log(`${chapter.padEnd(24)} ${String(r.fps).padStart(5)} FPS · 가장 긴 간격 ${r.worst}ms · 품질 단계 ${r.quality}${r.renderer ? ` · ${r.renderer}` : ""}`);
  await page.close();
}
await browser.close();
