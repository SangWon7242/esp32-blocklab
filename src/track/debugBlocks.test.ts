/// <reference types="node" />
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { registerBlocks } from "@/blocks";
import { workspaceJsonToCode } from "@/codegen";
import { codeToBlocks, normalizeCode } from "@/parser";
import { parseChapter } from "./content";
import { allSteps } from "./gating";
import { judge } from "./judge";

/*
 * 디버깅 증상의 코드는 chapter.yaml 안에 글로 적혀 있어 .py 왕복 테스트(src/parser/roundtrip.test.ts)가 보지 못한다.
 * 준비 줄이 빠진 조각을 실으면 블록 탭에서 멀쩡한 줄까지 회색 「코드」 블록이 되고 보드에서 돌지도 않는다.
 * 그래서 증상 코드는 혼자 도는 프로그램이어야 하고, 회색 블록은 고장 난 줄에만 허락한다.
 * 한 챕터만 볼 때: CHAPTER=14-light-sensor npx vitest run src/track/debugBlocks.test.ts
 */
const root = join(process.cwd(), "content/chapters");
const only = process.env.CHAPTER?.split(",");
const chapterDirs = readdirSync(root).filter((d) => existsSync(join(root, d, "chapter.yaml")) && (!only || only.includes(d)));

registerBlocks();

function load(dir: string) {
  const files: Record<string, string> = {};
  for (const f of readdirSync(join(root, dir)).filter((name) => name.endsWith(".py"))) files[f] = readFileSync(join(root, dir, f), "utf8");
  const imageDir = join(root, dir, "images");
  const images = existsSync(imageDir) ? readdirSync(imageDir).filter((f) => f.endsWith(".svg")).map((f) => `images/${f}`) : [];
  return parseChapter(readFileSync(join(root, dir, "chapter.yaml"), "utf8"), files, dir, images);
}

/** 고친 코드에는 없는 줄 (= 고장 난 줄) */
function brokenLines(code: string, fixed: string): Set<string> {
  const kept = new Set(fixed.split("\n").map((l) => l.trim()));
  return new Set(code.split("\n").map((l) => l.trim()).filter((l) => !kept.has(l)));
}

/** 블록으로 바꿨다가 되돌려도 같은 코드이고 회색 「코드」 블록이 없어야 한다 */
function expectAllBlocks(code: string, where: string) {
  const parsed = codeToBlocks(code);
  if (!parsed.ok) throw new Error(`${where}: 문법 오류 ${JSON.stringify(parsed.error)}`);
  expect(parsed.unparsed, `${where}: 블록이 되지 않는 줄`).toEqual([]);
  expect(normalizeCode(workspaceJsonToCode(parsed.json)), `${where}: 블록에서 되돌린 코드`).toEqual(normalizeCode(code));
}

describe.each(chapterDirs)("%s 디버깅 코드", (dir) => {
  const chapter = load(dir);
  const symptoms = allSteps(chapter).flatMap((step) =>
    step.type === "debug" ? step.symptoms.map((symptom, i) => ({ step, symptom, where: `${dir}/${step.id} 증상 ${i + 1}` })) : [],
  );
  if (!symptoms.length) it.skip("디버깅 단계 없음", () => {});

  it.each(symptoms)("$where: 블록으로 바뀌고, 블록으로 바꿔도 고장이 남아 있다", ({ step, symptom, where }) => {
    const fixed = symptom.answer?.code;
    expectAllBlocks(fixed ?? symptom.code, `${where} ${fixed ? "정답" : "코드"}`);
    if (!fixed) return;

    const parsed = codeToBlocks(symptom.code);
    if (!parsed.ok) return; // 문법 오류를 찾는 증상은 코드로만 고친다
    const lines = symptom.code.split("\n");
    const broken = brokenLines(symptom.code, fixed);
    const greyElsewhere = parsed.unparsed.filter((u) => !broken.has(lines[u.line - 1].trim()));
    expect(greyElsewhere, `${where}: 고장 난 줄이 아닌데 블록이 되지 않는 줄`).toEqual([]);

    const rules = [...symptom.rules, ...step.rules];
    const throughBlocks = workspaceJsonToCode(parsed.json);
    expect(judge(rules, { code: throughBlocks, blocksJson: parsed.json }, chapter.files).pass, `${where}: 블록 탭에서 고장이 저절로 사라진다`).toBe(false);
    const fixedBlocks = codeToBlocks(fixed);
    if (!fixedBlocks.ok) throw new Error(where);
    expect(judge(rules, { code: fixed, blocksJson: fixedBlocks.json }, chapter.files), `${where}: 강사 정답이 채점을 통과`).toEqual({ pass: true, failures: [] });
  });
});
