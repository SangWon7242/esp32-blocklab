import { describe, expect, it } from "vitest";
import { EditorState } from "@codemirror/state";
import { blankSlots, blankSlotsExtension } from "./blankSlots";

const start = ["import time", "", "____  # 아래를 끝없이 반복", "    led.on()", "    ____  # 1초 기다리기"].join("\n");

describe("blankSlots", () => {
  it("시작 코드의 ____ 줄이 빈칸 자리다 (코드 부분만, 들여쓰기 · 힌트 주석은 밖)", () => {
    const state = EditorState.create({ doc: start });
    const slots = blankSlots(state, start);
    expect(slots.map((s) => [s.line, s.text])).toEqual([[3, null], [5, null]]);
    expect(state.sliceDoc(slots[1].from, slots[1].to)).toBe("____");
  });

  it("채운 뒤에도 줄 수가 같으면 그 자리를 채운 칸으로 본다", () => {
    const doc = start.replace("____  # 아래", "while True:  # 아래");
    const slots = blankSlots(EditorState.create({ doc }), start);
    expect(slots.map((s) => [s.line, s.text])).toEqual([[3, "while True:"], [5, null]]);
  });

  it("줄 수가 달라지면 지금 ____ 가 남은 줄만", () => {
    const doc = `${start.replace("____  # 아래", "while True:  # 아래")}\nprint(1)`;
    const slots = blankSlots(EditorState.create({ doc }), start);
    expect(slots.map((s) => s.line)).toEqual([5]);
  });

  it("들여쓰기까지 지운 빈칸을 원래 들여쓰기로 복원한다", () => {
    const filled = start.replace("    ____  # 1초", "    time.sleep(1)  # 1초");
    let state = EditorState.create({ doc: filled, extensions: blankSlotsExtension(start) });
    const line = state.doc.line(5);
    state = state.update({ changes: { from: line.from, to: line.from + "    time.sleep(1)".length } }).state;
    expect(state.doc.line(5).text).toBe("    ____  # 1초 기다리기");
  });

  it("직접 쓴 칸을 다 지우면 그 자리가 다시 ____ 빈칸이 된다 (같은 거래에서 앞 줄이 길어져도 제자리)", () => {
    const filled = start.replace("    ____  # 1초", "    time.sleep(1)  # 1초");
    let state = EditorState.create({ doc: filled, extensions: blankSlotsExtension(start) });
    const from = state.doc.line(5).from + 4;
    state = state.update({ changes: [{ from: 0, to: 1, insert: "ii" }, { from, to: from + "time.sleep(1)".length }] }).state;
    expect(state.doc.line(1).text).toBe("iimport time");
    expect(state.doc.line(5).text).toBe("    ____  # 1초 기다리기");
  });
});
