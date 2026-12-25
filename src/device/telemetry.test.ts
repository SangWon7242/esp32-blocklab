import { describe, expect, it } from "vitest";
import { listenTelemetry, TELEMETRY_MARK, TelemetryFilter, telemetryPrologue, telemetrySession } from "./telemetry";

describe("TelemetryFilter", () => {
  it("값 줄은 걸러 내고 나머지 글은 그대로 둔다", () => {
    const f = new TelemetryFilter();
    const r = f.push(`12\r\n${TELEMETRY_MARK}12|1\r\n13\r\n`);
    expect(r.text).toBe("12\r\n13\r\n");
    expect(r.frames).toEqual([["12", "1"]]);
  });

  it("빈칸은 null (아직 그 이름이 없다)", () => {
    const r = new TelemetryFilter().push(`${TELEMETRY_MARK}|8118|\n`);
    expect(r.frames).toEqual([[null, "8118", null]]);
  });

  it("줄 가운데에서 끊겨 와도 이어 붙인다", () => {
    const f = new TelemetryFilter();
    const line = `${TELEMETRY_MARK}31|0\r\n`;
    let text = "";
    const frames = [];
    for (const ch of `ab${line}cd`) {
      const r = f.push(ch);
      text += r.text;
      frames.push(...r.frames);
    }
    expect(text + f.flush()).toBe("abcd");
    expect(frames).toEqual([["31", "0"]]);
  });

  it("머리 글자로 시작해도 값 줄이 아니면 학생 글이다", () => {
    const f = new TelemetryFilter();
    const r = f.push("\x1ehello\n");
    expect(r.text + f.flush()).toBe("\x1ehello\n");
    expect(r.frames).toEqual([]);
  });

  it("줄 끝이 오지 않으면 붙잡아 둔 것을 끝날 때 내보낸다", () => {
    const f = new TelemetryFilter();
    expect(f.push(`${TELEMETRY_MARK}1|2`)).toEqual({ text: "", frames: [] });
    expect(f.flush()).toBe(`${TELEMETRY_MARK}1|2`);
    expect(f.flush()).toBe("");
  });
});

describe("telemetryPrologue", () => {
  it("식과 지울 이름을 넣고, 한 개짜리도 튜플로 쓴다", () => {
    const code = telemetryPrologue(["d"]);
    expect(code).toContain("for _bl_n in ('d',):");
    expect(code).toContain("_BL = ('d',)");
    expect(code).toContain("period=300");
  });

  it("같은 이름은 한 번만 지우고 따옴표는 피한다", () => {
    const code = telemetryPrologue(["led.value()", "led.value()", "x['a']"], 500);
    expect(code).toContain("for _bl_n in ('led', 'x'):");
    expect(code).toContain("'x[\\'a\\']'");
    expect(code).toContain("period=500");
  });
});

describe("listenTelemetry", () => {
  it("듣는 쪽이 없으면 세션이 없다", () => {
    expect(telemetrySession()).toBeNull();
  });

  it("같은 식을 듣는 모두에게 값을 넘긴다 — 실행 도중에 듣기 시작한 쪽에게도", () => {
    const got: string[] = [];
    const stopA = listenTelemetry({ exprs: ["d"], onFrame: () => got.push("a"), onEnd: () => got.push("a-end") });
    const run = telemetrySession()!;
    expect(run.exprs).toEqual(["d"]);
    const stopB = listenTelemetry({ exprs: ["d"], onFrame: () => got.push("b") });
    const stopC = listenTelemetry({ exprs: ["x"], onFrame: () => got.push("c") });
    run.onFrame(["1"]);
    expect(got).toEqual(["a", "b"]);
    stopA();
    run.onFrame(["2"]);
    run.onEnd?.();
    expect(got).toEqual(["a", "b", "b"]);
    stopB();
    stopC();
    expect(telemetrySession()).toBeNull();
  });
});
