// 그림 배선도의 신호 흐름: 선마다 흐르는 쪽 화살표 · 차례 번호 · 아래 범례.
// 역할(전원 · 입력 · 출력 · GND)과 방향은 3D 시뮬레이션과 같은 코드(src/track/sim/flow.ts)가 장면에서 읽는다 — 그림과 3D 가 늘 같다.
import { buildSync } from "esbuild";
import { join } from "node:path";

/** 3D 와 같은 색 (src/app/track/wiring3d/flowMarks.tsx ROLE_COLOR) */
export const ROLE_COLOR = { power: "#e03131", in: "#0ca678", out: "#1c7ed6", ground: "#495057" };
const ROLE_SHORT = { power: "전원", in: "부품 → ESP32", out: "ESP32 → 부품", ground: "GND 로 돌아옴" };

let flowMod = null;
/** src/track/sim/flow.ts 를 한 번 묶어 불러온다 (타입스크립트 → 자바스크립트) */
async function loadFlow() {
  if (flowMod) return flowMod;
  const out = buildSync({ entryPoints: [join(import.meta.dirname, "../../src/track/sim/flow.ts")], bundle: true, format: "esm", platform: "neutral", write: false, logLevel: "error" });
  flowMod = await import(`data:text/javascript;base64,${Buffer.from(out.outputFiles[0].text).toString("base64")}`);
  return flowMod;
}

const r1 = (n) => Math.round(n * 10) / 10;
/** 13px 글자 폭 어림 (한글 13 · 영문 숫자 7.6 · 빈칸 · 화살표) */
const textWidth = (s) => [...s].reduce((n, c) => n + (/[가-힣]/.test(c) ? 13 : c === " " ? 3.6 : c === "→" ? 13 : 7.6), 0);
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

/** 점들(길) 위 t(0~1, 길이 비율) 자리와 그 자리의 방향 */
function along(pts, t) {
  const lens = pts.slice(1).map((p, i) => dist(pts[i], p));
  const total = lens.reduce((a, b) => a + b, 0);
  let rest = t * total;
  for (let i = 0; i < lens.length; i++) {
    if (rest <= lens[i] || i === lens.length - 1) {
      const a = pts[i], b = pts[i + 1], f = lens[i] ? Math.min(1, rest / lens[i]) : 0;
      return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, dx: (b.x - a.x) / (lens[i] || 1), dy: (b.y - a.y) / (lens[i] || 1), total };
    }
    rest -= lens[i];
  }
  return { x: pts[0].x, y: pts[0].y, dx: 1, dy: 0, total };
}

/** 길 위 t 자리에 흐르는 쪽을 가리키는 세모 (흰 테두리) */
function arrowAt(pts, t, color) {
  const p = along(pts, t);
  const len = Math.hypot(p.dx, p.dy) || 1, ux = p.dx / len, uy = p.dy / len;
  const L = 7, Wd = 5.5;
  const tip = { x: p.x + ux * L, y: p.y + uy * L };
  const b1 = { x: p.x - ux * L * 0.6 - uy * Wd, y: p.y - uy * L * 0.6 + ux * Wd };
  const b2 = { x: p.x - ux * L * 0.6 + uy * Wd, y: p.y - uy * L * 0.6 - ux * Wd };
  return `<polygon points="${[tip, b1, b2].map((q) => `${r1(q.x)},${r1(q.y)}`).join(" ")}" fill="${color}" stroke="#ffffff" stroke-width="1.6"/>`;
}

/**
 * 장면(scene: 그 그림을 그리며 모은 것, 선마다 pts)과 SVG → 화살표 · 번호 · 범례를 넣은 SVG.
 * 범례 한 줄만큼 그림 높이가 늘어난다 (3D 장면 height 는 늘기 전 값을 쓴다).
 */
export async function addFlow(svg, scene) {
  const { readFlow } = await loadFlow();
  const { wires, steps } = readFlow(scene);
  if (!steps.length) return svg;
  const marks = [];
  const badges = [];
  for (const f of wires) {
    const w = scene.wires[f.wire];
    if (!w.pts || w.pts.length < 2) continue;
    // 길의 첫 점이 선의 to 쪽이면 뒤집어 from → to 로 맞춘 뒤, 흐르는 쪽으로
    let pts = dist(w.pts[0], w.from) <= dist(w.pts[0], w.to) ? w.pts : [...w.pts].reverse();
    if (!f.forward) pts = [...pts].reverse();
    const color = ROLE_COLOR[f.role];
    const total = along(pts, 0).total;
    if (total < 24) continue;
    const ts = total < 90 ? [0.62] : [0.3, 0.74];
    for (const t of ts) marks.push(arrowAt(pts, t, color));
    // 번호표: 길 가운데, 다른 번호표와 겹치면 길을 따라 조금 옮긴다
    let spot = null;
    for (const t of [0.5, 0.42, 0.58, 0.36, 0.64, 0.2, 0.86]) {
      const p = along(pts, t);
      if (badges.every((b) => dist(b, p) > 19)) { spot = p; break; }
    }
    spot ??= along(pts, 0.5);
    badges.push({ x: spot.x, y: spot.y, n: f.step, color });
  }
  const badgeSvg = badges.map((b) => `<circle cx="${r1(b.x)}" cy="${r1(b.y)}" r="8.5" fill="${b.color}" stroke="#ffffff" stroke-width="2"/><text x="${r1(b.x)}" y="${r1(b.y) + 0.5}" text-anchor="middle" dominant-baseline="central" font-size="11" font-weight="700" fill="#ffffff" stroke="none">${b.n}</text>`);

  // 범례: 그림 맨 아래 한 줄 — 「신호 흐름 ① 전원 → ② 부품 → ESP32 → …」
  const m = /viewBox="0 0 (\d+) (\d+)"/.exec(svg);
  const W = Number(m[1]), H = Number(m[2]);
  const y = H + 16;
  const legend = [`<text x="16" y="${y}" dominant-baseline="central" font-size="13" font-weight="700" fill="currentColor" stroke="none">신호 흐름</text>`];
  let x = 88;
  steps.forEach((s, i) => {
    legend.push(`<circle cx="${x + 8}" cy="${y}" r="8.5" fill="${ROLE_COLOR[s.role]}" stroke="#ffffff" stroke-width="2"/><text x="${x + 8}" y="${y + 0.5}" text-anchor="middle" dominant-baseline="central" font-size="11" font-weight="700" fill="#ffffff" stroke="none">${s.step}</text>`);
    const label = ROLE_SHORT[s.role];
    legend.push(`<text x="${x + 21}" y="${y}" dominant-baseline="central" font-size="13" fill="currentColor" stroke="none">${label}</text>`);
    x += 21 + textWidth(label) + (i < steps.length - 1 ? 34 : 0);
    if (i < steps.length - 1) legend.push(`<text x="${x - 17}" y="${y}" text-anchor="middle" dominant-baseline="central" font-size="13" fill="currentColor" fill-opacity="0.45" stroke="none">→</text>`);
  });
  const overlay = `<g data-flow="signal">\n  ${[...marks, ...badgeSvg].join("\n  ")}\n  </g>\n  <g data-flow="legend">${legend.join("")}</g>\n`;
  return svg.replace(/viewBox="0 0 (\d+) (\d+)"/, `viewBox="0 0 ${W} ${H + 32}"`).replace(/<\/svg>\s*$/, `  ${overlay}</svg>\n`);
}
