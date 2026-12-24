/** 묶음(튜플) · 항목을 한 줄씩 놓는 리스트 · 사전(딕셔너리) 블록. 항목 수는 블록의 [−][+] 로 바꾼다 (mutators/items.ts) */
import { registerItemsMutator } from "../mutators/items";

const num = { type: "math_number", fields: { NUM: 0 } };
const text = { type: "text", fields: { TEXT: "" } };

export function registerCollectionMutators(): void {
  registerItemsMutator("tuple_items", {
    min: 2,
    initial: 2,
    header: (block) => block.inputList[0],
    add: (block, i) => { const input = block.appendValueInput(`ITEM${i}`); if (i > 0) input.appendField(","); },
    remove: (block, i) => block.removeInput(`ITEM${i}`),
    tail: (block) => block.appendDummyInput("TAIL").appendField(")"),
    shadows: (i) => ({ [`ITEM${i}`]: num }),
  });
  registerItemsMutator("list_rows", {
    min: 1,
    initial: 2,
    header: (block) => block.inputList[0],
    add: (block, i) => { block.appendValueInput(`ITEM${i}`); },
    remove: (block, i) => block.removeInput(`ITEM${i}`),
    shadows: (i) => ({ [`ITEM${i}`]: num }),
  });
  registerItemsMutator("dict_rows", {
    min: 0,
    initial: 2,
    header: (block) => block.inputList[0],
    // 한 항목이 한 줄: [이름] : [값] 뒤에서 줄을 바꾼다
    add: (block, i) => {
      block.appendEndRowInput(`ROW${i}`);
      block.appendValueInput(`KEY${i}`);
      block.appendValueInput(`VAL${i}`).appendField(":");
    },
    remove: (block, i) => { for (const name of [`VAL${i}`, `KEY${i}`, `ROW${i}`]) block.removeInput(name); },
    shadows: (i) => ({ [`KEY${i}`]: text, [`VAL${i}`]: num }),
  });
}

const statement = { previousStatement: null, nextStatement: null };

export const collectionBlocks: Record<string, unknown>[] = [
  {
    type: "tuple_make",
    message0: "묶음 (",
    output: null,
    inputsInline: true,
    mutator: "tuple_items",
    style: "list_blocks",
    tooltip: "(값, 값). 여러 값을 한 덩어리로 묶습니다. 음 이름과 박자처럼 늘 함께 다니는 값을 묶을 때 씁니다.",
  },
  {
    type: "list_create_items",
    message0: "리스트 %1 만들기",
    args0: [{ type: "field_variable", name: "VAR", variable: "items" }],
    ...statement,
    inputsInline: false,
    mutator: "list_rows",
    style: "list_blocks",
    tooltip: "리스트 = [항목, 항목]. 항목을 한 칸씩 놓습니다. 칸에는 숫자·글자·묶음 블록을 끼웁니다.",
  },
  {
    type: "dict_create",
    message0: "사전 %1 만들기",
    args0: [{ type: "field_variable", name: "VAR", variable: "table" }],
    ...statement,
    inputsInline: true,
    mutator: "dict_rows",
    style: "list_blocks",
    tooltip: "사전 = {이름: 값}. 이름으로 값을 찾는 표를 만듭니다. 한 줄에 '이름 : 값' 하나씩 놓습니다.",
  },
  {
    type: "dict_get",
    message0: "사전 %1 에서 %2 찾기",
    args0: [{ type: "field_variable", name: "VAR", variable: "table" }, { type: "input_value", name: "KEY" }],
    output: null,
    inputsInline: true,
    style: "list_blocks",
    tooltip: "사전[이름]. 그 이름에 적힌 값을 꺼냅니다. 없는 이름이면 오류가 납니다.",
  },
];
