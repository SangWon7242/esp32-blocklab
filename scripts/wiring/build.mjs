// 사용: node scripts/wiring/build.mjs <챕터 id> [출력 폴더]
// scripts/wiring/chapters/<id>.mjs 의 그림 명세를 content/chapters/<id>/images/ (또는 출력 폴더)에 쓴다.
// 명세: export default { "wiring-x.svg": { plus: () => svg, devkit: () => svg } }
//   plus → wiring-x.svg (ESP32 Plus 확장 보드, 기본), devkit → wiring-x.devkit.svg (기본 보드 DevKit 38핀)
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { endScene, startScene } from "./record.mjs";
import { shiftColumnText } from "./common.mjs";
import { addFlow } from "./flow.mjs";

/** 그림을 그리고, 브레드보드 열 번호를 민 그림(parts.mjs breadboard 의 shift)이면 글의 "N번 줄" 도 민다 */
function endScene_(fn) {
  const raw = fn();
  const scene = endScene();
  const shifts = [...new Set(scene.breadboards.filter((b) => b.holes.length).map((b) => b.shift ?? 0))];
  if (shifts.length > 1) console.warn(`BBWARN 브레드보드마다 열 번호 밀기가 달라요 (${shifts.join(", ")}) — 글의 열 번호를 손으로 맞추세요`);
  const shift = shifts.length === 1 ? shifts[0] : 0;
  if (shift) console.log(`SHIFT ${shift}`);
  return { ...scene, svg: shift ? shiftColumnText(raw, shift) : raw };
}

// 3D 배선 보기(<이름>.3d.json): 그림의 모든 조각이 3D 로 그릴 줄 아는 부품일 때만 함께 낸다 (record.mjs 의 unsupported).

const [, , id, outDir] = process.argv;
if (!id) throw new Error("챕터 id 를 주세요 (예: 10-auto-door)");
const spec = (await import(`./chapters/${id}.mjs`)).default;
const dir = outDir ?? join(import.meta.dirname, "../../content/chapters", id, "images");
mkdirSync(dir, { recursive: true });
for (const [name, make] of Object.entries(spec)) {
  const variants = typeof make === "function" ? { plus: make } : make;
  for (const [board, fn] of Object.entries(variants)) {
    const file = board === "plus" ? name : name.replace(/\.svg$/, `.${board}.svg`);
    startScene();
    const scene = endScene_(fn);
    const { composed, unsupported, svg: drawn, ...recorded } = scene;
    const is3d = composed && !unsupported && /^wiring-/.test(name);
    // 3D 장면 높이는 신호 흐름 범례를 붙이기 전 그림 높이
    const height = Number(/viewBox="0 0 \d+ (\d+)"/.exec(drawn)?.[1] ?? 0);
    // 선마다 그린 길(pts)은 그림의 신호 흐름 화살표에만 쓰고 3D 장면에는 넣지 않는다
    const sceneData = { ...recorded, wires: recorded.wires.map(({ pts, ...w }) => w) };
    const svg = is3d ? await addFlow(drawn, { board, height, ...recorded }) : drawn;
    writeFileSync(join(dir, file), svg);
    console.log("wrote", join(dir, file));
    const out3d = join(dir, file.replace(/\.svg$/, ".3d.json"));
    if (!is3d) rmSync(out3d, { force: true });
    else {
      writeFileSync(out3d, JSON.stringify({ board, height, ...sceneData }) + "\n");
      console.log("wrote", out3d);
    }
  }
}
