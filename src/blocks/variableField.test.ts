import { afterEach, beforeAll, describe, expect, it } from "vitest";
import * as Blockly from "blockly";
import { registerBlocks } from "./index";
import { NEW_NAME_ID, NEW_NAME_LABEL } from "./variableField";

beforeAll(() => registerBlocks());

type Selectable = { onItemSelected_(menu: unknown, item: { getValue(): unknown }): void };
const pick = (field: Blockly.FieldVariable, value: string) => (field as unknown as Selectable).onItemSelected_(null, { getValue: () => value });

describe("변수 칸 메뉴 — 이 블록만 새 이름", () => {
  let ws: Blockly.Workspace;
  afterEach(() => {
    ws?.dispose();
    Blockly.dialog.setPrompt((_m, d, cb) => cb(d));
  });

  const twoLeds = () => {
    ws = new Blockly.Workspace();
    const a = ws.newBlock("esp_pin_setup");
    const b = ws.newBlock("esp_pin_setup");
    const va = a.getField("VAR") as Blockly.FieldVariable;
    const vb = b.getField("VAR") as Blockly.FieldVariable;
    va.setValue(ws.getVariableMap().createVariable("ddd").getId());
    vb.setValue(ws.getVariableMap().getVariable("ddd")!.getId());
    return { va, vb };
  };

  it("메뉴에 '이 블록만 새 이름으로…' 와 '모든 블록에서 이름 바꾸기…' 가 따로 있다", () => {
    const { va } = twoLeds();
    const options = va.getOptions(false).filter(Array.isArray) as [string, string][];
    const labels = options.map(([l]) => l);
    expect(options.some(([, id]) => id === NEW_NAME_ID)).toBe(true);
    expect(labels).toContain(NEW_NAME_LABEL);
    expect(labels).toContain("모든 블록에서 'ddd' 이름 바꾸기…");
    // 새 이름은 이름 바꾸기 바로 앞
    expect(options.findIndex(([, id]) => id === NEW_NAME_ID)).toBe(options.findIndex(([, id]) => id === "RENAME_VARIABLE_ID") - 1);
  });

  it("한 블록에서 새 이름을 주면 그 블록만 바뀐다", () => {
    const { va, vb } = twoLeds();
    Blockly.dialog.setPrompt((_m, _d, cb) => cb("led2"));
    pick(vb, NEW_NAME_ID);
    expect(va.getText()).toBe("ddd");
    expect(vb.getText()).toBe("led2");
  });

  it("이미 있는 이름을 주면 그 변수를 쓴다 (같은 이름 변수를 둘 만들지 않는다)", () => {
    const { va, vb } = twoLeds();
    ws.getVariableMap().createVariable("led");
    Blockly.dialog.setPrompt((_m, _d, cb) => cb(" led "));
    pick(vb, NEW_NAME_ID);
    expect(vb.getText()).toBe("led");
    expect(va.getText()).toBe("ddd");
    expect(ws.getVariableMap().getAllVariables().filter((v) => v.getName() === "led")).toHaveLength(1);
  });

  it("취소하면 아무것도 바뀌지 않는다", () => {
    const { va, vb } = twoLeds();
    Blockly.dialog.setPrompt((_m, _d, cb) => cb(null));
    pick(vb, NEW_NAME_ID);
    expect([va.getText(), vb.getText()]).toEqual(["ddd", "ddd"]);
  });

  it("있는 이름을 고르면 그 블록만 그 이름이 된다 (원래 동작)", () => {
    const { va, vb } = twoLeds();
    const other = ws.getVariableMap().createVariable("buzzer");
    pick(vb, other.getId());
    expect([va.getText(), vb.getText()]).toEqual(["ddd", "buzzer"]);
  });
});
