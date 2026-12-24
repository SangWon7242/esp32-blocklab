/**
 * 묶음(튜플)·리스트·사전 글자를 블록으로. 블록에 담을 수 없는 것(안에 주석, *·** 펼치기)이 있으면 null 을 돌려 코드로 남긴다.
 * 코드에서 한 줄에 몇 개씩 적었는지(rows)를 extraState 에 남겨, 블록은 한 줄에 하나씩 보이고 코드는 원래 모양으로 돌아온다.
 */
import type { SyntaxNode } from "@lezer/common";
import { block } from "./builders";
import type { ParseContext } from "./context";
import { convertExpr } from "./expressions";
import { children } from "./tree";
import type { BlockJson } from "./types";

type Literal = { items: SyntaxNode[][]; layout: { inline?: boolean; rows?: number[]; trailing?: boolean } };

const hasComment = (node: SyntaxNode): boolean => node.name === "Comment" || children(node).some(hasComment);

/** 괄호 안을 쉼표로 나눈다. 항목 하나는 노드 하나(리스트·묶음) 또는 [이름, :, 값](사전) */
function literalParts(node: SyntaxNode, ctx: ParseContext): Literal | null {
  if (hasComment(node)) return null;
  const kids = children(node).slice(1, -1);
  if (kids.some((k) => k.name === "*" || k.name === "**")) return null;
  const items: SyntaxNode[][] = [[]];
  for (const k of kids) {
    if (k.name === ",") items.push([]);
    else items[items.length - 1].push(k);
  }
  const trailing = items.length > 1 && !items[items.length - 1].length;
  if (!items[items.length - 1].length) items.pop();
  const first = ctx.src.lineOf(node.from);
  if (first === ctx.src.lineOf(node.to - 1)) return { items, layout: { inline: true } };
  const rows: number[] = [];
  let line = -1;
  for (const item of items) {
    const at = ctx.src.lineOf(item[0].from);
    if (at === line) rows[rows.length - 1]++;
    else rows.push(1);
    line = at;
  }
  return { items, layout: { rows, ...(trailing ? { trailing } : {}) } };
}

const varField = (name: string, ctx: ParseContext) => ({ VAR: { id: ctx.varId(name) } });

/** `이름 = {…}` → 사전 만들기 */
export function dictBlock(name: string, node: SyntaxNode, ctx: ParseContext): BlockJson | null {
  const lit = literalParts(node, ctx);
  if (!lit || lit.items.some((i) => i.length !== 3 || i[1].name !== ":")) return null;
  const inputs: Record<string, BlockJson> = {};
  lit.items.forEach(([key, , value], i) => {
    inputs[`KEY${i}`] = convertExpr(key, ctx);
    inputs[`VAL${i}`] = convertExpr(value, ctx);
  });
  return block("dict_create", varField(name, ctx), inputs, { itemCount: lit.items.length, ...lit.layout });
}

/** `이름 = [ … ]` 중 여러 줄이거나 묶음이 든 것 → 항목을 한 줄씩 놓는 리스트. 그 밖의 한 줄 리스트는 list_create_from 그대로 */
export function listRowsBlock(name: string, node: SyntaxNode, ctx: ParseContext): BlockJson | null {
  const lit = literalParts(node, ctx);
  if (!lit || !lit.items.length || lit.items.some((i) => i.length !== 1)) return null;
  if (lit.layout.inline && !lit.items.some(([n]) => n.name === "TupleExpression")) return null;
  const inputs: Record<string, BlockJson> = {};
  lit.items.forEach(([item], i) => { inputs[`ITEM${i}`] = convertExpr(item, ctx); });
  return block("list_create_items", varField(name, ctx), inputs, { itemCount: lit.items.length, ...lit.layout });
}

/** 한 줄의 `(a, b, …)` → 묶음. 항목이 하나인 `(a,)`·빈 `()` 는 코드로 */
export function tupleBlock(node: SyntaxNode, ctx: ParseContext): BlockJson | null {
  if (ctx.src.text[node.from] !== "(") return null;
  const lit = literalParts(node, ctx);
  if (!lit || !lit.layout.inline || lit.items.length < 2 || lit.items.some((i) => i.length !== 1)) return null;
  const inputs: Record<string, BlockJson> = {};
  lit.items.forEach(([item], i) => { inputs[`ITEM${i}`] = convertExpr(item, ctx); });
  return block("tuple_make", undefined, inputs, { itemCount: lit.items.length });
}
