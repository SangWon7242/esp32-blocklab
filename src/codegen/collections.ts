/** 묶음·리스트·사전 블록의 코드. 리스트와 사전은 코드에서 읽은 줄 모양(rows)이 지금 항목 수와 맞으면 그대로, 아니면 한 줄에 하나씩 */
import type * as Blockly from "blockly";
import { Order } from "blockly/python";
import type { ItemsBlock } from "@/blocks/mutators/items";
import type { MicroPythonGenerator } from "./generator";

type Gen = MicroPythonGenerator;
const value = (block: Blockly.Block, gen: Gen, name: string, order: number, fallback: string) => gen.valueToCode(block, name, order) || fallback;
const varName = (block: Blockly.Block, gen: Gen) => gen.getVariableName(block.getFieldValue("VAR"));

function literal(block: Blockly.Block, gen: Gen, open: string, close: string, items: string[]): string {
  const { inline, rows, trailing } = (block as ItemsBlock).layout_;
  if (!items.length || inline) return `${open}${items.join(", ")}${close}`;
  const fits = rows && rows.reduce((a, b) => a + b, 0) === items.length;
  let at = 0;
  const lines = (fits ? rows : items.map(() => 1)).map((n) => gen.INDENT + items.slice(at, (at += n)).join(", "));
  return `${open}\n${lines.join(",\n")}${trailing ? "," : ""}\n${close}`;
}

const count = (block: Blockly.Block) => Array.from({ length: (block as ItemsBlock).itemCount_ }, (_, i) => i);

export function registerCollectionGenerators(gen: Gen): void {
  const f = gen.forBlock;
  f["tuple_make"] = (block, g) => [`(${count(block).map((i) => value(block, g as Gen, `ITEM${i}`, Order.NONE, "0")).join(", ")})`, Order.ATOMIC];
  f["list_create_items"] = (block, g) => {
    const items = count(block).map((i) => value(block, g as Gen, `ITEM${i}`, Order.NONE, "0"));
    return `${varName(block, g as Gen)} = ${literal(block, g as Gen, "[", "]", items)}\n`;
  };
  f["dict_create"] = (block, g) => {
    const items = count(block).map((i) => `${value(block, g as Gen, `KEY${i}`, Order.NONE, '""')}: ${value(block, g as Gen, `VAL${i}`, Order.NONE, "0")}`);
    return `${varName(block, g as Gen)} = ${literal(block, g as Gen, "{", "}", items)}\n`;
  };
  f["dict_get"] = (block, g) => [`${varName(block, g as Gen)}[${value(block, g as Gen, "KEY", Order.NONE, '""')}]`, Order.MEMBER];
}
