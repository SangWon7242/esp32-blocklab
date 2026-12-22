/// <reference types="node" />
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { registerBlocks } from "@/blocks";
import { codeToBlocks } from "@/parser";
import { codeRefs, imageRefs, loadChapters, parseChapter } from "./content";
import { chapterImage, hasChapterImage, loadAllChapterImages, loadChapterImage, sanitizeSvg, unsafeSvgReason } from "./images";
import { allSteps } from "./gating";
import { judge } from "./judge";
import type { LoadedChapter } from "./content";

const root = join(process.cwd(), "content/chapters");

function readDir(dir: string) {
  const files: Record<string, string> = {};
  for (const f of readdirSync(join(root, dir)).filter((f) => f.endsWith(".py"))) files[f] = readFileSync(join(root, dir, f), "utf8");
  return { yaml: readFileSync(join(root, dir, "chapter.yaml"), "utf8"), files, images: readImages(dir) };
}

/** 폴더의 그림 이름들 ("images/x.svg") */
function readImages(dir: string): string[] {
  const d = join(root, dir, "images");
  return existsSync(d) ? readdirSync(d).filter((f) => f.endsWith(".svg")).map((f) => `images/${f}`) : [];
}

const chapterDirs = () => readdirSync(root).filter((d) => existsSync(join(root, d, "chapter.yaml")));

const chapters: Record<string, LoadedChapter> = {};
beforeAll(() => {
  registerBlocks();
  for (const dir of ["01-led", "10-auto-door"]) {
    const { yaml, files, images } = readDir(dir);
    chapters[dir] = parseChapter(yaml, files, dir, images);
  }
});

describe("챕터 YAML", () => {
  it("두 YAML 이 스키마를 통과한다", () => {
    expect(chapters["01-led"].title).toBe("LED 켜기");
    expect(chapters["10-auto-door"].title).toBe("다가가면 열리는 자동문");
  });

  it("단계 수: 챕터 1 은 10 (선택 도전 포함), 챕터 10 은 14 (1부 7 + 2부 7)", () => {
    expect(allSteps(chapters["01-led"]).map((s) => s.type)).toEqual(["problem", "analysis", "predict", "run", "readcheck", "mission", "debug", "design", "reflect", "mission"]);
    const ch10 = chapters["10-auto-door"];
    expect(ch10.parts.map((p) => p.steps.map((s) => s.id))).toEqual([
      ["problem", "analysis", "predict", "run1", "readcheck1", "mission1", "debug1"],
      ["design", "run2", "readcheck2", "mission2", "debug2", "extra", "reflect"],
    ]);
    expect(allSteps(ch10).filter((s) => s.optional).map((s) => s.id)).toEqual(["debug2", "extra"]);
  });

  it("참조한 코드 파일이 모두 폴더에 있다", () => {
    for (const [dir, ch] of Object.entries(chapters)) {
      const refs = codeRefs(ch);
      expect(refs.length).toBeGreaterThan(0);
      for (const ref of refs) expect(readdirSync(join(root, dir))).toContain(ref);
      expect(Object.keys(ch.files).sort()).toEqual(expect.arrayContaining(refs));
    }
  });

  it("읽기 체크의 줄 문항은 그 파일의 해당 줄을 가리킨다", () => {
    const ch1 = chapters["01-led"];
    const rc = allSteps(ch1).find((s) => s.type === "readcheck");
    if (rc?.type !== "readcheck") throw new Error("readcheck 없음");
    const line = rc.questions.find((q) => q.kind === "line")!;
    expect(ch1.files[rc.code].split("\n")[line.answer - 1]).toContain("time.sleep(1)");
  });

  it("정답 코드는 자기 미션 규칙을 통과한다", async () => {
    for (const ch of Object.values(chapters)) {
      for (const step of allSteps(ch)) {
        if (step.type !== "mission" || !step.answerCode) continue;
        // 다른 꼴의 정답(answerVariants)도 같은 규칙을 통과해야 한다
        for (const file of [step.answerCode, ...(step.answerVariants ?? []).map((v) => v.file)]) {
          const code = ch.files[file];
          const r = codeToBlocks(code);
          if (!r.ok) throw new Error(`${step.id} 정답 파싱 실패 (${file})`);
          expect(judge(step.rules, { code, blocksJson: r.json }, ch.files), `${ch.id}/${step.id} ${file}`).toEqual({ pass: true, failures: [] });
        }
      }
    }
  });

  it("챕터 1 미션(blocks 규칙)은 정답 파일과 같은 코드면 통과, 처음 코드면 켜진 시간 규칙만 실패", () => {
    const ch1 = chapters["01-led"];
    const m = allSteps(ch1).find((s) => s.id === "mission");
    if (m?.type !== "mission") throw new Error("mission 없음");
    const answer = ch1.files["mission1_slow_blink.py"];
    const start = ch1.files["step4_blink_loop.py"];
    expect(judge(m.rules, { code: answer, blocksJson: blocksOf(answer) }, ch1.files).pass).toBe(true);
    expect(judge(m.rules, { code: start, blocksJson: blocksOf(start) }, ch1.files).failures).toEqual(["켜진 시간과 꺼진 시간이 다른가요? time.sleep 숫자를 다시 보세요"]);
  });

  it("디버깅 증상 코드는 고치기 전엔 규칙에 걸린다", () => {
    for (const ch of Object.values(chapters)) {
      for (const step of allSteps(ch)) {
        if (step.type !== "debug") continue;
        for (const s of step.symptoms) {
          // 배선 증상은 코드가 이미 맞으므로 고치기 전에도 코드 규칙을 통과한다.
          if (s.focus?.where === "wire") continue;
          expect(judge(s.rules, { code: s.code }).pass, s.title).toBe(false);
        }
      }
    }
  });

  it("1~5·7장 코드 증상은 고장 코드가 실패하고 한 곳을 고친 코드는 통과한다", () => {
    const fixed: Record<string, string[]> = {
      "01-led": [
        `from machine import Pin
import time

led = Pin(26, Pin.OUT)
led.value(1)
time.sleep(1)
led.value(0)
`,
        `from machine import Pin
import time

led = Pin(26, Pin.OUT)

while True:
    led.value(1)
    time.sleep(1)
    led.value(0)
    time.sleep(1)
`,
      ],
      "02-breathing-led": [
        `from machine import Pin, PWM
import time

pwm = PWM(Pin(26))
pwm.freq(10000)

for i in range(1023):
    pwm.duty(i)
    time.sleep_ms(1)
`,
        `from machine import Pin, PWM
import time

pwm = PWM(Pin(26))
pwm.freq(10000)

while True:
    for i in range(1023):
        pwm.duty(i)
        time.sleep_ms(1)
    for i in range(1023):
        pwm.duty(1023 - i)
        time.sleep_ms(1)
`,
      ],
      "03-traffic-light": [
        `from machine import Pin
import time

led_yellow = Pin(14, Pin.OUT)

for i in range(5):
    led_yellow.value(1)
    time.sleep(0.5)
    led_yellow.value(0)
    time.sleep(0.5)
`,
        `from machine import Pin
import time

led_red = Pin(13, Pin.OUT)
led_green = Pin(16, Pin.OUT)

while True:
    led_red.value(1)
    time.sleep(5)
    led_red.value(0)
    led_green.value(1)
    time.sleep(5)
    led_green.value(0)
`,
      ],
      "04-flowing-light": [
        `from machine import Pin
import time

pins = [18, 5, 14, 17, 26]

for pin in pins:
    led = Pin(pin, Pin.OUT)
    led.value(1)
    time.sleep_ms(100)
    led.value(0)
`,
        `from machine import Pin
import time

pins = [18, 5, 14, 17, 26]

for pin in pins:
    led = Pin(pin, Pin.OUT)
    led.value(1)
    time.sleep_ms(100)
    led.value(0)
`,
      ],
      "05-rgb-led": [
        `from machine import Pin, PWM

red = PWM(Pin(27))
green = PWM(Pin(25))
blue = PWM(Pin(26))

def set_color(r, g, b):
    red.duty(r * 10)
    green.duty(g * 10)
    blue.duty(b * 10)
`,
        `from machine import Pin, PWM

red = PWM(Pin(27))
green = PWM(Pin(25))
blue = PWM(Pin(26))
red.freq(1000)
green.freq(1000)
blue.freq(1000)
red.duty(1000)
green.duty(1000)
`,
      ],
      "07-fan": [
        `from machine import Pin
import time

motor1a = Pin(13, Pin.OUT)
motor1b = Pin(12, Pin.OUT)
def forward():
    motor1a.value(1)
    motor1b.value(0)
forward()
time.sleep(3)
motor1a.value(0)
`,
        `from machine import Pin

motor1a = Pin(13, Pin.OUT)
motor1b = Pin(12, Pin.OUT)

def forward():
    motor1a.value(1)
    motor1b.value(0)

forward()
`,
        `from machine import Pin
import time

motor1a = Pin(13, Pin.OUT)
motor1b = Pin(12, Pin.OUT)

def forward():
    motor1a.value(1)
    motor1b.value(0)

def backward():
    motor1a.value(0)
    motor1b.value(1)

def stop():
    motor1a.value(0)
    motor1b.value(0)

def test():
    forward()
    time.sleep(5)
    stop()
    time.sleep(2)
    backward()
    time.sleep(5)
    stop()
    time.sleep(2)

for i in range(5):
    test()
`,
      ],
    };
    for (const [id, fixes] of Object.entries(fixed)) {
      const { yaml, files, images } = readDir(id);
      const ch = parseChapter(yaml, files, id, images);
      const step = allSteps(ch).find((s) => s.id === "debug");
      if (step?.type !== "debug") throw new Error(`${id}: debug 없음`);
      const symptoms = step.symptoms.filter((s) => s.focus?.where === "code");
      expect(symptoms).toHaveLength(fixes.length);
      symptoms.forEach((symptom, i) => {
        const rules = [...step.rules, ...symptom.rules];
        expect(judge(rules, { code: symptom.code }, files).pass, `${id}/${symptom.title} 고장`).toBe(false);
        expect(judge(rules, { code: fixes[i] }, files).pass, `${id}/${symptom.title} 수정`).toBe(true);
      });
    }
  });

  it("참조한 그림이 모두 images/ 폴더에 있고 import.meta.glob 으로도 읽힌다", async () => {
    for (const ch of loadChapters()) {
      for (const ref of imageRefs(ch)) {
        expect(existsSync(join(root, ch.id, ref)), `${ch.id}/${ref}`).toBe(true);
        expect(hasChapterImage(ch.id, ref), `${ch.id}/${ref}`).toBe(true);
        expect(await loadChapterImage(ch.id, ref), `${ch.id}/${ref}`).toMatch(/<svg\b/);
        // 한 번 받으면 담아 두어 바로 꺼낸다
        expect(chapterImage(ch.id, ref), `${ch.id}/${ref}`).toMatch(/<svg\b/);
      }
    }
  }, 120_000);

  it("모든 그림 파일에 script·on* 처리기·javascript: 가 없다", async () => {
    for (const dir of chapterDirs()) {
      for (const ref of readImages(dir)) {
        expect(unsafeSvgReason(readFileSync(join(root, dir, ref), "utf8")), `${dir}/${ref}`).toBeNull();
      }
    }
    for (const [path, svg] of Object.entries(await loadAllChapterImages())) expect(unsafeSvgReason(svg), path).toBeNull();
  }, 120_000);

  it("loadChapters 는 import.meta.glob 으로 모든 챕터를 order 순으로 읽는다", () => {
    const loaded = loadChapters();
    const ids = loaded.map((c) => c.id);
    expect(ids).toContain("01-led");
    expect(ids).toContain("10-auto-door");
    expect(loaded.map((c) => c.order)).toEqual([...loaded.map((c) => c.order)].sort((a, b) => a - b));
    expect(loaded.find((c) => c.id === "10-auto-door")).toEqual(chapters["10-auto-door"]);
  });
});

/** 모든 챕터를 폴더에서 읽어 검사한다 (beforeAll 뒤에 불러야 codeToBlocks 가 된다) */
function loadAll(): LoadedChapter[] {
  return chapterDirs().map((dir) => {
    const { yaml, files, images } = readDir(dir);
    return parseChapter(yaml, files, dir, images);
  });
}

/** 글 코드를 블록 JSON 으로 (못 바꾸면 undefined — 판정은 code 만으로) */
function blocksOf(code: string): unknown {
  const r = codeToBlocks(code);
  return r.ok ? r.json : undefined;
}

/** fail 문장이 "정답을 말하지 않는 되묻기" 꼴인가: 물음표로 끝나거나 "…나요?"·"…가요?"·"…까요?" 같은 물음("요?")을 담는다 */
const asksBack = (fail: string) => /\?\s*$/.test(fail) || /요\?/.test(fail);

describe("저장소 전체 보호: 미션·디버깅 규칙", () => {
  it("미션보다 앞선 단계가 그 미션의 정답 코드를 미리 보여 주지 않는다", () => {
    const leaks = loadChapters().flatMap((chapter) => {
      const steps = chapter.parts.flatMap((part) => part.steps);
      return steps.flatMap((mission, index) => {
        if (mission.type !== "mission" || !mission.answerCode) return [];
        const answer = chapter.files[mission.answerCode];
        return steps.slice(0, index + 1)
          .filter((step) => "code" in step && typeof step.code === "string" && chapter.files[step.code] === answer)
          .map((step) => `${chapter.id}/${step.id} → ${mission.id}`);
      });
    });
    expect(leaks).toEqual([]);
  });

  it("정답 코드(answerCode)는 자기 규칙을 모두 통과한다", () => {
    for (const ch of loadAll()) {
      for (const step of allSteps(ch)) {
        if ((step.type !== "mission" && step.type !== "debug") || !step.answerCode) continue;
        const rules = step.type === "mission" ? step.rules : [...step.rules, ...step.symptoms.flatMap((s) => s.rules)];
        const files = [step.answerCode, ...(step.type === "mission" ? step.answerVariants ?? [] : []).map((v) => v.file)];
        for (const file of files) {
          const code = ch.files[file];
          expect(judge(rules, { code, blocksJson: blocksOf(code) }, ch.files), `${ch.id}/${step.id} ${file}`).toEqual({ pass: true, failures: [] });
        }
      }
    }
  });

  it("디버깅 증상마다 강사 정답이 있고, 정답 코드는 그 증상의 규칙을 모두 통과한다", () => {
    const missing: string[] = [];
    for (const ch of loadAll()) {
      for (const step of allSteps(ch)) {
        if (step.type !== "debug") continue;
        step.symptoms.forEach((s, i) => {
          const name = `${ch.id}/${step.id} 증상 ${i + 1}`;
          if (!s.answer) return void missing.push(name);
          // 선을 고치는 증상은 코드가 그대로라 고장 코드가 곧 정답 코드다
          const code = s.answer.code ?? s.code;
          expect(code.trim() !== s.code.trim() || s.focus?.where === "wire", `${name}: 코드를 고치는 증상인데 정답 코드가 고장 코드와 같다`).toBe(true);
          const rules = [...step.rules, ...s.rules];
          expect(judge(rules, { code, blocksJson: blocksOf(code) }, ch.files), name).toEqual({ pass: true, failures: [] });
        });
      }
    }
    expect(missing, "강사 정답(answer)이 없는 증상").toEqual([]);
  });

  it("고장 코드가 블록으로 다 바뀌면 강사 정답 코드도 블록으로 다 바뀐다 (블록으로 고칠 수 있는 정답)", () => {
    const raw = (code: string) => JSON.stringify(codeToBlocks(code)).match(/"type":"code_(stmt|expr)"/g)?.length ?? 0;
    for (const ch of loadAll()) {
      for (const step of allSteps(ch)) {
        if (step.type !== "debug") continue;
        step.symptoms.forEach((s, i) => {
          if (!s.answer?.code || !codeToBlocks(s.code).ok || raw(s.code) > 0) return;
          expect(raw(s.answer.code), `${ch.id}/${step.id} 증상 ${i + 1}: 정답에 블록이 없는 코드 줄이 있다`).toBe(0);
        });
      }
    }
  });

  it("시작 코드(code)는 적어도 한 규칙에 실패한다 (startPasses: true 인 미션만 예외)", () => {
    const passing: string[] = [];
    for (const ch of loadAll()) {
      for (const step of allSteps(ch)) {
        if (step.type !== "mission" || !step.code) continue;
        const code = ch.files[step.code];
        const r = judge(step.rules, { code, blocksJson: blocksOf(code) }, ch.files);
        if (step.startPasses) expect(r.pass, `${ch.id}/${step.id} 는 startPasses 인데 시작 코드가 실패한다`).toBe(true);
        else if (r.pass) passing.push(`${ch.id}/${step.id}`);
      }
    }
    expect(passing, "시작 코드가 이미 통과하는 미션 (의도한 것이면 startPasses: true)").toEqual([]);
  });

  it("규칙의 fail 문장은 정답을 말하지 않는 되묻기 꼴이다 (물음표로 끝나거나 …요? 물음 포함)", () => {
    const bad: string[] = [];
    for (const ch of loadAll()) {
      for (const step of allSteps(ch)) {
        if (step.type !== "mission" && step.type !== "debug") continue;
        const rules = step.type === "mission" ? step.rules : [...step.rules, ...step.symptoms.flatMap((s) => s.rules)];
        for (const r of rules) if (!asksBack(r.fail)) bad.push(`${ch.id}/${step.id}: ${r.fail}`);
      }
    }
    expect(bad).toEqual([]);
  });

  it("asksBack: 물음표 끝 · 중간의 요? 물음만 되묻기로 본다", () => {
    expect(asksBack("몇 초인가요?")).toBe(true);
    expect(asksBack("아직 남아 있지 않나요? 세어 보세요")).toBe(true);
    expect(asksBack("어느 쪽이 13번이죠?")).toBe(true);
    expect(asksBack("2초 기다리세요")).toBe(false);
    expect(asksBack("LED 핀은 26번이에요")).toBe(false);
  });
});

describe("parseChapter 는 잘못된 YAML 을 거부한다", () => {
  const files = { "a.py": "print(1)\n" };
  const base = (step: string) => `id: x\norder: 1\ntitle: x\ntrack: sensor\nlabel: S1\nparts:\n  - id: p\n    title: p\n    steps:\n${step}`;
  it("없는 코드 파일", () => {
    expect(() => parseChapter(base("      - { id: r, type: run, title: r, code: b.py }\n"), files, "x")).toThrow(/b\.py/);
  });
  it("모르는 유형·모르는 키", () => {
    expect(() => parseChapter(base("      - { id: r, type: quiz, title: r }\n"), files, "x")).toThrow();
    expect(() => parseChapter(base("      - { id: r, type: run, title: r, code: a.py, cod: a.py }\n"), files, "x")).toThrow();
  });
  it("겹치는 단계 id", () => {
    expect(() => parseChapter(base("      - { id: r, type: run, title: r, code: a.py }\n      - { id: r, type: run, title: r2, code: a.py }\n"), files, "x")).toThrow(/r/);
  });
  it("폴더 이름과 다른 id", () => {
    expect(() => parseChapter(base("      - { id: r, type: run, title: r, code: a.py }\n"), files, "y")).toThrow(/y/);
  });
  it("줄 규칙: count 에 min·max 가 둘 다 없거나, 빈 글이거나, 모르는 inside 면 걸린다. startPasses 는 참·거짓만", () => {
    const mission = (rules: string, extra = "") => base(`      - { id: m, type: mission, title: m, instructions: i, rules: [${rules}]${extra} }\n`);
    expect(() => parseChapter(mission('{ count: { text: "a()" }, fail: f }'), files, "x")).toThrow(/count/);
    expect(() => parseChapter(mission('{ count: { text: "a()", max: 1 }, fail: f }'), files, "x")).not.toThrow();
    expect(() => parseChapter(mission('{ notHas: "  ", fail: f }'), files, "x")).toThrow();
    expect(() => parseChapter(mission('{ hasLine: { text: "a()", inside: while }, fail: f }'), files, "x")).toThrow();
    expect(() => parseChapter(mission('{ hasLine: { text: "a()", inside: loop }, fail: f }'), files, "x")).not.toThrow();
    expect(() => parseChapter(mission('{ order: ["a()"], fail: f }'), files, "x")).toThrow();
    expect(() => parseChapter(mission('{ order: ["a()", "b()"], fail: f }'), files, "x")).not.toThrow();
    expect(() => parseChapter(mission('{ notHas: "a()", fail: f }', ", startPasses: true"), files, "x")).not.toThrow();
    expect(() => parseChapter(mission('{ notHas: "a()", fail: f }', ", startPasses: yes_please"), files, "x")).toThrow();
  });
  it("정규식이 틀린 codeMatches, 범위 밖 선택지 답, 파일 밖 줄 번호", () => {
    expect(() => parseChapter(base('      - { id: m, type: mission, title: m, instructions: i, rules: [{ codeMatches: "(", fail: f }] }\n'), files, "x")).toThrow();
    expect(() => parseChapter(base('      - { id: c, type: readcheck, title: c, code: a.py, questions: [{ kind: choice, q: q, options: [a, b], answer: 2 }] }\n'), files, "x")).toThrow();
    expect(() => parseChapter(base('      - { id: c, type: readcheck, title: c, code: a.py, questions: [{ kind: line, q: q, answer: 5 }] }\n'), files, "x")).toThrow(/줄/);
  });
});

describe("그림·할 일·부품 키", () => {
  const files = { "a.py": "print(1)\n" };
  const chapter = (head: string, step = "{ id: r, type: run, title: r, code: a.py }") =>
    `id: x\norder: 1\ntitle: x\ntrack: sensor\nlabel: S1\n${head}parts:\n  - id: p\n    title: p\n    steps:\n      - ${step}\n`;
  const full = chapter(
    "summary: 요약\ncover: images/cover.svg\nmaterials:\n  - { name: LED, image: images/led.svg, note: 긴 다리가 + }\n  - { name: 점퍼선 }\nwiring: { image: images/wiring.svg, caption: 26번 핀 }\n",
    "{ id: r, type: run, title: r, code: a.py, scene: { image: images/scene.svg, caption: 교실 }, todo: [보드 연결, 실행] }",
  );

  it("새 키를 받아들이고 imageRefs 가 표지·부품·배선·장면 순으로 모은다", () => {
    const ch = parseChapter(full, files, "x");
    expect(ch.summary).toBe("요약");
    expect(allSteps(ch)[0].todo).toEqual(["보드 연결", "실행"]);
    expect(imageRefs(ch)).toEqual(["images/cover.svg", "images/led.svg", "images/wiring.svg", "images/scene.svg"]);
  });

  it("images 를 주면 없는 그림을 잡는다", () => {
    expect(() => parseChapter(full, files, "x", ["images/cover.svg", "images/led.svg", "images/wiring.svg"])).toThrow(/images\/scene\.svg/);
    expect(() => parseChapter(full, files, "x", ["images/cover.svg", "images/led.svg", "images/wiring.svg", "images/scene.svg"])).not.toThrow();
  });

  it("그림 경로 모양, 할 일 개수, 모르는 키", () => {
    expect(() => parseChapter(chapter("cover: cover.svg\n"), files, "x")).toThrow(/images/);
    expect(() => parseChapter(chapter("cover: images/../a.svg\n"), files, "x")).toThrow();
    expect(() => parseChapter(chapter("cover: images/a.png\n"), files, "x")).toThrow();
    expect(() => parseChapter(chapter("", "{ id: r, type: run, title: r, code: a.py, todo: [a, b, c, d, e] }"), files, "x")).toThrow();
    expect(() => parseChapter(chapter("", "{ id: r, type: run, title: r, code: a.py, todo: [] }"), files, "x")).toThrow();
    expect(() => parseChapter(chapter("", "{ id: r, type: run, title: r, code: a.py, scene: { img: images/a.svg } }"), files, "x")).toThrow();
    expect(() => parseChapter(chapter("materials:\n  - { name: LED, img: images/a.svg }\n"), files, "x")).toThrow();
  });
});

describe("원리·실행 결과·코드 설명 (Keyestudio 수업 구조)", () => {
  const files = { "a.py": "import time\n\nprint(1)\n" };
  const chapter = (head: string, step: string) =>
    `id: x\norder: 1\ntitle: x\ntrack: sensor\nlabel: S1\n${head}parts:\n  - id: p\n    title: p\n    steps:\n      - ${step}\n`;
  const run = "{ id: r, type: run, title: r, code: a.py, expected: 불이 켜져요, codeNotes: [{ line: 1, note: 시간 기능 }, { line: 3, note: 출력 }] }";
  const rc = (line: number) =>
    `{ id: c, type: readcheck, title: c, code: a.py, questions: [{ kind: number, q: q, answer: 1 }], codeNotes: [{ line: ${line}, note: n }] }`;

  it("원리·실행 결과·코드 설명을 받아들이고, 원리 그림도 그림 참조에 든다", () => {
    const ch = parseChapter(chapter("principle: { body: 전기가 돌아요, image: images/p.svg }\n", run), files, "x", ["images/p.svg"]);
    expect(ch.principle).toEqual({ body: "전기가 돌아요", image: "images/p.svg" });
    const step = allSteps(ch)[0];
    if (step.type !== "run") throw new Error("run 아님");
    expect(step.expected).toBe("불이 켜져요");
    expect(step.codeNotes).toEqual([{ line: 1, note: "시간 기능" }, { line: 3, note: "출력" }]);
    expect(imageRefs(ch)).toEqual(["images/p.svg"]);
    expect(() => parseChapter(chapter("principle: { body: 글, image: images/p.svg }\n", run), files, "x", [])).toThrow(/images\/p\.svg/);
    expect(parseChapter(chapter("principle: { body: 그림 없는 원리 }\n", rc(3)), files, "x").principle).toEqual({ body: "그림 없는 원리" });
  });

  it("코드 설명 줄 번호가 파일 줄 수 밖이면 걸린다 (run·readcheck)", () => {
    expect(() => parseChapter(chapter("", rc(4)), files, "x")).toThrow(/코드 설명 1: 4번 줄/);
    expect(() => parseChapter(chapter("", "{ id: r, type: run, title: r, code: a.py, codeNotes: [{ line: 9, note: n }] }"), files, "x")).toThrow(/9번 줄/);
  });

  it("모양이 틀린 키", () => {
    expect(() => parseChapter(chapter("principle: { body: \"\" }\n", rc(1)), files, "x")).toThrow();
    expect(() => parseChapter(chapter("principle: { text: 글 }\n", rc(1)), files, "x")).toThrow();
    expect(() => parseChapter(chapter("", "{ id: r, type: run, title: r, code: a.py, codeNotes: [] }"), files, "x")).toThrow();
    expect(() => parseChapter(chapter("", "{ id: r, type: run, title: r, code: a.py, codeNotes: [{ line: 0, note: n }] }"), files, "x")).toThrow();
    expect(() => parseChapter(chapter("", "{ id: r, type: run, title: r, code: a.py, codeNotes: [{ line: 1, text: n }] }"), files, "x")).toThrow();
    // expected 는 run 에만, codeNotes 는 run·readcheck 에만
    expect(() => parseChapter(chapter("", "{ id: c, type: readcheck, title: c, code: a.py, questions: [{ kind: number, q: q, answer: 1 }], expected: e }"), files, "x")).toThrow();
    expect(() => parseChapter(chapter("", "{ id: p, type: predict, title: p, code: a.py, blanks: [{ q: q }], codeNotes: [{ line: 1, note: n }] }"), files, "x")).toThrow();
  });

  it("모든 챕터: 코드 설명 줄이 파일 안의 빈 줄 아닌 줄을 가리키고, 원리 그림이 있다", () => {
    for (const dir of chapterDirs()) {
      const { yaml, files: f, images } = readDir(dir);
      const ch = parseChapter(yaml, f, dir, images);
      if (ch.principle?.image) expect(images, `${dir} 원리 그림`).toContain(ch.principle.image);
      for (const s of allSteps(ch)) {
        if ((s.type !== "run" && s.type !== "readcheck") || !s.codeNotes) continue;
        const lines = ch.files[s.code].replace(/\n$/, "").split("\n");
        for (const n of s.codeNotes) expect(lines[n.line - 1]?.trim(), `${dir}/${s.id} ${n.line}번 줄`).toBeTruthy();
      }
    }
  });
});

describe("그림 원문 거르기", () => {
  it("script·on* 처리기·javascript: 주소·XML 선언을 뺀다", () => {
    const dirty = `<?xml version="1.0"?>\n<svg viewBox="0 0 10 10" onload="alert(1)"><script>alert(2)</script><a href="javascript:x()"><rect onclick='y()' width="1"/></a></svg>`;
    const clean = sanitizeSvg(dirty);
    expect(clean).toBe(`<svg viewBox="0 0 10 10"><a><rect width="1"/></a></svg>`);
    expect(unsafeSvgReason(clean)).toBeNull();
    expect(unsafeSvgReason(dirty)).not.toBeNull();
  });

  it("모르는 이름·모양이 틀린 참조는 undefined", async () => {
    for (const [id, ref] of [["01-led", "images/없는그림.svg"], ["01-led", "../x.svg"], ["../x", "images/a.svg"], ["01-led", undefined]] as const) {
      expect(chapterImage(id, ref)).toBeUndefined();
      expect(hasChapterImage(id, ref)).toBe(false);
      expect(await loadChapterImage(id, ref)).toBeUndefined();
    }
  });
});

describe("src/track 은 React·Blockly 에 기대지 않는다", () => {
  const dir = join(process.cwd(), "src/track");
  for (const f of readdirSync(dir).filter((f) => f.endsWith(".ts") && !f.endsWith(".test.ts"))) {
    it(f, () => {
      const text = readFileSync(join(dir, f), "utf8");
      expect(text).not.toMatch(/from\s+["'](blockly|react)/);
      expect(text).not.toMatch(/from\s+["']@\/(blocks|components|app|codegen|device)/);
    });
  }
});

describe("확장 보드 그림 (.expansion.svg)", () => {
  const all = () => chapterDirs().map((dir) => {
    const { yaml, files, images } = readDir(dir);
    return { dir, ch: parseChapter(yaml, files, dir, images), images };
  });
  const figures = (ch: LoadedChapter) => [
    ...(ch.wiring ? [{ at: "wiring", f: ch.wiring }] : []),
    ...allSteps(ch).flatMap((s) => (s.scene ? [{ at: s.id, f: s.scene }] : [])),
  ];
  const variant = (ref: string) => ref.replace(/\.svg$/, ".expansion.svg");

  it("확장 보드판이 있는 그림의 설명이 보드마다 다르면(captionDevkit) captionExpansion 도 있고, captionExpansion 은 확장 보드판이 있는 그림에만", () => {
    for (const { dir, ch, images } of all()) {
      for (const { at, f } of figures(ch)) {
        const has = images.includes(variant(f.image));
        if (has && f.captionDevkit) expect(f.captionExpansion, `${dir} ${at}: ${variant(f.image)} 의 captionExpansion`).toBeTruthy();
        if (f.captionExpansion) expect(has, `${dir} ${at}: captionExpansion 이 있는데 ${variant(f.image)} 가 없음`).toBe(true);
      }
    }
  });

  it("확장 보드 그림: 제목은 「확장 보드」 로 시작, 점퍼 표시가 있고 한 챕터 안에서 모두 같다. 확장 보드 배선도가 있으면 준비물에 board: expansion", async () => {
    for (const { dir, ch, images } of all()) {
      const xs = images.filter((r) => r.endsWith(".expansion.svg"));
      if (!xs.length) continue;
      const jumpers = new Set<string>();
      for (const ref of xs) {
        const svg = (await loadChapterImage(dir, ref))!;
        expect(/<title[^>]*>([^<]*)</.exec(svg)?.[1].trim().startsWith("확장 보드"), `${dir}/${ref} 제목`).toBe(true);
        const j = /data-expansion-jumper="(3V3|5V)"/.exec(svg)?.[1];
        expect(j, `${dir}/${ref} 점퍼 표시`).toBeTruthy();
        jumpers.add(j!);
      }
      expect([...jumpers], `${dir}: 확장 보드 그림의 점퍼가 서로 다름`).toHaveLength(1);
      if (ch.wiring && images.includes(variant(ch.wiring.image))) {
        expect(ch.materials?.some((m) => m.board === "expansion"), `${dir}: board: expansion 준비물`).toBe(true);
      }
    }
  });
});

describe("미션 정답 단추", () => {
  it("answerVariants 에 answerCode 와 같은 파일을 다시 넣지 않는다 (교사 모드 단추가 겹침)", () => {
    const bad: string[] = [];
    for (const dir of chapterDirs()) {
      const { yaml, files, images } = readDir(dir);
      const ch = parseChapter(yaml, files, dir, images);
      for (const s of allSteps(ch)) {
        if (s.type !== "mission" || !s.answerVariants) continue;
        const names = [s.answerCode, ...s.answerVariants.map((v) => v.file)].filter(Boolean);
        if (new Set(names).size !== names.length) bad.push(`${dir}/${s.id}`);
      }
    }
    expect(bad).toEqual([]);
  });
});
