// 자율 프로젝트의 3D 배선 장면: 38핀 확장 보드 + 고른 부품 + 점퍼선을 규칙으로 배치한다.
// 수업 그림(chapters/*.mjs)은 손으로 배치하지만, 조합은 1800가지가 넘어 그릴 수 없다 → 같은 부품 함수로 자리만 규칙으로 정한다.
// 파일을 쓰지 않고 장면 객체만 돌려주므로 브라우저(자율 프로젝트 화면)와 node(시험)에서 함께 쓴다.
//
//   위: 브레드보드 (LED · 버튼 · 부저 · 손잡이 · 기울기 스위치 · 초음파 Echo 저항 — 부품마다 정해진 줄)
//   가운데: 확장 보드
//   아래: 모듈 한 줄 (핀이 보드 쪽을 본다). 서보는 S · V · G 기둥에 바로 꽂는다
//
// 전원: 서보 · 릴레이가 있으면 JUMP 점퍼 5V (V 줄이 5V), 아니면 3.3V.
//   V 줄 전압과 같은 3핀 모듈은 제 칸의 G · V · S 에, 다르면 V 만 전원 헤더(3V) · 5V 칸으로 보낸다. G 는 늘 제 칸의 G.
import { COLORS as C, ffWire, mfWire, wire } from "./common.mjs";
import { endScene, mark, pt, rec, startScene } from "./record.mjs";
import { columnServo, makeExpansion } from "./boards/expansion.mjs";
import { echoDivider } from "./echo-divider.mjs";
import {
  breadboard, button, buzzer, fan, irObstacle, ldrModule, led, oled, potentiometer, relay, resistor, rfid, rgbModule,
  sensor3, tiltSwitch, ultrasonic, waterPump,
} from "./parts.mjs";

/** 10kΩ 색 띠: 갈색-검정-주황 */
const TEN_K = ["#8b5a2b", "#212529", "#f76707"];

/** 브레드보드에 꽂는 부품 (하나라도 있으면 브레드보드를 놓는다) */
const ON_BREADBOARD = new Set(["led", "button", "buzzer", "knob", "tilt", "ultrasonic"]);
/** 브레드보드 줄 번호 (부품마다 자리가 정해져 있어 어떤 조합이든 겹치지 않는다) */
const COL = {
  divider: 1, // Echo 1 · 가운데 4 · GND 7
  led: { cathode: 9, anode: 10, sig: 13 },
  buzzer: { plus: 15, minus: 17 },
  button: 19, // 19 · 21
  knob: [23, 24, 25],
  tilt: { r: 27, t: 28, n: 30 },
};
/** 3핀 센서 모듈 (G V S) */
const SENSOR3 = new Set(["soil", "water", "dht", "pir", "sound", "flame"]);
/** 부품이 쓰는 전원 (없으면 신호선뿐) */
const POWER = {
  ultrasonic: "5V", light: "3V3", soil: "3V3", water: "3V3", dht: "3V3", pir: "5V", sound: "3V3", flame: "3V3",
  obstacle: "3V3", rfid: "3V3", oled: "3V3", servo: "5V", relay: "5V", fan: "5V",
};
/** 아래 줄에 놓는 모듈의 폭 */
const WIDTH = {
  ultrasonic: 152, light: 84, soil: 76, water: 76, dht: 76, pir: 76, sound: 76, flame: 76, obstacle: 64, touch: 110,
  rfid: 130, rgb: 146, relay: 230, fan: 110, oled: 108,
};
const GAP = 64;

/** 호일 터치 패드 + 악어 클립 (클립 입이 (x, y), 호일은 그 아래) */
function foilPad(x, y) {
  const fx = x - 50, fy = y + 18;
  rec("parts", { type: "touch", pad: { x: fx - 3, y: fy, w: 103, h: 45 }, clip: pt({ x, y }), label: "호일 터치 패드" });
  return mark(`<path d="M${fx} ${fy + 6} l22 -6 l26 5 l30 -4 l22 6 l-3 34 l-24 4 l-28 -5 l-26 4 l-22 -3 z" fill="#ced4da" stroke="#868e96" stroke-width="2"/>`);
}

/**
 * parts: [{ id, pins }] — id 는 자율 프로젝트 부품 id, pins 는 그 부품의 핀(역할 → GPIO 번호).
 * 반환: 3D 장면(Scene3D) + index(부품 id → scene.parts 의 번호) + jumper.
 */
export function projectScene(parts) {
  const ids = new Set(parts.map((p) => p.id));
  const pinsOf = (id) => parts.find((p) => p.id === id)?.pins ?? {};
  const jumper = ids.has("servo") || ids.has("relay") ? "5V" : "3V3";
  const needBb = parts.some((p) => ON_BREADBOARD.has(p.id));

  startScene();
  // 부품을 그릴 때마다 기록(scene.parts)에 몇 개가 쌓이는지 따로 센다 (부품 id → 3D 부품 번호)
  let partCount = 0;
  const index = {};
  /** fn 이 기록한 부품 n 개 가운데 main 번째(기본 마지막)를 그 부품의 대표로 적는다 */
  const place = (id, n, fn, main = n - 1) => { const out = fn(); index[id] = partCount + main; partCount += n; return out; };

  const bb = needBb ? breadboard({ x: 100, y: 30, rails: { top: false, bottom: false } }) : null;
  // 서보가 위쪽 기둥에 꽂히면 몸통이 보드 위로 나오므로 그만큼 띄운다
  const probe = makeExpansion({ x: 22, y: 0, jumper });
  const servoSide = ids.has("servo") ? probe.triple(pinsOf("servo").pin)?.side : null;
  const boardY = (bb ? bb.y + bb.h + 30 : 30) + (servoSide === "top" ? 100 : 0);
  const b = makeExpansion({ x: 22, y: boardY, jumper });
  const bot = b.bounds.y + b.bounds.h;
  const rowY = bot + (servoSide === "bot" ? 170 : 90);

  const used = [], rows = [];
  // GND 로 고를 G 핀은 부품이 신호선으로 쓰는 칸(기둥)을 피한다 — 그 칸의 G 는 그 부품이 쓸 수 있다
  const taken = parts.flatMap((p) => Object.values(p.pins)).map((n) => b.triple(n)?.S).filter(Boolean);
  const use = (p) => { used.push(p); taken.push(p); return p; };
  let n33 = 0, n5 = 0;
  /** 3.3V 한 가닥: 전원 헤더 3V (둘) */
  const v33 = () => {
    if (n33 >= 2) throw new Error("3.3V 를 꽂을 전원 헤더 핀이 모자라요");
    return use(b.power("3V3", n33++));
  };
  /** 5V 한 가닥: 위 줄 5V 칸 S → 전원 헤더 5V (둘) */
  const v5 = () => {
    if (n5 >= 3) throw new Error("5V 를 꽂을 핀이 모자라요");
    return use(b.power("5V", n5++));
  };
  const gndNear = (at, side) => use(b.ground(at, { side, avoid: taken }));
  const gpio = (n) => use(b.gpio(n));
  const sameAsColumn = (id) => POWER[id] === jumper;
  const vLabel = (id) => (POWER[id] === "5V" ? "5V" : "3.3V");

  /* ── 브레드보드 부품 ── */
  if (bb) {
    const j = (c) => bb.hole(c, "j");
    if (ids.has("led")) {
      const L = COL.led, pin = gpio(pinsOf("led").pin);
      place("led", 2, () => {
        resistor(bb.hole(L.anode, "h"), bb.hole(L.sig, "h"), { label: "220Ω" });
        led(bb.hole(L.anode, "f"), bb.hole(L.cathode, "f"), "#e03131");
      });
      mfWire(pin, j(L.sig), C.yellow);
      const g = gndNear(j(L.cathode), "top");
      mfWire(g, j(L.cathode), C.black);
      rows.push({ colors: [C.yellow], part: `${pin.label} 칸 S`, to: `${L.sig}번 줄 → 220Ω 저항 → ${L.anode}번 줄 LED 긴 다리(+)` });
      rows.push({ colors: [C.black], part: `LED 짧은 다리(−) ${L.cathode}번 줄`, to: `${g.label} 핀 (검정 G 는 모두 GND)` });
    }
    if (ids.has("buzzer")) {
      const Z = COL.buzzer, pin = gpio(pinsOf("buzzer").pin);
      place("buzzer", 1, () => buzzer(bb.hole(Z.plus, "f"), bb.hole(Z.minus, "f"), { active: true }));
      mfWire(pin, j(Z.plus), C.orange);
      const g = gndNear(j(Z.minus), "top");
      mfWire(g, j(Z.minus), C.black);
      rows.push({ colors: [C.orange], part: `${pin.label} 칸 S`, to: `${Z.plus}번 줄 부저 + 다리` });
      rows.push({ colors: [C.black], part: `부저 − 다리 ${Z.minus}번 줄`, to: `${g.label} 핀` });
    }
    if (ids.has("button")) {
      const c = COL.button, pin = gpio(pinsOf("button").pin);
      place("button", 1, () => button(bb, c));
      mfWire(pin, j(c), C.green);
      // 대각선 반대쪽 다리(오른쪽 위)는 홈 건너 a~e 칸 → GND
      const far = bb.hole(c + 2, "a");
      const g = gndNear(j(c + 2), "top");
      mfWire(g, far, C.black);
      rows.push({ colors: [C.green], part: `${pin.label} 칸 S`, to: `${c}번 줄 버튼 다리` });
      rows.push({ colors: [C.black], part: `버튼 대각선 반대쪽 다리 ${c + 2}번 줄(위 칸)`, to: `${g.label} 핀` });
    }
    if (ids.has("knob")) {
      const [l, m, r] = COL.knob, pin = gpio(pinsOf("knob").pin);
      place("knob", 1, () => potentiometer(bb.hole(l, "f"), bb.hole(m, "f"), bb.hole(r, "f")));
      const v = v33();
      mfWire(v, j(l), C.red);
      mfWire(pin, j(m), C.blue);
      const g = gndNear(j(r), "top");
      mfWire(g, j(r), C.black);
      rows.push({ colors: [C.blue], part: `${pin.label} 칸 S`, to: `${m}번 줄 손잡이 가운데 다리` });
      rows.push({ colors: [C.red, C.black], part: `손잡이 양쪽 다리 ${l}번 · ${r}번 줄`, to: `전원 헤더 3V · ${g.label} 핀` });
    }
    if (ids.has("tilt")) {
      const T = COL.tilt, pin = gpio(pinsOf("tilt").pin);
      place("tilt", 2, () => {
        resistor(bb.hole(T.n, "h"), bb.hole(T.r, "h"), { bands: TEN_K, label: "10kΩ" });
        tiltSwitch(bb.hole(T.n, "f"), bb.hole(T.t, "f"));
      });
      const v = v33();
      mfWire(v, j(T.r), C.red);
      mfWire(pin, j(T.n), C.green);
      const g = gndNear(j(T.t), "top");
      mfWire(g, j(T.t), C.black);
      rows.push({ colors: [C.green], part: `${pin.label} 칸 S`, to: `${T.n}번 줄 (기울기 스위치와 10kΩ 사이)` });
      rows.push({ colors: [C.red, C.black], part: `10kΩ 끝 ${T.r}번 줄 · 스위치 ${T.t}번 줄`, to: `전원 헤더 3V · ${g.label} 핀` });
    }
  }

  /* ── 아래 줄 모듈 (핀이 위 = 보드 쪽) ── */
  let x = 40;
  const slot = (id) => { const at = x; x += WIDTH[id] + GAP; return at; };
  /** 3핀(G V S) 모듈을 GPIO 칸에: 전압이 V 줄과 같으면 칸의 V, 다르면 전원 핀 */
  const threePin = (id, name, mod, sName, color) => {
    const n = pinsOf(id).pin;
    const t = b.triple(n);
    const s = use(t.S), g = use(t.G);
    ffWire(mod[sName], s, color);
    ffWire(mod.G ?? mod.GND, g, C.black);
    const vPin = mod.V ?? mod.VCC;
    if (sameAsColumn(id)) {
      ffWire(vPin, use(t.V), C.red);
      rows.push({ colors: [C.black, C.red, color], part: `${name} G · V · ${sName}`, to: `${s.label.replace(/ S$/, "")} 칸 G · V · S` });
    } else {
      const v = POWER[id] === "5V" ? v5() : v33();
      ffWire(vPin, v, C.red);
      rows.push({ colors: [color, C.black], part: `${name} ${sName} · G`, to: `${s.label.replace(/ S$/, "")} 칸 S · G` });
      rows.push({ colors: [C.red], part: `${name} V`, to: `${v.label} (${vLabel(id)})` });
    }
  };

  for (const { id } of parts) {
    if (SENSOR3.has(id)) {
      const names = { soil: "토양 수분 센서", water: "수위 센서", dht: "온습도 센서", pir: "사람 감지 센서", sound: "소리 센서", flame: "불꽃 센서" };
      const m = place(id, 1, () => sensor3(slot(id), rowY, id, { side: "top", title: false }));
      threePin(id, names[id], m.pins, "S", C.green);
    } else if (id === "light") {
      const m = place(id, 1, () => ldrModule(slot(id), rowY, { side: "top", title: false }));
      threePin(id, "조도 센서", m.pins, "AO", C.green);
    } else if (id === "obstacle") {
      const m = place(id, 1, () => irObstacle(slot(id), rowY, { side: "top", title: false }));
      threePin(id, "장애물 감지 센서", m.pins, "DO", C.green);
    } else if (id === "ultrasonic") {
      const p = pinsOf(id);
      const div = place("_divider", 2, () => echoDivider(bb, COL.divider, { order: "echo-first" })); // 저항 둘: 1kΩ · 2kΩ
      const m = place(id, 1, () => ultrasonic(slot(id), rowY, { side: "top", title: false }));
      const vcc = v5(), trig = gpio(p.trig), echo = gpio(p.echo);
      ffWire(m.pins.VCC, vcc, C.red);
      ffWire(m.pins.Trig, trig, C.yellow);
      wire(m.pins.Echo, div.holes.echo, C.green, { ends: ["f", "m"] });
      wire(m.pins.GND, div.holes.gndSensor, C.black, { ends: ["f", "m"] });
      mfWire(echo, div.holes.pin, C.purple);
      const g = gndNear(div.holes.gndBoard, "top");
      mfWire(g, div.holes.gndBoard, C.black);
      rows.push({ colors: [C.red], part: "초음파 VCC", to: `${vcc.label} (늘 5V)` });
      rows.push({ colors: [C.yellow], part: "초음파 Trig", to: `${trig.label} 칸 S` });
      rows.push({ colors: [C.green], part: "초음파 Echo", to: `${div.cols.echo}번 줄 → 1kΩ → ${div.cols.mid}번 줄` });
      rows.push({ colors: [C.purple], part: `${echo.label} 칸 S`, to: `${div.cols.mid}번 줄 (1kΩ 과 2kΩ 사이)` });
      rows.push({ colors: [C.black], part: `초음파 GND · ${g.label} 핀`, to: `${div.cols.gnd}번 줄 ← 2kΩ ← ${div.cols.mid}번 줄` });
    } else if (id === "touch") {
      const at = slot(id);
      const clip = { x: at + 55, y: rowY - 10 };
      place(id, 1, () => foilPad(clip.x, clip.y));
      const pin = gpio(pinsOf(id).pin);
      wire(pin, clip, C.purple, { ends: ["f", "m"] });
      rows.push({ colors: [C.purple], part: `${pin.label} 칸 S`, to: "악어 클립 → 호일 터치 패드" });
    } else if (id === "rfid" || id === "oled") {
      const name = id === "rfid" ? "카드 리더기" : "OLED 화면";
      const m = place(id, 1, () => (id === "rfid" ? rfid : oled)(slot(id), rowY, { side: "top", title: false }));
      const p = pinsOf(id);
      if (id === "rfid" && p.scl !== undefined && p.scl !== 22) {
        // 화면과 함께 쓸 때: 카드 리더기는 따로 SCL · SDA 칸으로 (같은 두 선을 나눠 쓰면 화면이 안 켜진다)
        const scl = gpio(p.scl), sda = gpio(p.sda);
        ffWire(m.pins.SCL, scl, C.purple);
        ffWire(m.pins.SDA, sda, C.blue);
        const g = use(b.triple(p.scl).G);
        ffWire(m.pins.GND, g, C.black);
        const v = jumper === "3V3" ? use(b.triple(p.scl).V) : v33();
        ffWire(m.pins.VCC, v, C.red);
        rows.push({ colors: [C.blue, C.purple], part: `${name} SDA · SCL`, to: `${sda.label} · ${scl.label} 칸 S` });
        rows.push({ colors: [C.black, C.red], part: `${name} GND · VCC`, to: `${g.label} 핀 · ${v.label} (3.3V)` });
      } else {
        const bus = b.i2c(0);
        ffWire(m.pins.GND, use(bus.GND), C.black);
        ffWire(m.pins.SDA, use(bus.SDA), C.blue);
        ffWire(m.pins.SCL, use(bus.SCL), C.purple);
        // I2C 헤더 VCC 는 V 줄을 따라간다: 카드 리더기는 3.3V 만 되므로 점퍼가 5V 면 전원 헤더 3V 로
        const v = id === "rfid" && jumper === "5V" ? v33() : use(bus.VCC);
        ffWire(m.pins.VCC, v, C.red);
        rows.push({ colors: [C.black, C.red], part: `${name} GND · VCC`, to: `I2C 헤더 GND · ${v === bus.VCC ? "VCC" : "전원 헤더 3V"}` });
        rows.push({ colors: [C.blue, C.purple], part: `${name} SDA · SCL`, to: "I2C 헤더 D21 · D22" });
      }
    } else if (id === "rgb") {
      const p = pinsOf(id);
      const m = place(id, 1, () => rgbModule(slot(id), rowY, { side: "top", title: false }));
      const r = gpio(p.r), g = gpio(p.g), bl = gpio(p.b);
      ffWire(m.pins.R, r, C.red);
      ffWire(m.pins.G, g, C.green);
      ffWire(m.pins.B, bl, C.blue);
      const gnd = gndNear(m.pins["-"], "bot");
      ffWire(m.pins["-"], gnd, C.black);
      rows.push({ colors: [C.red, C.green, C.blue], part: "RGB LED R · G · B", to: `${r.label} · ${g.label} · ${bl.label} 칸 S` });
      rows.push({ colors: [C.black], part: "RGB LED −", to: `${gnd.label} 핀` });
    } else if (id === "fan") {
      const p = pinsOf(id);
      const m = place(id, 1, () => fan(slot(id), rowY, { side: "top", title: false }));
      const a = gpio(p.a), bn = gpio(p.b), v = v5();
      ffWire(m.pins["IN+"], a, C.yellow);
      ffWire(m.pins["IN−"], bn, C.green);
      ffWire(m.pins.V, v, C.red);
      const gnd = gndNear(m.pins.G, "bot");
      ffWire(m.pins.G, gnd, C.black);
      rows.push({ colors: [C.yellow, C.green], part: "팬 IN+ · IN−", to: `${a.label} · ${bn.label} 칸 S` });
      rows.push({ colors: [C.red, C.black], part: "팬 V · G", to: `${v.label} · ${gnd.label} 핀` });
    } else if (id === "relay") {
      const at = slot(id);
      // 물통 · 펌프가 왼쪽, 릴레이가 오른쪽 (입력 핀이 위, 나사 단자가 아래)
      const tank = place("_pump", 1, () => waterPump(at, rowY - 8, { w: 80, h: 100, hose: "left" }));
      const m = place(id, 1, () => relay(at + 120, rowY, { side: "top", title: false }));
      const t = b.triple(pinsOf(id).pin);
      const s = use(t.S), v = use(t.V), g = use(t.G);
      ffWire(m.pins.S, s, C.yellow);
      ffWire(m.pins.V, v, C.red);
      ffWire(m.pins.G, g, C.black);
      const com = v5();
      wire(com, m.pins.COM, C.red, { ends: ["f", "m"] });
      wire(m.pins.NO, tank.plus, C.red, { ends: ["m", "m"] });
      const gnd = gndNear(tank.minus, "bot");
      ffWire(tank.minus, gnd, C.black);
      rows.push({ colors: [C.black, C.red, C.yellow], part: "릴레이 G · V · S", to: `${s.label.replace(/ S$/, "")} 칸 G · V · S (V 는 점퍼 5V)` });
      rows.push({ colors: [C.red], part: "릴레이 COM", to: `${com.label}` });
      rows.push({ colors: [C.red], part: "릴레이 NO", to: "펌프 빨강(+)" });
      rows.push({ colors: [C.black], part: "펌프 검정(−)", to: `${gnd.label} 핀` });
    } else if (id === "servo") {
      const t = b.triple(pinsOf(id).pin);
      use(t.S); use(t.V); use(t.G);
      place(id, 1, () => columnServo(t, { title: false }));
      rows.push({ colors: ["#8b5a2b", C.red, C.orange], part: "서보 갈색 · 빨강 · 주황", to: `${t.S.label.replace(/ S$/, "")} 칸 G · V · S 에 플러그를 그대로 (V 는 점퍼 5V)` });
    }
  }

  // 보드는 맨 뒤에 기록한다 (b.draw 가 쓴 핀을 표시한다)
  b.draw(used);
  const scene = endScene();
  const bottom = Math.max(bot, ...scene.parts.map((p) => ("y" in p && "h" in p ? p.y + p.h : p.pad ? p.pad.y + p.pad.h : 0)));
  return {
    board: "expansion",
    height: Math.ceil(bottom + 30),
    title: jumper === "5V" ? "이렇게 꽂아요 — JUMP 점퍼는 5V 쪽" : "이렇게 꽂아요 — JUMP 점퍼는 3.3V 쪽",
    boards: scene.boards,
    breadboards: scene.breadboards,
    parts: scene.parts,
    wires: scene.wires.map(({ pts: _pts, ...w }) => w),
    rows,
    index,
    jumper,
  };
}
