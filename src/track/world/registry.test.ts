import { readFileSync } from "node:fs";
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

  it("전용 월드 → world, 현장 모형만 → site, 회로뿐 → null", () => {
    expect(worldKind("01-led")).toBe("world");
    expect(worldKind("10-auto-door")).toBe("world");
    expect(worldKind("49-auto-blind")).toBe("world");
    expect(worldFor("38-disaster-alarm")).toBe("fire-alarm");
    expect(worldKind("40-crosswalk")).toBe("site");
    expect(worldKind("46-parking-spots")).toBe("site");
    // 회로뿐인 수업: 열어도 브레드보드만 보이므로 단추를 내지 않는다
    expect(worldKind("03-traffic-light")).toBeNull();
    expect(worldKind("12-melody-buzzer")).toBeNull();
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
