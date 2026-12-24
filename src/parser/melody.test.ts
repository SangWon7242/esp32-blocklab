/// <reference types="node" />
import { readFileSync } from "node:fs";
import { join } from "node:path";
import * as Blockly from "blockly";
import { describe, expect, it } from "vitest";
import { registerBlocks } from "@/blocks";
import { workspaceJsonToCode } from "@/codegen";
import { codeToBlocks, normalizeCode } from "./index";

const source = readFileSync(join(__dirname, "melody.fixture.py"), "utf8");

describe("멜로디 코드 (사전·묶음·두 값 반복·기본값·이름 인자)", () => {
  const first = codeToBlocks(source);
  if (!first.ok) throw new Error(first.error.message);
  const code = workspaceJsonToCode(first.json);

  it("코드 칸 없이 모두 블록이 된다", () => {
    expect(first.unparsed).toEqual([]);
    expect(JSON.stringify(first.json)).not.toMatch(/code_(stmt|expr)/);
  });

  it("생성 코드를 다시 읽어도 같다", () => {
    const again = codeToBlocks(code);
    if (!again.ok) throw new Error(again.error.message);
    expect(again.unparsed).toEqual([]);
    expect(workspaceJsonToCode(again.json)).toBe(code);
  });

  it("내용 줄이 하나도 빠지지 않는다 (따옴표와 함수 위치만 다르다)", () => {
    const lines = (text: string) => normalizeCode(text).map((l) => l.replace(/'/g, '"')).sort();
    expect(lines(code)).toEqual(lines(source));
  });

  it("블록마다 뜻이 드러난다", () => {
    const json = JSON.stringify(first.json);
    for (const type of ["dev_beeper_connect", "dict_create", "dict_get", "flow_for_pair", "list_create_items", "tuple_make", "dev_beeper_play", "dev_beeper_stop", "dev_beeper_deinit"]) expect(json).toContain(`"${type}"`);
    expect(json).toContain('"defaults":["var_tempo"]');
    expect(json).toContain('"kw":[1]');
  });
});

describe("함수 기본값·이름 인자", () => {
  const roundTrip = (src: string) => {
    const r = codeToBlocks(src);
    if (!r.ok) throw new Error(r.error.message);
    expect(r.unparsed).toEqual([]);
    expect(workspaceJsonToCode(r.json)).toBe(src);
  };

  it("기본값이 있는 인자는 비워 두고 부를 수 있고, 값을 돌려주는 함수도 같다", () => {
    roundTrip("def show(text, times=1):\n    print(text * times)\n\n\nshow(\"a\")\nshow(\"a\", 2)\nshow(\"a\", times=3)\n");
    roundTrip("def add(a, b=2, c=3):\n    return a + b + c\n\n\nx = add(1, c=5)\n");
  });

  it("빠지면 안 되는 인자가 빠진 호출은 코드로 남는다", () => {
    const r = codeToBlocks("def add(a, b=2):\n    return a\n\n\nx = add(b=1)\n");
    expect(r.ok && r.unparsed.map((u) => u.text)).toEqual(["add(b=1)"]);
  });

  it("LED 밝기 조절의 같은 두 줄은 부저로 보지 않는다", () => {
    const r = codeToBlocks("from machine import Pin, PWM\n\nled = PWM(Pin(2))\nled.duty(0)\n");
    expect(r.ok && JSON.stringify(r.json)).not.toContain("dev_beeper");
  });

  it("새 함수 블록에 Blockly 안내 글이 주석으로 붙지 않는다", () => {
    registerBlocks();
    const ws = new Blockly.Workspace(new Blockly.Options({ comments: true }));
    for (const type of ["procedures_defnoreturn", "procedures_defreturn"]) expect(ws.newBlock(type).getCommentText()).toBeFalsy();
    ws.dispose();
  });
});
