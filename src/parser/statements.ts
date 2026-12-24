import type { SyntaxNode } from "@lezer/common";
import { block, chain, codeStmt, commentText, num, varSet, withComment } from "./builders";
import { definedNames } from "./codeNames";
import { dictBlock, listRowsBlock } from "./collections";
import { userCall } from "./procedures";
import type { ParseContext } from "./context";
import { matchActionLines, matchCall, matchSetupAt, setupBlock } from "./devices";
import { callParts, convertAllOrNull, convertExpr, isListVariable, isWholeNot, memberParts } from "./expressions";
import { functionParts, isKnownImport, returnsValue } from "./patterns";
import { bodyStatements, children, operands } from "./tree";
import type { BlockJson } from "./types";
import { AI_CARD_FUNCTION, AI_CARD_PARAM } from "@/aicard/cards";

export type Converted = { blocks: BlockJson[]; tops: BlockJson[]; consumed: number };

/** 문장 첫 줄의 줄 끝 주석을 찾는다 (형제 Comment 또는 Body 첫 Comment) */
function inlineComment(node: SyntaxNode, ctx: ParseContext): string | null {
  const line = ctx.src.lineOf(node.from);
  const candidates: SyntaxNode[] = [];
  for (let s = node.nextSibling; s && s.name === "Comment"; s = s.nextSibling) candidates.push(s);
  const body = children(node).find((k) => k.name === "Body");
  if (body) for (const k of children(body)) if (k.name === "Comment") candidates.push(k);
  const hit = candidates.find((c) => ctx.src.lineOf(c.from) === line);
  return hit ? ctx.src.slice(hit).replace(/^#\s?/, "").trim() : null;
}

export function convertBody(body: SyntaxNode | null, ctx: ParseContext): BlockJson | undefined {
  if (!body) return undefined;
  const stmts = bodyStatements(body);
  if (stmts.every((s) => s.name === "PassStatement")) return undefined;
  return chain(convertStatements(stmts, ctx, false).blocks);
}

/**
 * 문장들을 위에서부터 블록으로. 주석은 이렇게 붙는다:
 * - 문장 첫 줄 끝 주석 → 그 블록 코멘트 (줄 끝 주석)
 * - 문장 앞의 주석만 있는 줄들(빈 줄은 건너뜀, 들여쓰기 상관없이 바로 앞 문장 뒤부터) → 그 블록 코멘트의 윗줄
 * - 여러 문장이 블록 하나로 접히면(준비 줄 묶음, 여러 줄 명령) 둘째 문장부터의 윗줄·줄 끝 주석 → 그 블록 코멘트의 윗줄에 이어서
 * - 블록이 생기지 않는 문장(지운 import) 앞의 주석 줄 → 다음 문장으로 넘김
 * - 파일 첫 문장이 import 면 그 앞 주석 줄 → 파일 머리말 (시작 블록 코멘트)
 * - 몸통 끝·파일 끝 주석 줄 → 바깥의 다음 문장 (없으면 버림)
 * 장치 패턴(레지스트리)은 최상위 준비 줄 묶음 → 여러 줄 명령(lines) → 문장 하나(method·call) 순으로 본다.
 */
export function convertStatements(all: SyntaxNode[], ctx: ParseContext, topLevel: boolean): { blocks: BlockJson[]; tops: BlockJson[] } {
  const blocks: BlockJson[] = [];
  const tops: BlockJson[] = [];
  // 줄 끝 주석은 문장 사이에 형제로 끼어 있으므로 빼야 뒤따르는 문장(freq·duty_u16)을 바로 본다
  const nodes = all.filter((n) => n.name !== "Comment");
  const texts = nodes.map((n) => ctx.src.slice(n).trim());
  let pending: string[] = [];
  for (let i = 0; i < nodes.length; ) {
    const node = nodes[i];
    const leading = [...pending, ...ctx.takeLeading(node.from)];
    pending = [];
    if (topLevel && i === 0 && node.name === "ImportStatement") ctx.header.push(...leading.splice(0));
    const r = convertDevice(nodes, texts, i, ctx, topLevel) ?? convertStatement(node, ctx, topLevel);
    const consumed = Math.max(1, r.consumed);
    // 접힌 둘째 문장부터의 주석은 윗줄 주석으로 잇는다
    for (let k = 1; k < consumed; k++) {
      leading.push(...ctx.takeLeading(nodes[i + k].from));
      const trailing = inlineComment(nodes[i + k], ctx);
      if (trailing !== null) leading.push(trailing);
    }
    // 이 문장(들) 안에서 아직 아무도 가져가지 않은 주석 줄은 code_stmt 원문에 들었거나 접혀 사라진 것
    ctx.skipComments(nodes[i + consumed - 1].to);
    const target = r.blocks[0] ?? r.tops[0];
    if (target) withComment(target, commentText(leading, inlineComment(node, ctx)));
    else pending = leading;
    blocks.push(...r.blocks);
    tops.push(...r.tops);
    i += consumed;
  }
  return { blocks, tops };
}

/** 레지스트리 패턴: 준비 줄 묶음(몸통 안에서는 제자리 준비만), 그다음 여러 줄 명령 */
function convertDevice(nodes: SyntaxNode[], texts: string[], i: number, ctx: ParseContext, topLevel: boolean): Converted | null {
  const setup = matchSetupAt(texts, i, ctx, !topLevel);
  if (setup) return one(setupBlock(setup.spec, setup.fields, ctx), setup.consumed);
  const action = matchActionLines(nodes, texts, i, ctx);
  return action ? one(action.block, action.consumed) : null;
}

/** while/for 의 else: 절. 블록에 자리가 없으므로 문장 전체를 code_stmt 로 남긴다 */
const hasElseClause = (node: SyntaxNode) => children(node).some((k) => k.name === "else");

/** 리스트 메서드 문장 → [블록, 인자 칸들]. 인자 수가 맞을 때만 블록으로 (pop() 처럼 인자가 없으면 코드로) */
const LIST_METHODS: Record<string, { type: string; inputs: { name: string; check?: "Number" }[] }> = {
  append: { type: "list_append", inputs: [{ name: "V" }] },
  insert: { type: "list_insert", inputs: [{ name: "I", check: "Number" }, { name: "V" }] },
  pop: { type: "list_remove_at", inputs: [{ name: "I", check: "Number" }] },
  remove: { type: "list_remove_value", inputs: [{ name: "V" }] },
  clear: { type: "list_clear", inputs: [] },
};

const varField = (name: string, ctx: ParseContext) => ({ VAR: { id: ctx.varId(name) } });

/** x[i] (i 는 슬라이스·여러 칸이 아님) 이면 [x, i] */
function subscriptParts(node: SyntaxNode): [SyntaxNode, SyntaxNode] | null {
  if (node.name !== "MemberExpression") return null;
  const kids = children(node);
  if (kids.length !== 4 || kids[1].name !== "[" || kids[3].name !== "]" || kids[2].name === ":" || kids[2].name === ",") return null;
  return [kids[0], kids[2]];
}

/** for 문의 (반복 변수 이름, 반복할 것). 반복 변수가 이름 하나가 아니면(for a, b in …) null */
function forParts(node: SyntaxNode, ctx: ParseContext): { target: string; iter: SyntaxNode } | null {
  const kids = children(node).filter((k) => k.name !== "Comment");
  const inAt = kids.findIndex((k) => k.name === "in");
  if (kids[0]?.name !== "for" || inAt !== 2 || kids[1].name !== "VariableName" || !kids[3] || kids[3].name === "Body") return null;
  // for x in a, b: 처럼 반복할 것이 여러 개(튜플)면 kids[3] 뒤에 콤마가 온다 — 첫 항목만 남기면 뜻이 바뀌므로 코드로
  if (kids[4]?.name !== "Body") return null;
  return { target: ctx.src.slice(kids[1]), iter: kids[3] };
}

/** for a, b in xs: 의 (두 이름, 반복할 것, 몸통). 이름이 둘이 아니면 null */
function forPairParts(node: SyntaxNode, ctx: ParseContext): { first: string; second: string; iter: SyntaxNode; body: SyntaxNode } | null {
  const k = children(node).filter((n) => n.name !== "Comment");
  if (k.length !== 7 || k[0].name !== "for" || k[1].name !== "VariableName" || k[2].name !== "," || k[3].name !== "VariableName" || k[4].name !== "in" || k[6].name !== "Body") return null;
  return { first: ctx.src.slice(k[1]), second: ctx.src.slice(k[3]), iter: k[5], body: k[6] };
}

const one = (b: BlockJson, consumed = 1): Converted => ({ blocks: [b], tops: [], consumed });
const none = (consumed = 1): Converted => ({ blocks: [], tops: [], consumed });
// 복합문 조각은 Body 끝의 줄바꿈까지 담기므로 끝 공백을 뗀다 (code_stmt 생성기가 줄바꿈을 붙인다)
/**
 * 블록이 되지 못한 문장은 code_stmt 로 남긴다. 그 안에서 값을 정하는 이름(`a, b = 0, 0`, `for k in d:` …)은 변수로
 * 등록해, 뒤에 나오는 `a` 가 코드 식이 아니라 변수 블록으로 돌아오게 한다 (검사의 정의 인식과 같은 규칙, codeNames.ts).
 */
const unknown = (node: SyntaxNode, ctx: ParseContext): Converted => {
  ctx.markUnparsed(node);
  const code = ctx.src.dedent(node).replace(/\s+$/, "");
  for (const name of definedNames(code)) if (!ctx.devices.has(name)) ctx.varId(name);
  return one(codeStmt(code));
};

function convertStatement(node: SyntaxNode, ctx: ParseContext, topLevel: boolean): Converted {
  const text = ctx.src.slice(node).trim();
  switch (node.name) {
    case "ImportStatement":
      return isKnownImport(text) ? none() : unknown(node, ctx);

    case "AssignStatement": {
      // 준비 줄(Pin·PWM·SoftI2C …)은 convertDevice 가 먼저 접는다
      const kids = children(node);
      if (kids.length !== 3 || ctx.src.slice(kids[1]) !== "=") return unknown(node, ctx);
      const [target, , value] = kids;
      if (target.name === "VariableName") {
        const name = ctx.src.slice(target);
        // items = [] / items = [1, 2, 3] → 리스트 만들기 (항목은 대괄호 안 원문 그대로, 여러 줄이면 코드 식으로)
        if (value.name === "DictionaryExpression" && !ctx.devices.has(name)) {
          const dict = dictBlock(name, value, ctx);
          return dict ? one(dict) : unknown(node, ctx);
        }
        if (value.name === "ArrayExpression" && !ctx.devices.has(name)) {
          const rows = listRowsBlock(name, value, ctx);
          if (rows) return one(rows);
          const inner = ctx.src.text.slice(value.from + 1, value.to - 1).trim();
          if (!inner) return one(block("list_create", varField(name, ctx)));
          if (!inner.includes("\n")) return one(block("list_create_from", { ...varField(name, ctx), ITEMS: inner }));
        }
        return one(varSet(ctx.varId(name), convertExpr(value, ctx)));
      }
      // items[0] = 5 → n번째 항목 정하기
      const sub = subscriptParts(target);
      if (sub && sub[0].name === "VariableName" && isListVariable(ctx.src.slice(sub[0]), ctx)) {
        const name = ctx.src.slice(sub[0]);
        // 번호가 숫자 칸에 못 끼우면(d["k"] = 1 사전 정하기) "0부터 n번째" 로 보이지 않게 문장 전체를 코드로 (읽기 쪽 calc_item 과 같다)
        const index = convertAllOrNull([sub[1]], ctx, "Number");
        if (!index) return unknown(node, ctx);
        return one(block("list_set", varField(name, ctx), { I: index[0], V: convertExpr(value, ctx) }));
      }
      return unknown(node, ctx);
    }

    case "UpdateStatement": {
      // count += 1 → 만큼 바꾸기. -= 같은 다른 연산자는 코드로
      const kids = children(node);
      if (kids.length === 3 && kids[0].name === "VariableName" && ctx.src.slice(kids[1]) === "+=") {
        return one(block("var_change", varField(ctx.src.slice(kids[0]), ctx), { DELTA: convertExpr(kids[2], ctx, "Number") }));
      }
      return unknown(node, ctx);
    }

    case "ScopeStatement": {
      // global a, b → 전역 변수 쓰기 블록 둘 (nonlocal 은 블록이 없어 코드로)
      const kids = children(node);
      if (kids[0]?.name !== "global") return unknown(node, ctx);
      const names = kids.slice(1).filter((k) => k.name === "VariableName");
      if (!names.length || kids.slice(1).some((k) => k.name !== "VariableName" && k.name !== ",")) return unknown(node, ctx);
      return { blocks: names.map((n) => block("var_global", varField(ctx.src.slice(n), ctx))), tops: [], consumed: 1 };
    }

    case "BreakStatement":
      return one(block("flow_break"));

    case "ContinueStatement":
      return one(block("flow_continue"));

    case "ExpressionStatement": {
      const expr = node.firstChild;
      if (!expr || expr.name !== "CallExpression") return unknown(node, ctx);
      const device = matchCall(expr, ctx, "actions");
      if (device) return one(device);
      const { callee, args, plain } = callParts(expr);
      // 학생 함수 호출 (이름 붙인 인자·기본값 생략까지)
      if (callee.name === "VariableName") {
        const call = userCall("procedures_callnoreturn", expr, ctx.src.slice(callee), ctx);
        return call ? one(call) : unknown(node, ctx);
      }
      if (!plain) return unknown(node, ctx);
      const member = memberParts(callee, ctx);
      if (member) {
        const { obj, prop } = member;
        if (obj === "time" && args.length === 1) {
          if (prop === "sleep") return one(block("flow_wait", undefined, { SEC: convertExpr(args[0], ctx, "Number") }));
          if (prop === "sleep_ms") return one(block("flow_wait_ms", undefined, { MS: convertExpr(args[0], ctx, "Number") }));
          if (prop === "sleep_us") return one(block("flow_wait_us", undefined, { US: convertExpr(args[0], ctx, "Number") }));
        }
        // 장치 변수가 아닌 이름의 append·insert·pop·remove·clear → 리스트 블록 (장치 메서드는 위 matchCall 이 먼저 본다)
        const method = Object.hasOwn(LIST_METHODS, prop) ? LIST_METHODS[prop] : undefined;
        if (method && method.inputs.length === args.length && isListVariable(obj, ctx)) {
          // 번호 칸(pop·insert 의 I)은 숫자 칸에 못 끼우면(d.pop("k")) 문장 전체를 코드로
          const mark = ctx.unparsed.length;
          const inputs: Record<string, BlockJson> = {};
          for (const [k, input] of method.inputs.entries()) {
            if (input.check === "Number") {
              const index = convertAllOrNull([args[k]], ctx, "Number");
              if (!index) { ctx.unparsed.length = mark; return unknown(node, ctx); }
              inputs[input.name] = index[0];
            } else inputs[input.name] = convertExpr(args[k], ctx);
          }
          return one(block(method.type, varField(obj, ctx), inputs));
        }
        return unknown(node, ctx);
      }
      return unknown(node, ctx);
    }

    case "WhileStatement": {
      if (hasElseClause(node)) return unknown(node, ctx);
      const cond = operands(node)[0];
      const body = children(node).find((k) => k.name === "Body") ?? null;
      if (!cond) return unknown(node, ctx);
      const DO = convertBody(body, ctx);
      if (cond.name === "Boolean" && ctx.src.slice(cond) === "True") return one(block("flow_repeat_forever", undefined, { DO }));
      const kids = children(cond);
      // while not X: 만 "~할 때까지" (while not a and b: 는 (not a) and b 라서 아니다)
      if (cond.name === "UnaryExpression" && isWholeNot(cond) && kids[1]) return one(block("controls_whileUntil", { MODE: "UNTIL" }, { BOOL: convertExpr(kids[1], ctx, "Boolean"), DO }));
      return one(block("controls_whileUntil", { MODE: "WHILE" }, { BOOL: convertExpr(cond, ctx, "Boolean"), DO }));
    }

    case "ForStatement": {
      if (hasElseClause(node)) return unknown(node, ctx);
      const pair = forPairParts(node, ctx);
      if (pair) {
        const VAR = { id: ctx.varId(pair.first) };
        const VAR2 = { id: ctx.varId(pair.second) };
        return one(block("flow_for_pair", { VAR, VAR2 }, { LIST: convertExpr(pair.iter, ctx), DO: convertBody(pair.body, ctx) }));
      }
      const parts = forParts(node, ctx);
      if (!parts) return unknown(node, ctx);
      const { target, iter } = parts;
      const body = children(node).find((k) => k.name === "Body") ?? null;
      // 반복 변수는 몸통에서 변수 블록으로 받는다 (코드 식으로 남기지 않는다)
      const VAR = varField(target, ctx);
      const range = iter.name === "CallExpression" ? callParts(iter) : null;
      if (range && ctx.src.slice(range.callee) === "range") {
        if (!range.plain) return unknown(node, ctx);
        const { args } = range;
        // flow_repeat_n 은 늘 `for i in range(n):` 을 쓰므로 반복 변수가 i 일 때만. 다른 이름이면 0 부터 바꾸며 반복
        if (args.length === 1 && target === "i") return one(block("flow_repeat_n", undefined, { TIMES: convertExpr(args[0], ctx, "Number"), DO: convertBody(body, ctx) }));
        if (args.length === 1) return one(block("flow_for_range", VAR, { FROM: num(0), TO: convertExpr(args[0], ctx, "Number"), DO: convertBody(body, ctx) }));
        if (args.length === 2) return one(block("flow_for_range", VAR, { FROM: convertExpr(args[0], ctx, "Number"), TO: convertExpr(args[1], ctx, "Number"), DO: convertBody(body, ctx) }));
        // range(a, b, 걸음) → 걸음 반복 (걸음이 음수인 range(9, -1, -1) 도)
        if (args.length === 3) {
          const [FROM, TO, STEP] = args.map((a) => convertExpr(a, ctx, "Number"));
          return one(block("flow_for_range_step", VAR, { FROM, TO, STEP, DO: convertBody(body, ctx) }));
        }
        return unknown(node, ctx);
      }
      return one(block("flow_for_each", VAR, { LIST: convertExpr(iter, ctx), DO: convertBody(body, ctx) }));
    }

    case "IfStatement": {
      const inputs: Record<string, BlockJson | undefined> = {};
      let elseIfCount = -1;
      let hasElse = false;
      let pendingCond: BlockJson | null = null;
      for (const k of children(node)) {
        if (k.name === "if" || k.name === "elif") { elseIfCount++; continue; }
        if (k.name === "else") { hasElse = true; continue; }
        if (k.name === "Body") {
          if (hasElse) inputs.ELSE = convertBody(k, ctx);
          else { inputs[`IF${elseIfCount}`] = pendingCond ?? undefined; inputs[`DO${elseIfCount}`] = convertBody(k, ctx); pendingCond = null; }
          continue;
        }
        if (k.name !== "Comment") pendingCond = convertExpr(k, ctx, "Boolean");
      }
      const extra = elseIfCount > 0 || hasElse ? { ...(elseIfCount > 0 ? { elseIfCount } : {}), ...(hasElse ? { hasElse } : {}) } : undefined;
      return one(block("controls_if", undefined, inputs, extra));
    }

    case "FunctionDefinition": {
      const { name, params, defaults, body, simple } = functionParts(node, ctx);
      if (!topLevel || ctx.duplicateDefs.has(node.from)) return unknown(node, ctx);
      // 행사용 AI 카드: def on_card(card): (값을 돌려주지 않는다) → 「AI 가 카드를 보면」 블록
      if (simple && name === AI_CARD_FUNCTION && params.length === 1 && params[0] === AI_CARD_PARAM && !returnsValue(body)) {
        const stmts = body ? bodyStatements(body) : [];
        ctx.inOnCard = true;
        try {
          const BODY = stmts.every((s) => s.name === "PassStatement") ? undefined : chain(convertStatements(stmts, ctx, false).blocks);
          return { blocks: [], tops: [block("aicard_on_card", undefined, { BODY })], consumed: 1 };
        } finally {
          ctx.inOnCard = false;
        }
      }
      // 장치 도우미(get_distance·show …)도 숨기지 않고 함수 정의 블록으로 (생성기는 같은 이름의 함수 블록이 있으면 도우미를 다시 만들지 않는다)
      if (!simple) return unknown(node, ctx);
      const stmts = body ? bodyStatements(body) : [];
      const last = stmts[stmts.length - 1];
      let RETURN: BlockJson | undefined;
      let bodyStmts = stmts;
      if (returnsValue(body)) { RETURN = convertExpr(operands(last)[0], ctx); bodyStmts = stmts.slice(0, -1); }
      const STACK = bodyStmts.every((s) => s.name === "PassStatement") ? undefined : chain(convertStatements(bodyStmts, ctx, false).blocks);
      // 매개변수 기본값은 DEF_<변수 id> 칸 (src/blocks/procedureExtras.ts)
      const values: Record<string, BlockJson> = {};
      const withDefault: string[] = [];
      defaults.forEach((node, i) => {
        if (!node) return;
        const id = ctx.varId(params[i]);
        withDefault.push(id);
        values[`DEF_${id}`] = convertExpr(node, ctx);
      });
      const def = block(RETURN ? "procedures_defreturn" : "procedures_defnoreturn", { NAME: name }, { ...values, STACK, RETURN }, {
        params: params.map((p) => ({ name: p, id: ctx.varId(p) })),
        ...(withDefault.length ? { defaults: withDefault } : {}),
      });
      return { blocks: [], tops: [def], consumed: 1 };
    }

    case "PassStatement":
      return one(codeStmt("pass"));

    default:
      return unknown(node, ctx);
  }
}
