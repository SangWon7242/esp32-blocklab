import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { Scene3D } from "@/track/wiring3d";
import { canUseGlbBreadboard } from "./breadboardGlb";

/*
 * 모든 수업의 3D 브레드보드는 선생님이 모델링한 실물 400칸 브레드보드(breadboard_400.glb)로 그린다.
 * 손으로 그린 브레드보드로 떨어지는 배선도(30열 넘음 · 구멍 간격이 다름 등)가 새로 생기면 여기서 막는다 —
 * 그때는 배선 스크립트(scripts/wiring/chapters)에서 브레드보드를 30열 안으로 다시 짠다.
 */
const CHAPTERS = join(process.cwd(), "content/chapters");

function scenes(): [string, Scene3D][] {
  const out: [string, Scene3D][] = [];
  for (const ch of readdirSync(CHAPTERS)) {
    let files: string[] = [];
    try {
      files = readdirSync(join(CHAPTERS, ch, "images")).filter((f) => f.endsWith(".3d.json"));
    } catch {
      continue;
    }
    for (const f of files) out.push([`${ch}/${f}`, JSON.parse(readFileSync(join(CHAPTERS, ch, "images", f), "utf8")) as Scene3D]);
  }
  return out;
}

describe("3D 브레드보드는 모두 실물 모델", () => {
  const all = scenes();

  it("배선도 장면이 있다", () => {
    expect(all.length).toBeGreaterThan(100);
  });

  it("모든 장면의 브레드보드(+ − 줄 띠 포함)를 모델로 그릴 수 있다", () => {
    const fallback = all.flatMap(([name, s]) => s.breadboards.map((bb, i) => ({ name: `${name}#${i}`, ok: canUseGlbBreadboard(bb) }))).filter((b) => !b.ok);
    expect(fallback.map((b) => b.name)).toEqual([]);
  });

  it("+ − 줄 띠도 모델로 그린다", () => {
    const strips = all.flatMap(([, s]) => s.breadboards.filter((bb) => bb.holes.length === 0));
    expect(strips.length).toBeGreaterThan(0);
    for (const bb of strips) expect(canUseGlbBreadboard(bb)).toBe(true);
  });
});
