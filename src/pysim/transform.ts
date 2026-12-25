import { parser } from "@lezer/python";
import type { SyntaxNode } from "@lezer/common";

/*
 * 학생 코드를 화면에서 돌릴 수 있게 바꿔 쓴다. 뜻은 그대로 두고 「쉬어 갈 자리」 만 넣는다.
 *
 * 브라우저의 MicroPython 은 time.sleep 에서 정말로 멈춰 서면 화면이 얼어 버린다. 그래서
 *   ① 줄마다 그 앞에 `__pysim__.s() and await __pysim__.w()` 한 줄을 넣는다 (쉬어 갈 자리).
 *      time.sleep 은 코드 시간만 앞으로 보내고, 다음 줄의 이 자리에서 화면이 따라올 때까지 기다린다.
 *      sleep 이 없는 반복도 줄마다 이 자리를 지나므로 화면이 멈추지 않는다.
 *   ② 학생이 만든 함수는 `async def` 로, 그 함수를 부르는 곳은 `(await 함수(...))` 로 바꾼다.
 *      그래야 함수 안에서도 쉬어 갈 수 있다 (while button.value() == 0: 처럼 함수 안에서 기다리는 코드).
 * 바꿀 수 없는 함수(이름을 값으로 넘김 · 람다나 클래스 안에서 부름 · yield 가 있음 …)는 그대로 둔다 —
 * 그런 함수 안의 sleep 은 코드 시간만 보내고(한 일은 제때 화면에 나온다), 함수가 끝난 다음 줄에서 기다린다.
 *
 * 줄이 늘어나므로 오류의 줄 번호는 lineMap 으로 되돌린다. 문법이 틀린 코드는 손대지 않고 그대로 돌려준다
 * (인터프리터가 원래 줄 번호로 문법 오류를 알려 준다).
 */

export type Transformed = {
  code: string;
  /** 바꾼 코드의 줄(1부터) → 원래 코드의 줄. lineMap[k - 1] */
  lineMap: number[];
  /** async 로 바꾼 함수 이름 */
  asyncNames: string[];
  /** 문법이 맞아 바꿔 썼는가 */
  changed: boolean;
};

export const YIELD_LINE = "__pysim__.s() and await __pysim__.w()";

/** 그 앞에 쉬어 갈 자리를 넣지 않는 문장 (만들기 · 가져오기 · 범위 선언) */
const QUIET = new Set(["FunctionDefinition", "ClassDefinition", "DecoratedStatement", "ImportStatement", "ScopeStatement"]);
/** 이 안에서는 await 를 쓸 수 없다 */
const SEALED = new Set(["LambdaExpression", "ArrayComprehensionExpression", "DictionaryComprehensionExpression", "SetComprehensionExpression", "ComprehensionExpression", "FormatString", "Decorator", "ClassDefinition"]);

type Ctx = { kind: "module" } | { kind: "fn"; name: string } | { kind: "sealed" };

const children = (n: SyntaxNode): SyntaxNode[] => {
  const out: SyntaxNode[] = [];
  for (let c = n.firstChild; c; c = c.nextSibling) out.push(c);
  return out;
};

const isStatement = (n: SyntaxNode) => /Statement$|Definition$/.test(n.name) && n.name !== "StatementGroup";

export function transform(input: string): Transformed {
  const source = input.replace(/\r\n?/g, "\n");
  const same = (): Transformed => ({ code: source, lineMap: source.split("\n").map((_, i) => i + 1), asyncNames: [], changed: false });
  const tree = parser.parse(source);
  let broken = false;
  tree.iterate({ enter: (n) => { if (n.type.isError) broken = true; return !broken; } });
  if (broken) return same();
  const text = (n: SyntaxNode) => source.slice(n.from, n.to);
  const top = tree.topNode;

  // ① 맨 바깥에서 만든 함수 (이름이 겹치면 바꾸지 않는다)
  const defs = new Map<string, SyntaxNode>();
  const fixed = new Set<string>();
  for (const n of children(top)) {
    if (n.name !== "FunctionDefinition") continue;
    const first = n.firstChild;
    const name = n.getChild("VariableName");
    if (!name) continue;
    const id = text(name);
    if (defs.has(id) || first?.name === "async") fixed.add(id);
    defs.set(id, n);
  }

  // ② 그 이름이 쓰인 곳을 모두 본다: 바꿀 수 있는 자리의 부름인지, 아닌지
  type Call = { name: string; node: SyntaxNode; ctx: Ctx };
  const calls: Call[] = [];
  /** 쉬어 갈 자리를 넣을 문장 */
  const stops: { node: SyntaxNode; ctx: Ctx }[] = [];
  const walk = (n: SyntaxNode, ctx: Ctx) => {
    if (n.name === "VariableName") {
      const id = text(n);
      if (!defs.has(id)) return;
      const parent = n.parent;
      // 그 함수를 만드는 줄의 이름 (lezer 는 같은 마디라도 볼 때마다 새 객체를 주므로 자리로 견준다)
      if (parent?.name === "FunctionDefinition" && parent.getChild("VariableName")?.from === n.from && defs.get(id)?.from === parent.from) return;
      const isCall = parent?.name === "CallExpression" && parent.firstChild?.from === n.from;
      if (!isCall || ctx.kind === "sealed") fixed.add(id);
      else calls.push({ name: id, node: parent, ctx });
      return;
    }
    if (/^Yield/.test(n.name) || n.name === "yield") {
      if (ctx.kind === "fn") fixed.add(ctx.name);
      else if (ctx.kind === "module") broken = true;
    }
    if (n.name === "await" || n.name === "AwaitExpression") {
      // 학생이 스스로 async 를 쓰는 코드는 건드리지 않는다
      if (ctx.kind === "fn") fixed.add(ctx.name);
    }
    if (ctx.kind !== "sealed" && isStatement(n) && !QUIET.has(n.name)) stops.push({ node: n, ctx });
    if (SEALED.has(n.name)) {
      for (const c of children(n)) walk(c, { kind: "sealed" });
      return;
    }
    if (n.name === "FunctionDefinition") {
      const name = n.getChild("VariableName");
      const id = name ? text(name) : "";
      const mine = n.parent?.name === "Script" && defs.get(id)?.from === n.from;
      for (const c of children(n)) walk(c, c.name === "Body" ? (mine ? { kind: "fn", name: id } : { kind: "sealed" }) : ctx);
      return;
    }
    for (const c of children(n)) walk(c, ctx);
  };
  walk(top, { kind: "module" });
  if (broken) return same();

  // ③ 바꿀 수 없는 함수 안에서 부르는 함수도 바꿀 수 없다 (더 바뀌지 않을 때까지)
  for (let again = true; again;) {
    again = false;
    for (const c of calls) {
      if (c.ctx.kind === "fn" && fixed.has(c.ctx.name) && !fixed.has(c.name)) { fixed.add(c.name); again = true; }
    }
  }
  const live = (ctx: Ctx) => ctx.kind === "module" || (ctx.kind === "fn" && !fixed.has(ctx.name));

  // ④ 끼워 넣기: [자리, 차례, 글]. 같은 자리면 차례가 작은 것이 먼저
  const inserts: { at: number; order: number; text: string; line?: boolean }[] = [];
  const lineStart = (pos: number) => source.lastIndexOf("\n", pos - 1) + 1;
  for (const { node, ctx } of stops) {
    if (!live(ctx)) continue;
    const start = lineStart(node.from);
    const lead = source.slice(start, node.from);
    if (/^[ \t]*$/.test(lead)) inserts.push({ at: start, order: 0, text: `${lead}${YIELD_LINE}\n`, line: true });
    else {
      // 한 줄짜리 반복 (while x: f()): 몸통 첫 문장 앞에 붙여 쓴다
      const body = node.parent?.name === "Body" ? node.parent : node.parent?.name === "StatementGroup" && node.parent.parent?.name === "Body" ? node.parent.parent : null;
      const loop = body?.parent;
      const firstInBody = body && children(body).find((c) => c.name !== ":");
      const first = firstInBody?.name === "StatementGroup" ? firstInBody.firstChild : firstInBody;
      if (loop && (loop.name === "WhileStatement" || loop.name === "ForStatement") && first?.from === node.from) inserts.push({ at: node.from, order: 1, text: `${YIELD_LINE}; ` });
    }
  }
  const asyncNames: string[] = [];
  for (const [id, n] of defs) {
    if (fixed.has(id)) continue;
    asyncNames.push(id);
    inserts.push({ at: n.from, order: 1, text: "async " });
  }
  for (const c of calls) {
    if (fixed.has(c.name)) continue;
    inserts.push({ at: c.node.from, order: 2, text: "(await " });
    inserts.push({ at: c.node.to, order: -1, text: ")" });
  }
  inserts.sort((a, b) => a.at - b.at || a.order - b.order);

  // ⑤ 글을 잇고, 줄 번호 표를 만든다
  let code = "";
  const lineMap: number[] = [];
  let pos = 0;
  let srcLine = 1;
  const copy = (to: number) => {
    const chunk = source.slice(pos, to);
    for (const ch of chunk) if (ch === "\n") { lineMap.push(srcLine); srcLine++; }
    code += chunk;
    pos = to;
  };
  for (const ins of inserts) {
    copy(ins.at);
    code += ins.text;
    if (ins.line) lineMap.push(srcLine);
  }
  copy(source.length);
  lineMap.push(srcLine);
  return { code, lineMap, asyncNames, changed: true };
}

/** 바꾼 코드의 줄 번호 → 원래 줄 번호 */
export function sourceLine(t: Pick<Transformed, "lineMap">, line: number): number {
  return t.lineMap[line - 1] ?? line;
}
