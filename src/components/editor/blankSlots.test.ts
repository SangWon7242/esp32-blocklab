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

  it("칸 밖은 고칠 수 없다: 지우기 · Tab 들여쓰기 · 줄 바꿈은 막힌다", () => {
    const state = EditorState.create({ doc: start, extensions: blankSlotsExtension(start) });
    expect(state.update({ changes: { from: 0, to: 1 }, userEvent: "delete.backward" }).state.doc.toString()).toBe(start);
    const line4 = state.doc.line(4);
    expect(state.update({ changes: { from: line4.from, insert: "    " }, userEvent: "input.indent" }).state.doc.toString()).toBe(start);
    const slot = blankSlots(state, start)[0];
    expect(state.update({ changes: { from: slot.from, to: slot.to, insert: "a\nb" }, userEvent: "input.type" }).state.doc.toString()).toBe(start);
  });

  it("빈 칸 옆에서 글을 치면 ____ 를 통째로 바꾼다 (____ 가 남지 않는다)", () => {
    let state = EditorState.create({ doc: start, extensions: blankSlotsExtension(start) });
    const slot = blankSlots(state, start)[1];
    state = state.update({ changes: { from: slot.from, insert: "t" }, userEvent: "input.type" }).state;
    expect(state.doc.line(5).text).toBe("    t  # 1초 기다리기");
    expect(state.selection.main.head).toBe(slot.from + 1);
    state = state.update({ changes: { from: slot.from + 1, insert: "ime.sleep(1)" }, userEvent: "input.type" }).state;
    expect(state.doc.line(5).text).toBe("    time.sleep(1)  # 1초 기다리기");
  });

  it("빈 칸을 고른 채 글을 한꺼번에 넣어도 커서는 그 글 끝에 있다", () => {
    let state = EditorState.create({ doc: start, extensions: blankSlotsExtension(start) });
    const slot = blankSlots(state, start)[0];
    state = state.update({ changes: { from: slot.from, to: slot.to, insert: "while True:" }, selection: { anchor: slot.from + 11 }, userEvent: "input.type" }).state;
    expect(state.doc.line(3).text).toBe("while True:  # 아래를 끝없이 반복");
    expect(state.selection.main.head).toBe(slot.from + "while True:".length);
  });

  it("칸 안 글 뒤 띄어쓰기 자리에도 이어 쓸 수 있다 (while True: 처럼)", () => {
    let state = EditorState.create({ doc: start.replace("____  # 아래", "while  # 아래"), extensions: blankSlotsExtension(start) });
    const slot = blankSlots(state, start)[0];
    state = state.update({ changes: { from: slot.to + 1, insert: "True:" }, userEvent: "input.type" }).state;
    expect(state.doc.line(3).text).toBe("while True: # 아래를 끝없이 반복");
  });

  it("사용자 입력이 아닌 바꿈(처음 코드로 · 되돌리기)은 막지 않는다", () => {
    const state = EditorState.create({ doc: start, extensions: blankSlotsExtension(start) });
    expect(state.update({ changes: { from: 0, to: 1 } }).state.doc.toString()).toBe(start.slice(1));
  });
});

