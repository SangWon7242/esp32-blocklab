/**
 * 학생 함수의 정의 머리(매개변수·기본값)와 호출(위치 인자·이름 붙인 인자)을 읽는다.
 * 블록에 담을 수 없는 꼴(*args·**kw·형식 표시, 순서가 뒤바뀐 이름 인자 …)이면 null/false 를 돌려 코드로 남긴다.
 */
import type { SyntaxNode } from "@lezer/common";
import { block } from "./builders";
import type { FunctionInfo, ParseContext } from "./context";
import { convertExpr } from "./expressions";
import { children } from "./tree";
import type { BlockJson } from "./types";

export type Param = { name: string; value: SyntaxNode | null };

/** 매개변수 목록. `이름` 과 `이름=값` 만 있으면 simple */
export function parseParams(paramList: SyntaxNode | undefined, ctx: ParseContext): { params: Param[]; simple: boolean } {
  if (!paramList) return { params: [], simple: true };
  const kids = children(paramList).filter((k) => k.name !== "Comment");
  const params: Param[] = [];
  let simple = true;
  for (let i = 0; i < kids.length; i++) {
    const k = kids[i];
    if (k.name === "(" || k.name === ")" || k.name === ",") continue;
    if (k.name !== "VariableName") { simple = false; continue; }
    const param: Param = { name: ctx.src.slice(k), value: null };
    if (kids[i + 1]?.name === "AssignOp" && kids[i + 2]) {
      param.value = kids[i + 2];
      i += 2;
    }
    params.push(param);
  }
  return { params, simple };
}

type Arg = { name: string | null; node: SyntaxNode };

/** ArgList 를 쉼표로 나눈 인자들. *·** 가 있으면 null */
function parseArgs(call: SyntaxNode, ctx: ParseContext): Arg[] | null {
  const list = children(call).find((k) => k.name === "ArgList");
  if (!list) return [];
  const groups: SyntaxNode[][] = [[]];
  for (const k of children(list)) {
    if (k.name === "(" || k.name === ")" || k.name === "Comment") continue;
    if (k.name === ",") groups.push([]);
    else groups[groups.length - 1].push(k);
  }
  if (!groups[groups.length - 1].length) groups.pop();
  const args: Arg[] = [];
  for (const g of groups) {
    if (g.length === 1) args.push({ name: null, node: g[0] });
    else if (g.length === 3 && g[0].name === "VariableName" && g[1].name === "AssignOp" && ctx.src.slice(g[1]) === "=") args.push({ name: ctx.src.slice(g[0]), node: g[2] });
    else return null;
  }
  return args;
}

/**
 * 인자를 매개변수 자리에 놓는다. 위치 인자 다음에 이름 인자(매개변수 순서대로)만, 기본값이 없는 매개변수는 모두 채워져야 한다.
 * 건너뛴 매개변수 뒤에는 이름 인자만 올 수 있어(파이썬 규칙) 생성기가 같은 글자로 되돌린다.
 */
function placeArgs(args: Arg[], fn: FunctionInfo): { slots: (SyntaxNode | undefined)[]; kw: number[] } | null {
  const slots: (SyntaxNode | undefined)[] = fn.params.map(() => undefined);
  const kw: number[] = [];
  let last = -1;
  for (const [n, arg] of args.entries()) {
    let at = n;
    if (arg.name === null) {
      if (kw.length) return null;
    } else {
      at = fn.params.indexOf(arg.name);
      if (at <= last) return null;
      kw.push(at);
    }
    if (at < 0 || at >= fn.params.length) return null;
    slots[at] = arg.node;
    last = at;
  }
  const filled = fn.params.every((_, i) => slots[i] !== undefined || fn.optional.includes(i));
  return filled ? { slots, kw } : null;
}

/** `name(…)` 이 학생 함수 호출이면 그 블록. 값 블록(callreturn)은 값을 돌려주는 함수만 */
export function userCall(type: "procedures_callreturn" | "procedures_callnoreturn", call: SyntaxNode, name: string, ctx: ParseContext): BlockJson | null {
  const fn = ctx.functions.get(name);
  if (!fn || (type === "procedures_callreturn" && !fn.returns)) return null;
  const args = parseArgs(call, ctx);
  const placed = args && placeArgs(args, fn);
  if (!placed) return null;
  const inputs: Record<string, BlockJson> = {};
  placed.slots.forEach((node, i) => { if (node) inputs[`ARG${i}`] = convertExpr(node, ctx); });
  const extra = { name, params: fn.params, ...(placed.kw.length ? { kw: placed.kw } : {}), ...(fn.optional.length ? { optional: fn.optional } : {}) };
  return block(type, undefined, inputs, extra);
}
