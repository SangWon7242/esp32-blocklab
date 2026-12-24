import { describe, expect, it } from "vitest";
import { EditorState } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { blankSlots, blankSlotsExtension, writeBlank } from "./blankSlots";
import { pinCommentFollow } from "./pinCommentFollow";

const start = ["import time", "", "____  # 아래를 끝없이 반복", "    led.on()", "    ____  # 1초 기다리기"].join("\n");

const make = (doc = start) => EditorState.create({ doc, extensions: blankSlotsExtension(start) });
const write = (state: EditorState, line: number, value: string) => state.update(writeBlank(state, start, line, value)!).state;
const texts = (state: EditorState) => blankSlots(state, start).map((s) => [s.line, s.text]);

describe("blankSlots", () => {
  it("시작 코드의 ____ 줄이 빈칸 자리다 (코드 부분만, 들여쓰기 · 힌트 주석은 밖)", () => {
    const state = make();
    const slots = blankSlots(state, start);
    expect(texts(state)).toEqual([[3, null], [5, null]]);
    expect(state.sliceDoc(slots[1].from, slots[1].to)).toBe("____");
  });

  it("칸에 쓴 글이 그 줄에 들어간다 (들여쓰기 · 주석은 그대로)", () => {
    const state = write(write(make(), 3, "while True:"), 5, "time.sleep(1)");
    expect(state.doc.line(3).text).toBe("while True:  # 아래를 끝없이 반복");
    expect(state.doc.line(5).text).toBe("    time.sleep(1)  # 1초 기다리기");
    expect(texts(state)).toEqual([[3, "while True:"], [5, "time.sleep(1)"]]);
  });

  it("치는 중의 띄어쓰기 · # · 한글이 그대로 남는다", () => {
    for (const value of ["while ", "  x", "a # b", 'print("안녕")', "한", "하ㄴ"]) {
      const state = write(make(), 5, value);
      expect(blankSlots(state, start)[1].text).toBe(value);
      expect(state.doc.line(5).text).toBe(`    ${value}  # 1초 기다리기`);
    }
  });

  it("다 지우면(띄어쓰기만 남아도) 다시 ____ 빈칸이 된다", () => {
    const filled = write(make(), 5, "time.sleep(1)");
    for (const value of ["", "   "]) {
      const state = write(filled, 5, value);
      expect(state.doc.line(5).text).toBe("    ____  # 1초 기다리기");
      expect(blankSlots(state, start)[1].text).toBeNull();
    }
  });

  it("핀 번호를 고쳐 주석이 따라 바뀌어도 칸 글은 그대로다", () => {
    const pinStart = "____  # 13번 LED";
    let state = EditorState.create({ doc: pinStart, extensions: [pinCommentFollow(), blankSlotsExtension(pinStart)] });
    state = state.update(writeBlank(state, pinStart, 1, "led = Pin(13, Pin.OUT)")!).state;
    state = state.update(writeBlank(state, pinStart, 1, "led = Pin(15, Pin.OUT)")!).state;
    expect(state.doc.toString()).toBe("led = Pin(15, Pin.OUT)  # 15번 LED");
    expect(blankSlots(state, pinStart)[0].text).toBe("led = Pin(15, Pin.OUT)");
  });

  it("줄 수가 달라지면 지금 ____ 가 남은 줄만", () => {
    const doc = `${start.replace("____  # 아래", "while True:  # 아래")}\nprint(1)`;
    expect(blankSlots(EditorState.create({ doc }), start).map((s) => s.line)).toEqual([5]);
  });

  it("편집기에서 직접 치기 · 지우기 · 줄 바꿈은 막힌다 (칸으로만 고친다)", () => {
    const state = make();
    for (const userEvent of ["input.type", "input.type.compose", "delete.backward", "input.indent", "move.drop"]) {
      expect(state.update({ changes: { from: 0, to: 1, insert: "x" }, userEvent }).state.doc.toString()).toBe(start);
    }
  });

  it("사용자 입력이 아닌 바꿈(처음 코드로 같은 바깥 값)은 막지 않는다", () => {
    expect(make().update({ changes: { from: 0, to: 1 } }).state.doc.toString()).toBe(start.slice(1));
  });

  it("줄 수가 같으면 코드는 편집 불가, 달라진 옛 코드는 고칠 수 있다", () => {
    expect(make().facet(EditorView.editable)).toBe(false);
    expect(make(`${start}\nprint(1)`).facet(EditorView.editable)).toBe(true);
  });
});
