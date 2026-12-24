/** 함수 정의(매개변수 기본값)와 호출(이름 붙여 넘기기) 코드 */
import * as Blockly from "blockly";
import { Order } from "blockly/python";
import { defaultIndexes, defaultInput, type CallBlock } from "@/blocks/procedureExtras";
import type { MicroPythonGenerator } from "./generator";

type Gen = MicroPythonGenerator;

/** `a, b=0.15` — 기본값 뒤에 기본값 없는 매개변수가 오면 문법 오류라 그 자리는 =None */
function paramList(block: Blockly.Block, g: Gen): string {
  const withDefault = new Set(defaultIndexes(block));
  let seen = false;
  return block.getVarModels().map((v, i) => {
    const name = g.getVariableName(v.getId());
    if (withDefault.has(i)) seen = true;
    if (!seen) return name;
    return `${name}=${(withDefault.has(i) && g.valueToCode(block, defaultInput(v.getId()), Order.NONE)) || "None"}`;
  }).join(", ");
}

/**
 * 빈 칸은 기본값이 있으면 건너뛰고 없으면 None. 이름 붙여 넘기기를 고른 칸과, 건너뛴 칸 뒤의 칸은 `이름=값`
 * (파이썬은 이름 인자 뒤에 위치 인자를 둘 수 없다)
 */
function argList(block: Blockly.Block, g: Gen): string {
  const call = block as CallBlock;
  const def = Blockly.Procedures.getDefinition(call.getProcedureCall(), block.workspace);
  const optional = new Set(defaultIndexes(def));
  const params = def?.getVarModels() ?? [];
  const out: string[] = [];
  let named = false;
  call.arguments_.forEach((argName, i) => {
    const code = g.valueToCode(block, `ARG${i}`, Order.NONE);
    if (!code && optional.has(i)) { named = true; return; }
    named ||= !!call.keywords_?.has(i);
    const name = params[i] ? g.getVariableName(params[i].getId()) : argName;
    out.push(named ? `${name}=${code || "None"}` : code || "None");
  });
  return out.join(", ");
}

export function registerProcedureGenerators(gen: Gen): void {
  const f = gen.forBlock;

  // 내장 함수 정의는 global 선언을 넣으므로 덮어쓴다
  const define = (block: Blockly.Block, g: Gen) => {
    const name = g.getProcedureName(block.getFieldValue("NAME"));
    let body = g.statementToCode(block, "STACK");
    const ret = block.getInput("RETURN") ? g.valueToCode(block, "RETURN", Order.NONE) : "";
    // 코드 지도: return 줄은 몸통 마지막 블록과 같은 들여쓰기라 정의 블록 표식을 다시 연다
    const returnLine = ret ? `${g.markFor(block, g.INDENT)}${g.INDENT}return ${ret}\n` : "";
    if (!body && !returnLine) body = g.PASS;
    // 함수 정의 블록은 null 을 돌려주므로 Blockly 가 표식을 붙이지 않는다. def 줄 앞에 직접 넣는다 (지도 모드에서만)
    const code = `${g.markFor(block)}def ${name}(${paramList(block, g)}):\n${body}${returnLine}`;
    g.setDefinition(`%${name}`, g.scrubBlock(block, code));
    return null;
  };
  f["procedures_defnoreturn"] = (block, g) => define(block, g as Gen);
  f["procedures_defreturn"] = (block, g) => define(block, g as Gen);

  const call = (block: Blockly.Block, g: Gen) => `${g.getProcedureName(block.getFieldValue("NAME"))}(${argList(block, g)})`;
  f["procedures_callreturn"] = (block, g) => [call(block, g as Gen), Order.FUNCTION_CALL];
  f["procedures_callnoreturn"] = (block, g) => `${call(block, g as Gen)}\n`;
}
