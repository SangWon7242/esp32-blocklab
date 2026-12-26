import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { SITE_CHAPTERS, worldFor, worldKind } from "./registry";

describe("수업에서 크게 열어 볼 수 있는 것", () => {
  it("현장 모형이 있는 챕터 목록은 현장 모형 파일의 목록과 같다", () => {
    // 현장 모형 파일은 3D 조각을 통째로 끌어오므로 글로 읽어 번호만 뽑는다
    const src = readFileSync("src/app/track/wiring3d/diorama/index.tsx", "utf8");
    const body = src.slice(src.indexOf("const SPECS"), src.indexOf("const num ="));
    const keys = [...body.matchAll(/^ {2}"(\d+)":/gm)].map((m) => m[1]).sort();
    expect(keys.length).toBeGreaterThan(20);
    expect([...SITE_CHAPTERS].sort()).toEqual(keys);
  });

  it("정규 수업과 체험 수업에 모두 월드가 있다", () => {
    const ids = readdirSync("content/chapters").filter(id=>/^\d+-/.test(id));
    expect(ids.length).toBeGreaterThanOrEqual(61);
    for (const id of ids) expect(worldKind(id),id).toBe("world");
    expect(worldFor("38-disaster-alarm")).toBe("fire-alarm");
    expect(worldKind(undefined)).toBeNull();
    expect(worldKind("없는-수업")).toBeNull();
  });

  it("자율 프로젝트: 관련 있는 장면이 있으면 world, 없으면 그 프로젝트의 현장 모형(site)", () => {
    expect(worldKind("mix-ultrasonic-servo")).toBe("world");
    expect(worldKind("mix-flame-buzzer")).toBe("world");
    expect(worldFor("mix-soil-relay")).toBeNull();
    expect(worldKind("mix-soil-relay")).toBe("site");
  });
});
