// 사용: node scripts/wiring/project-art.mjs
// 자율 프로젝트의 「부품 고르기」 카드 그림: 부품마다 하나씩 src/track/projects/art/<부품 id>.svg 로 쓴다.
// 배선 그림과 같은 부품 그림(parts.mjs)을 그대로 쓴다 — 학생이 수업에서 본 그 부품으로 알아보게.
// 부품을 더하면 여기 ART 에도 한 줄 더한다 (projects.test.ts 가 빠진 그림을 잡는다).
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { endScene, startScene } from "./record.mjs";
import * as P from "./parts.mjs";

const at = (x, y) => ({ x, y });
/** 버튼은 브레드보드 구멍 자리를 받는다: 홈을 사이에 둔 두 줄만 흉내 낸다 */
const padBoard = { hole: (col, row) => at(20 + col * 20, row === "e" ? 20 : 60) };

/** 터치 패드: 4번 핀에 꽂은 선 끝을 손가락으로 건드린다 (11장) */
function touchPad() {
  return [
    `<path d="M8 58 C24 58 30 40 52 40" stroke="#f59f00" stroke-width="4"/>`,
    `<rect x="48" y="33" width="16" height="14" rx="2" fill="#212529" stroke="#f59f00" stroke-width="2.5"/>`,
    `<rect x="64" y="37" width="14" height="6" rx="1" fill="#ced4da" stroke="#868e96" stroke-width="1.5"/>`,
    // 손가락
    `<path d="M92 4 V34 a10 10 0 0 1 -20 0 V4" fill="#f2c9a0" stroke="#b98a5e"/>`,
    `<path d="M76 30 a6 6 0 0 0 12 0" stroke="#b98a5e" stroke-width="1.5"/>`,
    `<path d="M62 22 q-6 8 -2 16 M56 16 q-10 14 -3 28" stroke="#f59f00" stroke-width="2"/>`,
  ].join("");
}

/** 등록 카드 (RFID 옆에 함께) */
const card = (x, y) =>
  `<rect x="${x}" y="${y}" width="62" height="40" rx="5" fill="#1c7ed6" stroke="currentColor"/><rect x="${x + 8}" y="${y + 9}" width="16" height="11" rx="2" fill="#ffd43b" stroke="none"/><path d="M${x + 8} ${y + 29} h30" stroke="#a5d8ff" stroke-width="3"/>`;

/** 부품 id → { svg, box: [x, y, w, h] } */
const ART = {
  ultrasonic: () => ({ svg: P.ultrasonic(0, 0, { title: "" }).svg, box: [0, 0, 152, 110] }),
  light: () => ({ svg: P.ldrModule(0, 0, { title: "" }).svg, box: [0, 0, 84, 162] }),
  soil: () => ({ svg: P.sensor3(0, 0, "soil", { title: "" }).svg, box: [0, 0, 76, 122] }),
  water: () => ({ svg: P.sensor3(0, 0, "water", { title: "" }).svg, box: [0, 0, 76, 122] }),
  dht: () => ({ svg: P.sensor3(0, 0, "dht", { title: "" }).svg, box: [0, 0, 76, 82] }),
  pir: () => ({ svg: P.sensor3(0, 0, "pir", { title: "" }).svg, box: [0, 0, 76, 82] }),
  sound: () => ({ svg: P.sensor3(0, 0, "sound", { title: "" }).svg, box: [0, 0, 76, 82] }),
  flame: () => ({ svg: P.sensor3(0, 0, "flame", { title: "" }).svg, box: [0, 0, 76, 82] }),
  tilt: () => ({ svg: P.tiltSwitch(at(10, 60), at(30, 60)).svg, box: [0, 16, 40, 46] }),
  obstacle: () => ({ svg: P.irObstacle(0, 0, { title: "" }).svg, box: [0, 0, 64, 162] }),
  button: () => ({ svg: P.button(padBoard, 0, { color: "#e03131" }).svg, box: [16, 16, 48, 48] }),
  touch: () => ({ svg: touchPad(), box: [4, 0, 92, 64] }),
  knob: () => ({ svg: P.potentiometer(at(10, 70), at(30, 70), at(50, 70)).svg, box: [4, 20, 52, 52] }),
  rfid: () => ({ svg: P.rfid(0, 12, { title: "" }).svg + card(142, 46), box: [0, 0, 206, 124] }),
  led: () => ({ svg: P.led(at(10, 70), at(30, 70), "#e03131", { label: false }).svg, box: [2, 22, 36, 50] }),
  rgb: () => ({ svg: P.rgbModule(0, 0, { title: "" }).svg, box: [0, 0, 146, 170] }),
  buzzer: () => ({ svg: P.buzzer(at(10, 60), at(30, 60), { active: true }).svg, box: [0, 14, 40, 48] }),
  servo: () => ({ svg: P.servoWithPlug(8, 0, { title: false }).svg, box: [0, -2, 130, 58] }),
  relay: () => ({ svg: P.relay(0, 30, { title: "" }).svg + P.waterPump(128, 14, { hose: "right" }).svg, box: [0, -4, 250, 136] }),
  fan: () => ({ svg: P.fan(0, 0, { title: "" }).svg, box: [0, 0, 110, 104] }),
  oled: () => ({ svg: P.oled(0, 12, { title: "" }).svg, box: [0, 0, 108, 124] }),
};

const PAD = 6;
const dir = join(import.meta.dirname, "../../src/track/projects/art");
mkdirSync(dir, { recursive: true });
for (const [id, make] of Object.entries(ART)) {
  startScene();
  const { svg, box } = make();
  endScene();
  const [x, y, w, h] = box;
  const doc = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x - PAD} ${y - PAD} ${w + PAD * 2} ${h + PAD * 2}" aria-hidden="true" font-family="inherit" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
  ${svg}
</svg>
`;
  writeFileSync(join(dir, `${id}.svg`), doc);
  console.log("wrote", id);
}
