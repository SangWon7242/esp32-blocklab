/*
 * 배선도 부품: 모듈(핀이 달린 작은 판 — 보드에 듀폰선으로 바로), 브레드보드, 맨 부품(LED·저항·버튼 등 — 브레드보드에 꽂음).
 * 모든 함수는 { svg, pins } 를 돌려준다. pins 의 좌표에 선 끝을 붙인다.
 * 모듈 핀 간격은 20, 브레드보드 구멍 간격은 16.
 */
import { mark, pt, rec } from "./record.mjs";
import { name, note } from "./common.mjs";

const pinName = (x, yBottom, s) =>
  `<text x="${x}" y="${yBottom}" transform="rotate(-90 ${x} ${yBottom})" dominant-baseline="central" font-size="13" font-weight="700" fill="#ffffff" stroke="none">${s}</text>`;
const pinNameDown = (x, yTop, s) =>
  `<text x="${x}" y="${yTop}" transform="rotate(-90 ${x} ${yTop})" text-anchor="end" dominant-baseline="central" font-size="13" font-weight="700" fill="#ffffff" stroke="none">${s}</text>`;

/* ───────────── 모듈 ───────────── */

/**
 * 핀이 한쪽에 달린 모듈 틀. side: "bottom"(핀이 아래로) · "top"(위로).
 * pins: 이름 목록(왼→오). firstPin: 왼쪽 끝에서 첫 핀까지. title: 모듈 이름(판 밖), titleAt: { x, y, anchor }.
 * decor(x, y, w, h): 판 위 그림.
 */
export function module({ x, y, w, h, color, pins, side = "bottom", firstPin, pitch = 20, title, titleAt, decor, kind = "generic" }) {
  const fp = firstPin ?? (w - (pins.length - 1) * pitch) / 2;
  const out = [`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="7" fill="${color}" stroke="currentColor"/>`];
  if (decor) out.push(decor(x, y, w, h));
  const at = {};
  pins.forEach((n, i) => {
    const px = x + fp + i * pitch;
    if (side === "bottom") {
      at[n] = { x: px, y: y + h + 12 };
      out.push(`<path d="M${px} ${y + h} V${y + h + 12}" stroke="#adb5bd" stroke-width="3"/>${pinName(px, y + h - 6, n)}`);
    } else {
      at[n] = { x: px, y: y - 12 };
      out.push(`<path d="M${px} ${y} V${y - 12}" stroke="#adb5bd" stroke-width="3"/>${pinNameDown(px, y + 6, n)}`);
    }
  });
  if (title) {
    const t = titleAt ?? { x: x + w / 2, y: side === "bottom" ? y - 14 : y + h + 16, anchor: "middle" };
    out.push(name(t.x, t.y, title, t.anchor ?? "middle"));
  }
  rec("parts", { type: "module", kind, x, y, w, h, color, side, title: title ?? "", pins: pins.map((n) => ({ name: n, ...pt(at[n]) })) });
  return { svg: mark(out.join("\n  ")), pins: at };
}

/** HC-SR04 초음파 센서 (핀 VCC Trig Echo GND) */
export const ultrasonic = (x, y, opt = {}) =>
  module({
    kind: "ultrasonic",
    x, y, w: 152, h: 98, color: "#2b8a3e", pins: ["VCC", "Trig", "Echo", "GND"], side: opt.side ?? "bottom", firstPin: 46,
    title: opt.title ?? "초음파 센서", titleAt: opt.titleAt ?? { x: x - 12, y: y + 34, anchor: "end" },
    decor: (x, y) => [x + 36, x + 116].map((cx) => `<circle cx="${cx}" cy="${y + 34}" r="25" fill="#ced4da" stroke="#495057"/><circle cx="${cx}" cy="${y + 34}" r="11" fill="#495057" stroke="none"/>`).join(""),
  });

/** SSD1306 OLED (핀 GND VCC SCL SDA, 기본은 위쪽) */
export const oled = (x, y, opt = {}) => {
  const side = opt.side ?? "top";
  return module({
    kind: "oled",
    x, y, w: 108, h: 112, color: "#1c4fd6", pins: ["GND", "VCC", "SCL", "SDA"], side, firstPin: 24,
    title: opt.title ?? "OLED 화면", titleAt: opt.titleAt,
    decor: (x, y) => {
      const sy = side === "top" ? y + 48 : y + 10;
      return `<rect x="${x + 9}" y="${sy}" width="90" height="54" rx="3" fill="#0b1f4d" stroke="none"/><path d="M${x + 20} ${sy + 18} h44 M${x + 20} ${sy + 34} h64" stroke="#74c0fc" stroke-width="3"/>`;
    },
  });
};

/**
 * 자이로 센서 모듈 GY-521(MPU6050, I2C). 핀 여덟 개 중 VCC · GND · SCL · SDA 넷만 쓴다.
 * 실물 순서: 핀을 위로 두면 왼→오 INT AD0 XCL XDA SDA SCL GND VCC, X 화살표는 핀 반대쪽 · Y 화살표는 VCC 쪽을 가리킨다.
 */
export const gyro = (x, y, opt = {}) =>
  module({
    kind: "mpu6050",
    x, y, w: 168, h: 126, color: "#1d4f91", pins: ["INT", "AD0", "XCL", "XDA", "SDA", "SCL", "GND", "VCC"], side: "top", firstPin: 14,
    title: opt.title ?? "자이로 센서", titleAt: opt.titleAt,
    decor: (x, y) => `<rect x="${x + 66}" y="${y + 58}" width="34" height="34" rx="2" fill="#17181b" stroke="none"/><circle cx="${x + 70.5}" cy="${y + 62.5}" r="1.8" fill="#868e96" stroke="none"/>`
      + [x + 22, x + 146].map((cx) => `<circle cx="${cx}" cy="${y + 106}" r="11" fill="var(--card)" stroke="#dbe4ff" stroke-width="1.5"/>`).join("")
      + `<g fill="none" stroke="#ffffff" stroke-width="2"><path d="M${x + 24} ${y + 56} v28 m-4 -5 l4 5 l4 -5"/><path d="M${x + 116} ${y + 82} h28 m-5 -4 l5 4 l-5 4"/></g>`
      + `<text x="${x + 34}" y="${y + 82}" font-size="12" font-weight="700" fill="#ffffff" stroke="none">X</text><text x="${x + 126}" y="${y + 74}" font-size="12" font-weight="700" fill="#ffffff" stroke="none">Y</text>`,
  });

/** RFID RC522 (I2C, 핀 GND VCC SDA SCL) */
export const rfid = (x, y, opt = {}) =>
  module({
    kind: "rfid",
    x, y, w: 130, h: 110, color: "#1864ab", pins: ["GND", "VCC", "SDA", "SCL"], side: opt.side ?? "top", firstPin: 35,
    title: opt.title ?? "RFID 모듈", titleAt: opt.titleAt,
    decor: (x, y, w, h) => {
      const top = (opt.side ?? "top") === "top" ? y + 36 : y + 10;
      return `<rect x="${x + 14}" y="${top}" width="${w - 28}" height="${h - 48}" rx="6" fill="none" stroke="#a5d8ff" stroke-width="3"/><rect x="${x + 26}" y="${top + 12}" width="${w - 52}" height="${h - 72}" rx="4" fill="none" stroke="#a5d8ff" stroke-width="2"/>`;
    },
  });

/**
 * 3핀 센서 모듈 공통 (핀 G V S). kind: dht · pir · sound · flame · ir · lm35 · soil · water
 * soil(토양 수분 센서)·water(수위 센서)는 긴 판(76×110): 핀 반대쪽 끝에 흙에 꽂는 두 갈래 탐침 · 물에 잠그는 줄무늬
 */
export function sensor3(x, y, kind, opt = {}) {
  const side = opt.side ?? "bottom";
  /** 긴 판에서 핀 반대쪽 끝 구역의 위 · 아래 y (판 길이의 frac 만큼) */
  const farEnd = (y0, h, frac) => (side === "bottom" ? [y0 + 6, y0 + h * frac] : [y0 + h * (1 - frac), y0 + h - 6]);
  const look = {
    dht: { color: "#1971c2", title: "온습도 센서(DHT11)", decor: (x, y) => `<rect x="${x + 18}" y="${y + 8}" width="40" height="34" rx="4" fill="#e7f5ff" stroke="#74c0fc"/>${[0, 1, 2, 3].map((k) => `<path d="M${x + 24} ${y + 15 + k * 7} h28" stroke="#74c0fc" stroke-width="2"/>`).join("")}` },
    pir: { color: "#2f9e44", title: "PIR 센서", decor: (x, y) => `<circle cx="${x + 38}" cy="${y + 32}" r="24" fill="#f8f9fa" stroke="#ced4da"/><path d="M${x + 22} ${y + 32} q16 -16 32 0 M${x + 26} ${y + 40} q12 -10 24 0" stroke="#ced4da" stroke-width="2"/>` },
    sound: { color: "#e8590c", title: "소리 센서", decor: (x, y) => `<circle cx="${x + 38}" cy="${y + 30}" r="16" fill="#343a40" stroke="#adb5bd"/><circle cx="${x + 38}" cy="${y + 30}" r="8" fill="#868e96" stroke="none"/>` },
    flame: { color: "#c92a2a", title: "불꽃 센서", decor: (x, y) => `<ellipse cx="${x + 38}" cy="${y + 26}" rx="10" ry="14" fill="#212529" stroke="#868e96"/><path d="M${x + 38} ${y + 40} v14" stroke="#adb5bd" stroke-width="2"/>` },
    ir: { color: "#495057", title: "IR 수신 모듈", decor: (x, y) => `<rect x="${x + 26}" y="${y + 12}" width="24" height="30" rx="4" fill="#212529" stroke="#868e96"/><circle cx="${x + 38}" cy="${y + 24}" r="7" fill="#343a40" stroke="#adb5bd"/>` },
    lm35: { color: "#5f3dc4", title: "온도 센서(LM35)", decor: (x, y) => `<path d="M${x + 28} ${y + 44} v-26 a10 10 0 0 1 20 0 v26 z" fill="#212529" stroke="#868e96"/>` },
    soil: {
      color: "#c92a2a", title: "토양 수분 센서", h: 110,
      decor: (x, y, w, h) => {
        const [t, b] = farEnd(y, h, 0.6);
        const tip = side === "bottom" ? t : b, root = side === "bottom" ? b : t, dir = side === "bottom" ? -1 : 1;
        const prong = (cx) => `<path d="M${cx - 7} ${root} V${tip - dir * 10} L${cx} ${tip} L${cx + 7} ${tip - dir * 10} V${root} Z" fill="#e9b949" stroke="#a07d1c" stroke-width="1.5"/>`;
        const chipY = side === "bottom" ? y + h * 0.68 : y + h * 0.18;
        return `${prong(x + w * 0.3)}${prong(x + w * 0.7)}<rect x="${x + w / 2 - 9}" y="${chipY}" width="18" height="12" rx="2" fill="#212529" stroke="none"/>`;
      },
    },
    water: {
      color: "#c92a2a", title: "수위 센서", h: 110,
      decor: (x, y, w, h) => {
        const [t, b] = farEnd(y, h, 0.62);
        const lines = Array.from({ length: 9 }, (_, k) => `<path d="M${x + 14 + k * 6} ${t + 4} V${b - 4}" stroke="#dee2e6" stroke-width="2.2"/>`).join("");
        return `<rect x="${x + 9}" y="${t}" width="${w - 18}" height="${b - t}" rx="3" fill="#a61e1e" stroke="none"/>${lines}`;
      },
    },
  }[kind];
  if (!look) throw new Error(`모르는 센서 모듈: ${kind}`);
  return module({ kind, x, y, w: 76, h: look.h ?? 70, color: look.color, pins: opt.pins ?? ["G", "V", "S"], side, firstPin: 18, title: opt.title ?? look.title, titleAt: opt.titleAt, decor: look.decor });
}

/**
 * 조도 센서 모듈 (kind "ldr", LM393 비교기 · 4핀 VCC GND DO AO). 파란 판 한쪽 끝에 핀, 반대쪽 끝에 포토레지스터.
 * 기판 안에 "VCC — 10kΩ — AO — 포토레지스터 — GND" 가 들어 있어 **어두울수록 AO 값이 커진다**.
 * DO · 파란 가변저항은 기준 넘김(디지털)용이라 이 수업들에선 쓰지 않는다.
 * 실물 핀 순서는 고정이라, 부품 면을 위로 놓고 핀이 위를 보면 왼→오 VCC GND DO AO, 아래를 보면 AO DO GND VCC.
 */
export function ldrModule(x, y, opt = {}) {
  const side = opt.side ?? "bottom";
  const w = 84, h = 150;
  const pins = side === "top" ? ["VCC", "GND", "DO", "AO"] : ["AO", "DO", "GND", "VCC"];
  /** 핀 쪽에서 k(0~1) 만큼 들어간 y */
  const at = (k) => (side === "top" ? y + h * k : y + h * (1 - k));
  const decor = (x0) => {
    const cx = x0 + w / 2;
    const pot = `<rect x="${cx - 17}" y="${at(0.42) - 17}" width="34" height="34" rx="4" fill="#4dabf7" stroke="#1864ab"/><circle cx="${cx}" cy="${at(0.42)}" r="9" fill="#f8f9fa" stroke="#1864ab"/><path d="M${cx - 5} ${at(0.42)} h10 M${cx} ${at(0.42) - 5} v10" stroke="#1864ab" stroke-width="2.4"/>`;
    const chip = `<rect x="${cx + 18}" y="${at(0.62) - 9}" width="16" height="18" rx="2" fill="#212529" stroke="none"/>`;
    const leds = [0.27, 0.6].map((k) => `<rect x="${x0 + 9}" y="${at(k) - 4}" width="9" height="8" rx="2" fill="#e9ecef" stroke="#adb5bd"/>`).join("");
    const ldr = `<path d="M${cx - 5} ${at(0.8)} V${at(0.9)} M${cx + 5} ${at(0.8)} V${at(0.9)}" stroke="#adb5bd" stroke-width="2"/><circle cx="${cx}" cy="${at(0.9)}" r="11" fill="#ffe8cc" stroke="#e8590c"/><path d="M${cx - 7} ${at(0.9) - 4} h4 v8 h4 v-8 h4 v8" stroke="#c92a2a" stroke-width="1.6"/>`;
    return pot + chip + leds + ldr;
  };
  return module({ kind: "ldr", x, y, w, h, color: "#1864ab", pins, side, firstPin: 12, title: opt.title ?? "조도 센서 모듈", titleAt: opt.titleAt, decor });
}

/**
 * 적외선 장애물 감지 센서 모듈 (kind "irobstacle", LM393 비교기 · 3핀 VCC GND DO). 핀 반대쪽 끝에 적외선 LED 둘
 * (투명 = 빛을 쏘는 쪽, 검정 = 돌아온 빛을 받는 쪽), 가운데 파란 가변저항(알아채는 거리), 불 둘(전원 · 감지).
 * 앞에 물건이 있으면 DO 가 0 (LOW). 3.3V 에서도 움직인다. F-F 로 보드에 바로 꽂는다.
 * 실물 핀 순서는 고정이라 ldrModule 처럼: 핀이 위를 보면 왼→오 VCC GND DO, 아래를 보면 DO GND VCC.
 * 반환 { svg, pins: { VCC, GND, DO } }
 */
export const IROBS = { w: 64, h: 150 };
export function irObstacle(x, y, opt = {}) {
  const side = opt.side ?? "bottom";
  const { w, h } = IROBS;
  const pins = side === "top" ? ["VCC", "GND", "DO"] : ["DO", "GND", "VCC"];
  const at = (k) => (side === "top" ? y + h * k : y + h * (1 - k));
  const decor = (x0) => {
    const cx = x0 + w / 2;
    const eye = (ex, fill, stroke) => `<rect x="${ex - 6}" y="${Math.min(at(0.84), at(0.97))}" width="12" height="${Math.abs(at(0.97) - at(0.84))}" rx="2" fill="${fill}" stroke="${stroke}"/><circle cx="${ex}" cy="${at(0.97)}" r="6" fill="${fill}" stroke="${stroke}"/>`;
    const eyes = eye(cx - 14, "#e7f5ff", "#74c0fc") + eye(cx + 14, "#212529", "#868e96");
    const legs = `<path d="M${cx - 14} ${at(0.84)} V${at(0.8)} M${cx + 14} ${at(0.84)} V${at(0.8)}" stroke="#adb5bd" stroke-width="2"/>`;
    const pot = `<rect x="${cx - 11}" y="${at(0.55) - 11}" width="22" height="22" rx="3" fill="#4dabf7" stroke="#1864ab"/><circle cx="${cx}" cy="${at(0.55)}" r="6" fill="#f8f9fa" stroke="#1864ab"/><path d="M${cx - 3.5} ${at(0.55)} h7 M${cx} ${at(0.55) - 3.5} v7" stroke="#1864ab" stroke-width="2"/>`;
    const chip = `<rect x="${cx - 7}" y="${at(0.33) - 8}" width="14" height="16" rx="2" fill="#212529" stroke="none"/>`;
    const lamps = `<circle cx="${x0 + w * 0.2}" cy="${at(0.72)}" r="3.5" fill="#ff8787" stroke="none"/><circle cx="${x0 + w * 0.8}" cy="${at(0.72)}" r="3.5" fill="#8ce99a" stroke="none"/>`;
    return eyes + legs + pot + chip + lamps;
  };
  return module({ kind: "irobstacle", x, y, w, h, color: "#1864ab", pins, side, firstPin: 12, title: opt.title ?? "장애물 감지 센서", titleAt: opt.titleAt, decor });
}

/**
 * 숫자 화면 TM1637 (kind "tm1637", 4자리 7세그먼트 + 가운데 점). 실물 판 42 × 24mm 를 k 배(px/mm)로, 핀은 오른쪽으로 누운 ㄱ자 헤더.
 * 핀 자리는 SolidCraft 모델(tm1637_display_module.glb)과 같다: 위부터 CLK · DIO · VCC · GND, 간격 2.54mm, 끝은 판 가운데에서 +26.4mm.
 * 3D(parts.tsx Tm1637)는 판 가운데 · 배율(w / 42)을 이 그림에서 다시 구해 모델을 놓는다. 선은 ffSideWire 로 핀 끝에 옆에서 씌운다.
 */
export function tm1637(x, y, opt = {}) {
  const k = opt.k ?? 5.5;
  const w = 42 * k, h = 24 * k;
  const X = (mm) => x + (mm + 21) * k, Y = (mm) => y + (12 - mm) * k;
  const color = "#1c5fc9";
  const out = [`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${1.5 * k}" fill="${color}" stroke="currentColor"/>`];
  for (const [mx, my] of [[-18.5, 9.5], [-18.5, -9.5], [18.5, 9.5], [18.5, -9.5]]) out.push(`<circle cx="${X(mx)}" cy="${Y(my)}" r="${1.4 * k}" fill="#f8f9fa" stroke="#adb5bd"/>`);
  // 숫자 창: 그림에서는 핀 이름 자리를 비우려고 실물(−13.75 ~ 16.35mm)보다 오른쪽을 조금 줄인다
  out.push(`<rect x="${X(-14.5)}" y="${Y(7)}" width="${26.5 * k}" height="${14 * k}" rx="3" fill="#15181c" stroke="none"/>`);
  const seg = (cx, cy, dw, dh) => {
    const t = 0.7 * k, hw = dw / 2, hh = dh / 2;
    const bar = (x0, y0, x1, y1) => `<path d="M${x0} ${y0} L${x1} ${y1}" stroke="#495057" stroke-width="${t}"/>`;
    return [bar(cx - hw, cy - hh, cx + hw, cy - hh), bar(cx - hw, cy, cx + hw, cy), bar(cx - hw, cy + hh, cx + hw, cy + hh),
      bar(cx - hw, cy - hh, cx - hw, cy + hh), bar(cx + hw, cy - hh, cx + hw, cy + hh)].join("");
  };
  [-11.2, -5.3, 1.9, 7.8].forEach((mx) => out.push(seg(X(mx), Y(0), 3.2 * k, 7.6 * k)));
  out.push(`<circle cx="${X(-1.7)}" cy="${Y(1.9)}" r="${0.5 * k}" fill="#495057" stroke="none"/><circle cx="${X(-1.7)}" cy="${Y(-1.9)}" r="${0.5 * k}" fill="#495057" stroke="none"/>`);
  // 핀 받침(검정) · ㄱ자 핀 · 핀 이름(판 위 흰 글자)
  out.push(`<rect x="${X(17.13)}" y="${Y(5.08)}" width="${2.54 * k}" height="${10.16 * k}" fill="#212529" stroke="none"/>`);
  const names = [["CLK", 3.81], ["DIO", 1.27], ["VCC", -1.27], ["GND", -3.81]];
  const at = {};
  for (const [n, my] of names) {
    at[n] = { x: X(26.4), y: Y(my) };
    out.push(`<path d="M${X(19.67)} ${Y(my)} H${X(26.4)}" stroke="#d4a72c" stroke-width="3"/>`);
    out.push(`<text x="${X(16.6)}" y="${Y(my)}" text-anchor="end" dominant-baseline="central" font-size="11" font-weight="700" fill="#ffffff" stroke="none">${n}</text>`);
  }
  const title = opt.title ?? "숫자 화면 (TM1637)";
  const t = opt.titleAt ?? { x: x + w / 2, y: y - 14, anchor: "middle" };
  out.push(name(t.x, t.y, title, t.anchor ?? "middle"));
  rec("parts", { type: "module", kind: "tm1637", x, y, w, h, color, side: "right", title, pins: names.map(([n]) => ({ name: n, ...pt(at[n]) })) });
  return { svg: mark(out.join("\n  ")), pins: at, w, h };
}

/**
 * RGB LED 모듈 (kind "rgbmod", 공통 음극 · 4핀 R G B −). 검은 기판 가운데 5mm RGB LED, 색마다 저항이 기판에 들어 있어
 * 브레드보드 · 220Ω 없이 보드 핀에 F-F 선으로 바로 꽂는다. − 핀은 세 LED 가 함께 쓰는 GND.
 * 실물(선생님이 SolidCraft 로 모델링한 rgb_led_module.sc, 기판 18.5 × 20mm)과 같은 크기 비율: 핀 간격 2.54mm 를 그림 20 으로.
 * 핀 순서는 고정이라, 부품 면을 위로 놓고 핀이 아래를 보면 왼→오 − B G R (실크 글자 "RGB" 가 바로 읽힘), 위를 보면 R G B −.
 */
export const RGBMOD = { w: 146, h: 158, firstPin: 43 };
export function rgbModule(x, y, opt = {}) {
  const side = opt.side ?? "bottom";
  const { w, h, firstPin } = RGBMOD;
  const pins = side === "top" ? ["R", "G", "B", "-"] : ["-", "B", "G", "R"];
  const s = w / 18.5;
  /** 모델 좌표(mm, 기판 가운데 원점, +y 가 핀 쪽) → 그림 */
  const at = (mx, my) => (side === "top" ? { x: x + w / 2 + mx * s, y: y + h / 2 - my * s } : { x: x + w / 2 - mx * s, y: y + h / 2 + my * s });
  const decor = () => {
    const led = at(0, 0.5), out = [];
    // 칩 저항 셋 (R1: −x 쪽, R2 · R3: +x 쪽) — 색마다 하나씩 기판에 들어 있는 저항
    for (const [mx, my] of [[-6.3, 2], [6.3, 2], [6.3, -1.6]]) {
      const c = at(mx, my);
      out.push(`<rect x="${c.x - 5}" y="${c.y - 8}" width="10" height="16" rx="1.5" fill="#343a40" stroke="#adb5bd" stroke-width="1.5"/>`);
    }
    out.push(`<circle cx="${led.x}" cy="${led.y}" r="${2.9 * s}" fill="#e9ecef" stroke="#adb5bd" stroke-width="2"/>`);
    out.push(`<circle cx="${led.x}" cy="${led.y}" r="${2.5 * s}" fill="#f8f9fa" stroke="#ced4da"/>`);
    out.push(`<circle cx="${led.x - 6}" cy="${led.y - 4}" r="4.5" fill="#e03131" stroke="none"/><circle cx="${led.x + 6}" cy="${led.y - 4}" r="4.5" fill="#2f9e44" stroke="none"/><circle cx="${led.x}" cy="${led.y + 6}" r="4.5" fill="#1971c2" stroke="none"/>`);
    const t = at(0, -6.5);
    out.push(`<text x="${t.x}" y="${t.y}" text-anchor="middle" dominant-baseline="central" font-size="15" font-weight="700" fill="#f8f9fa" stroke="none">RGB</text>`);
    return out.join("");
  };
  return module({ kind: "rgbmod", x, y, w, h, color: "#212529", pins, side, firstPin, title: opt.title ?? "RGB LED 모듈", titleAt: opt.titleAt, decor });
}

/**
 * 릴레이 모듈 (kind "relay"). 한쪽 끝(side, 기본 아래)에 입력 핀 G · V · S, 반대쪽 끝에 나사 단자 COM · NO.
 * 입력 S 가 1 이면 안의 스위치가 붙어 COM 과 NO 가 이어진다. 두 쪽 핀을 모두 pins 로 기록한다(선이 꽂힐 수 있게).
 * opt.pins: 입력 핀 순서(왼→오), opt.terminals: 단자 순서(왼→오, 기본 COM · NO)
 */
export function relay(x, y, opt = {}) {
  const side = opt.side ?? "bottom";
  const w = 110, h = 80, color = "#1864ab";
  const pins = opt.pins ?? ["G", "V", "S"], terms = opt.terminals ?? ["COM", "NO"];
  const inY = side === "bottom" ? y + h : y, outY = side === "bottom" ? y : y + h, dir = side === "bottom" ? 1 : -1;
  const at = {};
  const out = [`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="7" fill="${color}" stroke="currentColor"/>`];
  // 파란 릴레이 통 · 빨간 불
  const boxY = side === "bottom" ? y + 26 : y + 14;
  out.push(`<rect x="${x + 10}" y="${boxY}" width="52" height="40" rx="3" fill="#4dabf7" stroke="#1c7ed6"/><text x="${x + 36}" y="${boxY + 20}" text-anchor="middle" dominant-baseline="central" font-size="12" font-weight="700" fill="#0b3d75" stroke="none">5V</text>`);
  out.push(`<circle cx="${x + 80}" cy="${side === "bottom" ? y + h - 22 : y + 22}" r="5" fill="#ff8787" stroke="#c92a2a"/>`);
  pins.forEach((n, i) => {
    const px = x + 25 + i * 20;
    at[n] = { x: px, y: inY + dir * 12 };
    out.push(`<path d="M${px} ${inY} V${inY + dir * 12}" stroke="#adb5bd" stroke-width="3"/>`);
    out.push(side === "bottom" ? pinName(px, inY - 6, n) : pinNameDown(px, inY + 6, n));
  });
  // 나사 단자 (초록 블록 + 나사 구멍), 선이 꽂히는 끝은 단자 바깥
  const tY = side === "bottom" ? y + 4 : y + h - 22;
  out.push(`<rect x="${x + w - 64}" y="${tY}" width="58" height="18" rx="2" fill="#2b8a3e" stroke="#1b5e20"/>`);
  terms.forEach((n, i) => {
    const px = x + w - 50 + i * 30;
    at[n] = { x: px, y: outY - dir * 12 };
    out.push(`<circle cx="${px}" cy="${tY + 9}" r="5" fill="#ced4da" stroke="#495057"/><path d="M${px - 3} ${tY + 9} h6" stroke="#495057" stroke-width="1.5"/>`);
    out.push(`<path d="M${px} ${outY} V${outY - dir * 12}" stroke="#adb5bd" stroke-width="3"/>`);
    const ly = side === "bottom" ? tY + 30 : tY - 12;
    out.push(`<text x="${px}" y="${ly}" text-anchor="middle" dominant-baseline="central" font-size="12" font-weight="700" fill="#ffffff" stroke="none">${n}</text>`);
  });
  const title = opt.title ?? "릴레이 모듈";
  if (title) {
    const t = opt.titleAt ?? { x: x + w / 2, y: side === "bottom" ? y - 26 : y + h + 26, anchor: "middle" };
    out.push(name(t.x, t.y, title, t.anchor ?? "middle"));
  }
  rec("parts", { type: "module", kind: "relay", x, y, w, h, color, side, title: title || "", pins: [...pins, ...terms].map((n) => ({ name: n, ...pt(at[n]) })) });
  return { svg: mark(out.join("\n  ")), pins: at };
}

/** 조이스틱 모듈 (핀 X Y B V G) */
export const joystick = (x, y, opt = {}) =>
  module({
    kind: "joystick",
    x, y, w: 120, h: 100, color: "#212529", pins: opt.pins ?? ["X", "Y", "B", "V", "G"], side: opt.side ?? "bottom", firstPin: 20,
    title: opt.title ?? "조이스틱", titleAt: opt.titleAt,
    decor: (x, y) => `<circle cx="${x + 60}" cy="${y + 40}" r="30" fill="#495057" stroke="#adb5bd"/><circle cx="${x + 60}" cy="${y + 40}" r="16" fill="#343a40" stroke="#ced4da" stroke-width="2"/>`,
  });

/** 4×4 박막 키패드 (8핀 R1~R4 C1~C4, 아래쪽) */
export function keypad(x, y, opt = {}) {
  const w = 160, h = 150;
  const keys = ["1", "2", "3", "A", "4", "5", "6", "B", "7", "8", "9", "C", "*", "0", "#", "D"];
  return module({
    kind: "keypad",
    x, y, w, h, color: "#343a40", pins: opt.pins ?? ["R1", "R2", "R3", "R4", "C1", "C2", "C3", "C4"], side: "bottom", firstPin: 10, pitch: 20,
    title: opt.title ?? "4×4 키패드", titleAt: opt.titleAt,
    decor: (x, y) => keys.map((k, i) => {
      const kx = x + 12 + (i % 4) * 36, ky = y + 8 + Math.floor(i / 4) * 26;
      return `<rect x="${kx}" y="${ky}" width="30" height="21" rx="4" fill="#f1f3f5" stroke="none"/><text x="${kx + 15}" y="${ky + 11}" text-anchor="middle" dominant-baseline="central" font-size="13" font-weight="700" fill="#343a40" stroke="none">${k}</text>`;
    }).join(""),
  });
}

/** 팬(130 모터) 모듈 (핀 G V IN+ IN−) */
export const fan = (x, y, opt = {}) =>
  module({
    kind: "fan",
    x, y, w: 110, h: 92, color: "#1c7ed6", pins: ["G", "V", "IN+", "IN−"], side: opt.side ?? "bottom", firstPin: 25,
    title: opt.title ?? "팬 모듈", titleAt: opt.titleAt,
    decor: (x, y) => `<circle cx="${x + 55}" cy="${y + 34}" r="24" fill="#e9ecef" stroke="#495057"/>${[0, 120, 240].map((a) => `<ellipse cx="${x + 55}" cy="${y + 20}" rx="7" ry="14" fill="#74c0fc" stroke="none" transform="rotate(${a} ${x + 55} ${y + 34})"/>`).join("")}<circle cx="${x + 55}" cy="${y + 34}" r="5" fill="#495057" stroke="none"/>`,
  });

/**
 * 서보 모터 (SG90). 플러그를 보드의 G·V·S 세 핀에 그대로 꽂는다 (ESP32 Plus).
 * plugAt: [G, V, S] 좌표 — 가로 한 줄(ANALOG 묶음 행)이든 세로 한 기둥(위 디지털 S·V·G)이든 된다.
 */
export function servo(x, y, plugAt, opt = {}) {
  const [g, v, s] = plugAt;
  const cols = ["#8b5a2b", "#e03131", "#f76707"];
  const out = servoBody(x, y);
  const vertical = Math.abs(g.x - s.x) < 1;
  const start = { x: x + 66, y: y + 13 };
  if (!vertical) {
    const ex = g.x - 11;
    cols.forEach((c, i) => {
      const sx = start.x, sy = start.y + i * 9, ty = g.y - 6 + i * 6;
      out.push(`<path d="M${sx} ${sy} C${sx + 18} ${sy} ${ex - 18} ${ty} ${ex} ${ty}" stroke="${c}" stroke-width="4"/>`);
    });
    out.push(`<rect x="${g.x - 12}" y="${g.y - 11}" width="${s.x - g.x + 24}" height="22" rx="3" fill="#212529" stroke="#ffd43b" stroke-width="3"/>`);
  } else {
    const top = Math.min(g.y, s.y), bot = Math.max(g.y, s.y);
    const ex = g.x - 11;
    [g, v, s].forEach((p, i) => out.push(`<path d="M${start.x} ${start.y + i * 9} C${start.x + 18} ${start.y + i * 9} ${ex - 18} ${p.y} ${ex} ${p.y}" stroke="${cols[i]}" stroke-width="4"/>`));
    out.push(`<rect x="${g.x - 11}" y="${top - 12}" width="22" height="${bot - top + 24}" rx="3" fill="#212529" stroke="#ffd43b" stroke-width="3"/>`);
  }
  [g, v, s].forEach((p, i) => out.push(`<rect x="${p.x - 4}" y="${p.y - 4}" width="8" height="8" rx="1" fill="${cols[i]}" stroke="none"/>`));
  if (opt.title !== false) out.push(name(opt.titleAt?.x ?? x + 34, opt.titleAt?.y ?? y + 62, opt.title ?? "서보 모터", opt.titleAt?.anchor ?? "middle"));
  rec("parts", { type: "servo", x, y, plug: [pt(g), pt(v), pt(s)], onBoard: true });
  return { svg: mark(out.join("\n  ")) };
}

function servoBody(x, y) {
  return [
    `<rect x="${x - 6}" y="${y + 16}" width="78" height="12" rx="4" fill="#1971c2" stroke="currentColor"/>`,
    `<rect x="${x}" y="${y}" width="66" height="44" rx="7" fill="#1971c2" stroke="currentColor"/>`,
    `<circle cx="${x + 44}" cy="${y + 22}" r="12" fill="#f8f9fa" stroke="#495057"/><path d="M${x + 44} ${y + 5} V${y + 39}" stroke="#f8f9fa" stroke-width="7"/><circle cx="${x + 44}" cy="${y + 22}" r="3" fill="#495057" stroke="none"/>`,
  ];
}

/**
 * 서보 모터 + 3핀 플러그만 (기본 보드용). 플러그 구멍(G·V·S)에 M-F 선의 핀 끝(m)을 꽂고, 다른 끝(f)을 보드 핀에 씌운다.
 * 플러그는 서보 오른쪽(plugSide "right", 기본) 또는 왼쪽("left")에 세로로 놓인다. order: 플러그 위→아래 순서(기본 G V S).
 * 반환 pins: { G, V, S } (플러그 구멍 좌표).
 */
export function servoWithPlug(x, y, opt = {}) {
  const cols = ["#8b5a2b", "#e03131", "#f76707"];
  const out = servoBody(x, y);
  const left = opt.plugSide === "left";
  const px = left ? x - 40 : x + 110, py0 = y + 2;
  const order = opt.order ?? ["G", "V", "S"];
  const pins = {};
  order.forEach((k, i) => (pins[k] = { x: px, y: py0 + 10 + i * 16 }));
  const colOf = { G: cols[0], V: cols[1], S: cols[2] };
  order.forEach((k, i) => {
    const sy = y + 13 + ["G", "V", "S"].indexOf(k) * 9;
    out.push(left
      ? `<path d="M${x} ${sy} C${x - 14} ${sy} ${px + 22} ${pins[k].y} ${px + 10} ${pins[k].y}" stroke="${colOf[k]}" stroke-width="4"/>`
      : `<path d="M${x + 66} ${sy} C${x + 84} ${sy} ${px - 26} ${pins[k].y} ${px - 10} ${pins[k].y}" stroke="${colOf[k]}" stroke-width="4"/>`);
  });
  out.push(`<rect x="${px - 10}" y="${py0}" width="20" height="52" rx="3" fill="#212529" stroke="#495057" stroke-width="2"/>`);
  order.forEach((k) => out.push(`<rect x="${pins[k].x - 3}" y="${pins[k].y - 3}" width="6" height="6" fill="#868e96" stroke="none"/>`));
  if (opt.title !== false) out.push(name(opt.titleAt?.x ?? x + 34, opt.titleAt?.y ?? y + 62, opt.title ?? "서보 모터", opt.titleAt?.anchor ?? "middle"));
  rec("parts", { type: "servo", x, y, plug: [pt(pins.G), pt(pins.V), pt(pins.S)], onBoard: false, plugBox: { x: px - 10, y: py0, w: 20, h: 52 }, plugSide: left ? "left" : "right" });
  return { svg: mark(out.join("\n  ")), pins };
}

/* ───────────── 브레드보드 ───────────── */

const HOLE = 16;
const ROW_LETTERS = ["a", "b", "c", "d", "e", "f", "g", "h", "i", "j"];

/**
 * 브레드보드. cols 칸(1부터), rails: { top, bottom } (+ − 줄 쌍).
 * 세로 다섯 칸(a~e, f~j)은 서로 이어지고 가운데 홈 건너편은 안 이어진다. + − 줄은 가로로 끝까지 이어진다.
 * 반환 { svg, hole(col, row), rail(side, sign, col), tint(col, half), x, y, w, h }.
 *   hole(5, "a") · rail("top", "+", 3) · tint(5, "top"|"bottom") (이어진 다섯 칸을 옅게 칠한다 — svg 보다 먼저 그려야 하므로 tints 로 모아 쓴다)
 */
/*
 * 브레드보드 = 선생님이 모델링한 400칸 브레드보드(3D: public/blocklab/models/breadboard_400.glb) 그대로:
 * 30열 · a~j · 위아래 + − 줄 둘씩(25구멍, 다섯 개마다 한 칸 빔, 열과 반 칸 어긋남) · 가운데 홈 7.62mm.
 * 열 번호는 왼쪽 1 → 오른쪽 30 (연결 표 · 캡션의 "N번 줄" 과 같게. 모델은 반대로 새겨져 있어 3D 가 번호 글자를 옮겨 놓는다).
 * 판이 그림 폭(GRID_W)을 넘으면 열 번호를 밀어(shift) 판을 왼쪽으로 옮긴다: hole(c) 자리는 그대로, 새긴 번호는 c + shift.
 * 2.54mm = 16px(K). 위 + − 줄은 바깥이 +, 아래 + − 줄은 안쪽이 +(모델과 같게).
 *
 * 챕터는 예전처럼 { x, y, cols, rails, half } 로 부른다. 판 왼쪽 끝 = x, 위 끝 = y, 1열은 x + 27.8.
 * cols · rails · half 는 무시 — 판은 늘 30열 · a~j · + − 줄 넷(실물 그대로). half 회로도 f~j 를 그대로 쓴다.
 */
const K = HOLE / 2.54;
const BB_MM = { left: -41.25, right: 42.35, top: 27.25, bot: -28.35, col1: -36.83, rowA: 13.97, rowF: -3.81, railTOut: 23.85, railTIn: 21.31, railBIn: -21.31, railBOut: -23.85, numT: 15.9, numB: -16.8, lineT: [25.6, 19.5], lineB: [-19.5, -25.6] };
const BB_W = Math.round((BB_MM.right - BB_MM.left) * K * 10) / 10; // 526.6
const BB_H = Math.round((BB_MM.top - BB_MM.bot) * K * 10) / 10; // 350.2
const BB_LEFT = Math.round((BB_MM.col1 - BB_MM.left) * K * 10) / 10; // 27.8 (판 왼쪽 → 1열)
const dy = (mm) => (BB_MM.top - mm) * K; // 판 위 → 그 높이(mm)
/** 그림 폭: 판 전체가 이 안에 들어오게 민다 */
const GRID_W = 640;
const r2 = (n) => Math.round(n * 100) / 100;

// eslint-disable-next-line no-unused-vars
export function breadboard({ x, y, cols, rails, railsOnly = false, half }) {
  const anchor = { colX1: x + 28 };
  // 판(30열)이 그림 폭 안에 오게: 오른쪽으로 넘치면 판을 왼쪽으로 옮기고 열 번호를 그만큼 민다(shift).
  // 구멍 자리는 그대로, 판에 새긴 번호만 달라진다 — build.mjs 가 그림 글의 "N번 줄" 도 같이 민다
  const shift = Math.max(0, Math.ceil((anchor.colX1 - BB_LEFT + BB_W - (GRID_W - 4)) / HOLE));
  const bx = r2(anchor.colX1 - shift * HOLE - BB_LEFT);
  /** 실물 열(1~30) x */
  const physX = (p) => bx + BB_LEFT + (p - 1) * HOLE;
  const colX = (c) => physX(c + shift);
  if (railsOnly) return railStrip({ bx, y, shift, physX });
  // 세로: 판 위 끝을 챕터가 준 y 에 (판 아래로 이어 그린 보드 · 표는 bb.y + bb.h 를 따라 내려간다)
  const by = y;
  const rowY = {};
  ROW_LETTERS.forEach((r, i) => (rowY[r] = r2(by + dy(i < 5 ? BB_MM.rowA - i * 2.54 : BB_MM.rowF - (i - 5) * 2.54))));
  const railY = {
    "top+": r2(by + dy(BB_MM.railTOut)), "top-": r2(by + dy(BB_MM.railTIn)),
    "bottom+": r2(by + dy(BB_MM.railBIn)), "bottom-": r2(by + dy(BB_MM.railBOut)),
  };
  const w = BB_W, h = BB_H;
  const tints = [];
  const out = [];
  out.push(`<rect x="${bx}" y="${by}" width="${w}" height="${h}" rx="6" fill="#f1f3f5" stroke="#adb5bd"/>`);
  out.push(`<rect x="${bx + 4}" y="${r2(rowY.e + 8)}" width="${r2(w - 8)}" height="${r2(rowY.f - rowY.e - 16)}" rx="2" fill="#dee2e6" stroke="none"/>`);
  const holeSq = (hx, hy) => `<rect x="${r2(hx - 3)}" y="${r2(hy - 3)}" width="6" height="6" rx="1" fill="#868e96" stroke="none"/>`;
  const holes = [];
  for (let p = 1; p <= 30; p++) for (const r of ROW_LETTERS) holes.push(holeSq(physX(p), rowY[r]));
  out.push(`<g>${holes.join("")}</g>`);
  const railHoleX = railHoles(physX);
  const lines = { "top+": BB_MM.lineT[0], "top-": BB_MM.lineT[1], "bottom+": BB_MM.lineB[0], "bottom-": BB_MM.lineB[1] };
  for (const [key, ry] of Object.entries(railY)) {
    const plus = key.endsWith("+");
    const color = plus ? "#e03131" : "#1971c2";
    out.push(`<path d="M${r2(bx + w / 2 - 35 * K)} ${r2(by + dy(lines[key]))} H${r2(bx + w / 2 + 35 * K)}" stroke="${color}" stroke-width="2"/>`);
    out.push(`<g>${railHoleX.map((hx) => holeSq(hx, ry)).join("")}</g>`);
    for (const tx of [bx + 11, bx + w - 11]) out.push(`<text x="${r2(tx)}" y="${ry}" text-anchor="middle" dominant-baseline="central" font-size="14" font-weight="700" fill="${color}" stroke="none">${plus ? "+" : "−"}</text>`);
  }
  for (const r of ROW_LETTERS) {
    for (const tx of [bx + 12, bx + w - 12]) out.push(`<text x="${r2(tx)}" y="${rowY[r]}" text-anchor="middle" dominant-baseline="central" font-size="11" fill="#495057" stroke="none">${r}</text>`);
  }
  for (let p = 1; p <= 30; p++) {
    for (const ny of [by + dy(BB_MM.numT), by + dy(BB_MM.numB)]) out.push(`<text x="${r2(physX(p))}" y="${r2(ny)}" text-anchor="middle" dominant-baseline="central" font-size="9" fill="#495057" stroke="none">${p}</text>`);
  }
  /** 이어진 다섯 칸 옅게 (부품이 꽂힌 줄) */
  function tint(col, half) {
    const [r0, r1] = half === "bottom" ? ["f", "j"] : ["a", "e"];
    tints.push(`<rect x="${r2(colX(col) - 7)}" y="${r2(rowY[r0] - 7)}" width="14" height="${r2(rowY[r1] - rowY[r0] + 14)}" rx="4" fill="#ffd43b" fill-opacity="0.35" stroke="none"/>`);
  }
  /** x 에 가장 가까운 열 (railHole 이면 그 x 에 가장 가까운 + − 줄 구멍이 있는 열 — rail(side, sign, 그 열) 이 그 구멍) */
  function nearestCol(px, railHole = false) {
    let best = 1 - shift, bd = Infinity;
    for (let p = 1; p <= 30; p++) {
      const hx = railHole ? railHoleFor(p) : physX(p);
      const d = Math.abs(hx - px);
      if (d < bd) { bd = d; best = p - shift; }
    }
    return best;
  }
  /** 실물 열 p 의 + − 줄 구멍 x: 그 열 바로 오른쪽 반 칸(빈 자리면 왼쪽 반 칸) */
  function railHoleFor(p) {
    const right = physX(p) + HOLE / 2, left = physX(p) - HOLE / 2;
    const has = (hx) => railHoleX.some((v) => Math.abs(v - hx) < 0.01);
    return has(right) ? right : has(left) ? left : railHoleX.reduce((a, v) => (Math.abs(v - physX(p)) < Math.abs(a - physX(p)) ? v : a));
  }
  {
    const all = [];
    for (let p = 1; p <= 30; p++) for (const r of ROW_LETTERS) all.push([r2(physX(p)), rowY[r]]);
    const railRows = Object.entries(railY).map(([key, ry]) => ({ y: ry, plus: key.endsWith("+"), xs: railHoleX.map(r2) }));
    rec("breadboards", { x: bx, y: by, w, h, gap: [r2(rowY.e + 8), r2(rowY.f - 8)], holes: all, rails: railRows, ...(shift ? { shift } : {}) });
  }
  return {
    get svg() { return mark([out[0], out[1], ...tints, ...out.slice(2)].join("\n  ")); },
    hole: (c, r) => {
      const p = c + shift;
      if (p < 1 || p > 30) console.warn(`BBWARN 브레드보드 ${c}열(실물 ${p}열)은 판 밖이에요`);
      return { x: r2(colX(c)), y: rowY[r] };
    },
    rail: (side, sign, c) => ({ x: r2(railHoleFor(c + shift)), y: railY[`${side}${sign === "+" ? "+" : "-"}`] }),
    nearestCol, tint, x: bx, y: by, w, h,
  };
}

/** + − 줄 구멍 x (실물: 1.5열부터 2.54mm, 다섯 개마다 한 칸 빔 → 25구멍) */
function railHoles(physX) {
  const xs = [];
  for (let g = 0; g < 5; g++) for (let i = 0; i < 5; i++) xs.push(physX(1 + g * 6 + i) + HOLE / 2);
  return xs;
}

/** + − 줄 두 줄만 있는 띠 (400칸 브레드보드 위쪽에서 떼어 낸 전원 줄 — 실물 그대로 30열 길이) */
function railStrip({ bx, y, shift, physX }) {
  const w = BB_W;
  const top = y, h = r2(dy(BB_MM.railTIn - 3.2));
  const railY = { "+": r2(top + dy(BB_MM.railTOut)), "-": r2(top + dy(BB_MM.railTIn)) };
  const xs = railHoles(physX);
  const out = [`<rect x="${bx}" y="${top}" width="${w}" height="${h}" rx="6" fill="#f1f3f5" stroke="#adb5bd"/>`];
  for (const [sign, ry] of Object.entries(railY)) {
    const plus = sign === "+";
    const color = plus ? "#e03131" : "#1971c2";
    out.push(`<path d="M${r2(bx + w / 2 - 35 * K)} ${r2(top + dy(plus ? BB_MM.lineT[0] : BB_MM.lineT[1]))} H${r2(bx + w / 2 + 35 * K)}" stroke="${color}" stroke-width="2"/>`);
    out.push(`<g>${xs.map((hx) => `<rect x="${r2(hx - 3)}" y="${r2(ry - 3)}" width="6" height="6" rx="1" fill="#868e96" stroke="none"/>`).join("")}</g>`);
    for (const tx of [bx + 11, bx + w - 11]) out.push(`<text x="${r2(tx)}" y="${ry}" text-anchor="middle" dominant-baseline="central" font-size="14" font-weight="700" fill="${color}" stroke="none">${plus ? "+" : "−"}</text>`);
  }
  rec("breadboards", { x: bx, y: top, w, h, gap: [top, top], holes: [], rails: Object.entries(railY).map(([sign, ry]) => ({ y: ry, plus: sign === "+", xs: xs.map(r2) })) });
  const holeFor = (c) => {
    const p = c + shift, right = physX(p) + HOLE / 2, left = physX(p) - HOLE / 2;
    return xs.find((v) => Math.abs(v - right) < 0.01) ?? xs.find((v) => Math.abs(v - left) < 0.01) ?? xs[0];
  };
  return {
    svg: mark(out.join("\n  ")),
    hole: () => { throw new Error("+ − 띠에는 a~j 구멍이 없어요"); },
    rail: (_side, sign, c) => ({ x: r2(holeFor(c)), y: railY[sign === "+" ? "+" : "-"] }),
    nearestCol: (px) => {
      let best = 1, bd = Infinity;
      for (let p = 1; p <= 30; p++) { const d = Math.abs(holeFor(p - shift) - px); if (d < bd) { bd = d; best = p - shift; } }
      return best;
    },
    tint: () => {}, x: bx, y: top, w, h,
  };
}

/* ───────────── 맨 부품 (브레드보드에 꽂음) ───────────── */

const legs = (pts, from) => pts.map((p) => `<path d="M${from(p).x} ${from(p).y} L${p.x} ${p.y}" stroke="#868e96" stroke-width="2.5"/>`).join("");

/**
 * LED. anode(긴 다리 +), cathode(짧은 다리 −) 구멍 좌표. 몸통은 두 구멍 위쪽(up=true) 또는 아래쪽.
 * label: true 면 "+ 긴 다리" 글자.
 */
export function led(anode, cathode, color = "#e03131", { up = true, label = true, lift = 30 } = {}) {
  rec("parts", { type: "led", a: pt(anode), c: pt(cathode), color });
  const cx = (anode.x + cathode.x) / 2, cy = (up ? Math.min(anode.y, cathode.y) - lift : Math.max(anode.y, cathode.y) + lift);
  const out = [];
  out.push(legs([anode, cathode], (p) => ({ x: p.x, y: cy + (up ? 6 : -6) })));
  out.push(`<path d="M${anode.x} ${cy + (up ? 6 : -6)} H${cathode.x}" stroke="#868e96" stroke-width="2.5"/>`);
  out.push(`<circle cx="${cx}" cy="${cy}" r="14" fill="${color}" stroke="#343a40" stroke-width="2"/><circle cx="${cx - 5}" cy="${cy - 5}" r="4" fill="#ffffff" fill-opacity="0.7" stroke="none"/>`);
  if (label) out.push(`<text x="${anode.x + 9}" y="${up ? anode.y - 10 : anode.y + 10}" text-anchor="middle" dominant-baseline="central" font-size="13" font-weight="700" fill="#c92a2a" stroke="#f1f3f5" stroke-width="3" paint-order="stroke">+</text>`);
  return { svg: mark(out.join("")) };
}

/** 저항 (두 구멍 사이, 가로 또는 세로). bands: 색 띠 (220Ω: 빨 빨 갈) */
/** drawLabel: false 면 글자는 그림에 쓰지 않고 3D 기록(조립 단계 이름)에만 남긴다 */
export function resistor(a, b, { bands = ["#e03131", "#e03131", "#8b5a2b"], label, drawLabel = true } = {}) {
  rec("parts", { type: "resistor", a: pt(a), b: pt(b), bands, label });
  const horiz = Math.abs(a.y - b.y) < 1;
  const cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2;
  const out = [`<path d="M${a.x} ${a.y} L${b.x} ${b.y}" stroke="#868e96" stroke-width="2.5"/>`];
  const len = 30, th = 12;
  out.push(horiz
    ? `<rect x="${cx - len / 2}" y="${cy - th / 2}" width="${len}" height="${th}" rx="5" fill="#e9c891" stroke="#a07d4a"/>`
    : `<rect x="${cx - th / 2}" y="${cy - len / 2}" width="${th}" height="${len}" rx="5" fill="#e9c891" stroke="#a07d4a"/>`);
  bands.forEach((c, i) => {
    const o = -9 + i * 6;
    out.push(horiz ? `<rect x="${cx + o}" y="${cy - th / 2}" width="3" height="${th}" fill="${c}" stroke="none"/>` : `<rect x="${cx - th / 2}" y="${cy + o}" width="${th}" height="3" fill="${c}" stroke="none"/>`);
  });
  if (label && drawLabel) out.push(`<text x="${horiz ? cx : cx + 12}" y="${horiz ? cy - 15 : cy}" text-anchor="${horiz ? "middle" : "start"}" dominant-baseline="central" font-size="12" font-weight="700" fill="#343a40" stroke="#f1f3f5" stroke-width="3" paint-order="stroke">${label}</text>`);
  return { svg: mark(out.join("")) };
}

/** 푸시 버튼 (다리 4개, 홈을 건너 꽂음): bb 와 왼쪽 열 col. 다리 (col,e) (col+2,e) (col,f) (col+2,f) */
export function button(bb, col, { color = "#ced4da", label } = {}) {
  const p = [bb.hole(col, "e"), bb.hole(col + 2, "e"), bb.hole(col, "f"), bb.hole(col + 2, "f")];
  const cx = (p[0].x + p[1].x) / 2, cy = (p[0].y + p[2].y) / 2;
  const out = [p.map((q) => `<rect x="${q.x - 3}" y="${q.y - 3}" width="6" height="6" fill="#868e96" stroke="none"/>`).join("")];
  out.push(`<rect x="${cx - 21}" y="${cy - 21}" width="42" height="42" rx="4" fill="#343a40" stroke="#343a40" stroke-width="2"/><circle cx="${cx}" cy="${cy}" r="13" fill="${color}" stroke="#495057"/>`);
  if (label) out.push(`<text x="${cx}" y="${cy + 32}" text-anchor="middle" dominant-baseline="central" font-size="12" font-weight="700" fill="#343a40" stroke="#f1f3f5" stroke-width="3" paint-order="stroke">${label}</text>`);
  rec("parts", { type: "button", legs: p.map(pt), color });
  return { svg: mark(out.join("")), legs: { tl: p[0], tr: p[1], bl: p[2], br: p[3] } };
}

/** 부저 (+ 다리, − 다리). active: 능동(위에 스티커) · 수동 */
export function buzzer(plus, minus, { active = false, up = true, lift = 26 } = {}) {
  const cx = (plus.x + minus.x) / 2, cy = (up ? Math.min(plus.y, minus.y) - lift : Math.max(plus.y, minus.y) + lift);
  const out = [legs([plus, minus], (p) => ({ x: p.x, y: cy }))];
  out.push(`<circle cx="${cx}" cy="${cy}" r="17" fill="#212529" stroke="#343a40" stroke-width="2"/><circle cx="${cx}" cy="${cy}" r="4" fill="#495057" stroke="none"/>`);
  if (active) out.push(`<circle cx="${cx}" cy="${cy}" r="11" fill="none" stroke="#f8f9fa" stroke-width="2"/>`);
  out.push(`<text x="${plus.x}" y="${up ? plus.y - 10 : plus.y + 10}" text-anchor="middle" dominant-baseline="central" font-size="12" font-weight="700" fill="#c92a2a" stroke="none">+</text>`);
  rec("parts", { type: "buzzer", a: pt(plus), b: pt(minus), active });
  return { svg: mark(out.join("")) };
}

/** 가변저항 (다리 3개: 왼쪽 끝 · 가운데(와이퍼) · 오른쪽 끝) */
export function potentiometer(l, m, r, { up = true, lift = 30 } = {}) {
  const cx = m.x, cy = up ? m.y - lift : m.y + lift;
  const out = [legs([l, m, r], (p) => ({ x: p.x, y: cy + (up ? 10 : -10) }))];
  out.push(`<rect x="${cx - 24}" y="${cy - 18}" width="48" height="36" rx="4" fill="#1971c2" stroke="#343a40" stroke-width="2"/><circle cx="${cx}" cy="${cy}" r="12" fill="#f1f3f5" stroke="#495057"/><path d="M${cx} ${cy - 10} V${cy}" stroke="#495057" stroke-width="3"/>`);
  rec("parts", { type: "pot", legs: [pt(l), pt(m), pt(r)] });
  return { svg: mark(out.join("")) };
}

/** 포토레지스터(빛 센서, 다리 2개) */
export function photoresistor(a, b, { up = true, lift = 24 } = {}) {
  const cx = (a.x + b.x) / 2, cy = up ? Math.min(a.y, b.y) - lift : Math.max(a.y, b.y) + lift;
  const out = [legs([a, b], (p) => ({ x: p.x, y: cy }))];
  out.push(`<circle cx="${cx}" cy="${cy}" r="12" fill="#ffe8cc" stroke="#e8590c"/><path d="M${cx - 7} ${cy - 4} h4 v8 h4 v-8 h4 v8" stroke="#c92a2a" stroke-width="1.6"/>`);
  rec("parts", { type: "photo", a: pt(a), b: pt(b) });
  return { svg: mark(out.join("")) };
}

/** 틸트 스위치(다리 2개, 안에 쇠구슬) */
export function tiltSwitch(a, b, { up = true, lift = 24 } = {}) {
  const cx = (a.x + b.x) / 2, cy = up ? Math.min(a.y, b.y) - lift : Math.max(a.y, b.y) + lift;
  const out = [legs([a, b], (p) => ({ x: p.x, y: cy }))];
  out.push(`<rect x="${cx - 9}" y="${cy - 16}" width="18" height="30" rx="8" fill="#343a40" stroke="#343a40" stroke-width="2"/><circle cx="${cx}" cy="${cy + 5}" r="4" fill="#ced4da" stroke="none"/>`);
  rec("parts", { type: "tilt", a: pt(a), b: pt(b) });
  return { svg: mark(out.join("")) };
}

/** RGB LED (다리 4개 왼→오: R · −(가장 긺) · G · B) */
export function rgbLed(holes, { up = true, lift = 28 } = {}) {
  const cx = (holes[0].x + holes[3].x) / 2, cy = up ? holes[0].y - lift : holes[0].y + lift;
  const out = [legs(holes, (p) => ({ x: p.x, y: cy + (up ? 8 : -8) }))];
  out.push(`<circle cx="${cx}" cy="${cy}" r="15" fill="#f8f9fa" stroke="#343a40" stroke-width="2"/><circle cx="${cx - 5}" cy="${cy - 3}" r="4" fill="#e03131" stroke="none"/><circle cx="${cx + 5}" cy="${cy - 3}" r="4" fill="#2f9e44" stroke="none"/><circle cx="${cx}" cy="${cy + 5}" r="4" fill="#1971c2" stroke="none"/>`);
  ["R", "−", "G", "B"].forEach((t, i) => out.push(`<text x="${holes[i].x}" y="${up ? holes[i].y - 10 : holes[i].y + 10}" text-anchor="middle" dominant-baseline="central" font-size="12" font-weight="700" fill="#495057" stroke="none">${t}</text>`));
  rec("parts", { type: "rgb", legs: holes.map(pt) });
  return { svg: mark(out.join("")) };
}

/**
 * 다리를 벌려 꽂은 RGB LED (rgbLed 는 다리가 몸통 바로 아래라, 벌린 다리를 몸통에 잇는 꺾은 다리로 그린다).
 * holes: [R, −, G, B] 구멍, 몸통은 구멍 위 lift 만큼. 다리 이름은 구멍 오른쪽 아래.
 */
export function rgbSpread(holes, { lift = 30 } = {}) {
  const cx = (holes[0].x + holes[3].x) / 2, cy = holes[0].y - lift;
  const out = [];
  holes.forEach((h, i) => {
    const sx = cx + (i - 1.5) * 7;
    out.push(`<path d="M${sx} ${cy + 12} L${h.x} ${h.y - 8} L${h.x} ${h.y}" stroke="#868e96" stroke-width="2.5"/>`);
  });
  out.push(`<circle cx="${cx}" cy="${cy}" r="15" fill="#f8f9fa" stroke="#343a40" stroke-width="2"/><circle cx="${cx - 5}" cy="${cy - 3}" r="4" fill="#e03131" stroke="none"/><circle cx="${cx + 5}" cy="${cy - 3}" r="4" fill="#2f9e44" stroke="none"/><circle cx="${cx}" cy="${cy + 5}" r="4" fill="#1971c2" stroke="none"/>`);
  ["R", "−", "G", "B"].forEach((t, i) =>
    out.push(`<text x="${holes[i].x + 9}" y="${holes[i].y + 8}" text-anchor="middle" dominant-baseline="central" font-size="12" font-weight="700" fill="#343a40" stroke="#f1f3f5" stroke-width="3" paint-order="stroke">${t}</text>`));
  rec("parts", { type: "rgb", legs: holes.map(pt) });
  return mark(out.join(""));
}

/** IR 수신기 VS1838B (다리 3개 왼→오: OUT · GND · VCC) */
export function irReceiver(holes, { up = true, lift = 26 } = {}) {
  const cx = holes[1].x, cy = up ? holes[1].y - lift : holes[1].y + lift;
  const out = [legs(holes, (p) => ({ x: p.x, y: cy + (up ? 10 : -10) }))];
  out.push(`<rect x="${cx - 16}" y="${cy - 14}" width="32" height="26" rx="4" fill="#212529" stroke="#343a40" stroke-width="2"/><circle cx="${cx}" cy="${cy - 2}" r="8" fill="#343a40" stroke="#868e96"/>`);
  ["OUT", "G", "V"].forEach((t, i) => out.push(`<text x="${holes[i].x}" y="${up ? holes[i].y + 12 : holes[i].y - 12}" text-anchor="middle" dominant-baseline="central" font-size="12" font-weight="700" fill="#495057" stroke="none">${t}</text>`));
  rec("parts", { type: "irrx", legs: holes.map(pt) });
  return { svg: mark(out.join("")) };
}

/**
 * DIP 칩 (홈을 건너 꽂음). n 핀(짝수), 왼쪽 열 col. 1번 핀은 아래쪽(f) 왼쪽, 아래쪽 왼→오 1..n/2, 위쪽(e) 오→왼 n/2+1..n.
 * 반환 pin(k) → 구멍 좌표.
 */
/**
 * DIP 칩 (가운데 홈을 건너 col ~ col+n/2-1 열). 반달 홈이 왼쪽이면 1번 다리가 아래 칸(f) 왼쪽 끝, 아래 칸 왼→오 · 위 칸 오→왼 차례.
 * flip: true 면 180° 돌려 반달 홈이 오른쪽 — 1번 다리가 위 칸(e) 오른쪽 끝, 위 칸 오→왼 · 아래 칸 왼→오 (3D 기록에 flip 이 남는다).
 */
export function dip(bb, col, n, { label = "", notch = true, flip = false } = {}) {
  const half = n / 2;
  const pinAt = flip
    ? (k) => (k <= half ? bb.hole(col + half - k, "e") : bb.hole(col + k - half - 1, "f"))
    : (k) => (k <= half ? bb.hole(col + k - 1, "f") : bb.hole(col + (n - k), "e"));
  const l = bb.hole(col, "e"), r = bb.hole(col + half - 1, "f");
  const out = [`<rect x="${l.x - 9}" y="${l.y + 3}" width="${r.x - l.x + 18}" height="${r.y - l.y - 6}" rx="3" fill="#212529" stroke="#343a40" stroke-width="2"/>`];
  if (notch) out.push(flip
    ? `<path d="M${r.x + 9} ${(l.y + r.y) / 2 - 6} a6 6 0 0 0 0 12" stroke="#868e96" stroke-width="2"/>`
    : `<path d="M${l.x - 9} ${(l.y + r.y) / 2 - 6} a6 6 0 0 1 0 12" stroke="#868e96" stroke-width="2"/>`);
  if (label) out.push(`<text x="${(l.x + r.x) / 2}" y="${(l.y + r.y) / 2}" text-anchor="middle" dominant-baseline="central" font-size="13" font-weight="700" fill="#ffffff" stroke="none">${label}</text>`);
  rec("parts", { type: "dip", l: pt(l), r: pt(r), label, ...(flip ? { flip: true } : {}) });
  return { svg: mark(out.join("")), pin: pinAt };
}

/**
 * 74HC595 시프트 레지스터 (DIP-16), 가운데 홈을 건너 col ~ col+7 열에 꽂는다. 기본은 반달 홈이 오른쪽(flip) —
 * 보드에서 오는 DS · SHCP · STCP 와 전원 VCC · MR · OE 가 모두 아래 칸(보드 쪽)에 와서 선이 짧다 (옛 6장과 같은 방향).
 *   flip(기본)  위 칸(e) 왼→오: GND Q7 Q6 Q5 Q4 Q3 Q2 Q1      아래 칸(f) 왼→오: Q7' MR SHCP STCP OE DS Q0 VCC
 *   flip: false 위 칸(e) 왼→오: VCC Q0 DS OE STCP SHCP MR Q7'  아래 칸(f) 왼→오: Q1 Q2 Q3 Q4 Q5 Q6 Q7 GND
 * 반환 { svg, pin(k), col: { 이름 → 열 }, half: { 이름 → "top" | "bottom" }, hole(이름, 칸) }
 *   hole("DS", "j") = DS 다리와 같은 줄의 j 구멍. 칸을 안 주면 칩에서 가장 먼 구멍(위 칸 a · 아래 칸 j).
 * 3D · 시뮬레이션은 label 에 "595" 가 든 16핀 dip 을 74HC595 로 읽는다 (src/track/sim/circuit.ts dipPins · SR595_PIN).
 */
const SR595_NAMES = ["Q1", "Q2", "Q3", "Q4", "Q5", "Q6", "Q7", "GND", "Q7'", "MR", "SHCP", "STCP", "OE", "DS", "Q0", "VCC"];
export function shift595(bb, col, { label = "74HC595", flip = true } = {}) {
  const d = dip(bb, col, 16, { label, flip });
  const colOf = {}, half = {};
  SR595_NAMES.forEach((n, i) => {
    const h = d.pin(i + 1);
    colOf[n] = bb.nearestCol(h.x);
    half[n] = Math.abs(h.y - bb.hole(col, "e").y) < 1 ? "top" : "bottom";
  });
  const hole = (n, row) => bb.hole(colOf[n], row ?? (half[n] === "top" ? "a" : "j"));
  return { svg: d.svg, pin: d.pin, col: colOf, half, hole };
}

/* ───────────── 소품 (배선 없이 책상 위에) ───────────── */

/** ESP32 Plus 외부 전원 단자(보드 왼쪽 가장자리). 반환 svg 조각 */
export function powerJack({ x, y, w = 24, h = 30 }, { label = "외부 전원 단자" } = {}) {
  rec("parts", { type: "prop", kind: "jack", x, y, w, h, label });
  return mark(`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="5" fill="#212529" stroke="#868e96" stroke-width="2"/><circle cx="${x + 9}" cy="${y + h / 2}" r="5" fill="#495057" stroke="none"/>`);
}

/**
 * 물통과 미니 워터 펌프(5V) — 3D 에는 prop kind "pump". 물통 안 바닥에 펌프, 펌프에서 빨강(+) · 검정(−) 선이 물통 위로 나온다.
 * 반환 { svg, plus, minus } (선 끝: 물통 사각형 안 위쪽 — 여기에 릴레이 NO · GND 선이 닿는다), hose(호스 끝, 화분 쪽)
 * opt.hose: "left" | "right" — 호스는 물통 위로 나와 그쪽으로 꺾인다(화분 쪽)
 */
export function waterPump(x, y, { w = 120, h = 116, label = "물통 · 미니 워터 펌프", hose = "left" } = {}) {
  const out = [];
  const lvl = y + 34;
  out.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="8" fill="#e7f5ff" stroke="currentColor"/>`);
  out.push(`<rect x="${x + 4}" y="${lvl}" width="${w - 8}" height="${y + h - 4 - lvl}" rx="5" fill="#74c0fc" fill-opacity="0.55" stroke="none"/>`);
  out.push(`<path d="M${x + 8} ${lvl} q8 -4 16 0 t16 0 t16 0 t16 0 t16 0 t16 0" stroke="#1c7ed6" stroke-width="1.5"/>`);
  // 펌프 몸통 (바닥 오른쪽) — 왼쪽 아래에 "펌프", 물 위 왼쪽에 "물통"
  const px = x + w - 54, py = y + h - 40;
  out.push(`<rect x="${px}" y="${py}" width="44" height="30" rx="6" fill="#343a40" stroke="#212529"/><circle cx="${px + 22}" cy="${py + 15}" r="7" fill="#868e96" stroke="none"/>`);
  const label13 = (lx, ly, t) => `<text x="${lx}" y="${ly}" dominant-baseline="central" font-size="13" font-weight="700" fill="#0b3d75" stroke="none">${t}</text>`;
  out.push(label13(x + 8, y + 50, "물통"), label13(px - 32, py + 15, "펌프"));
  // 선 둘: 펌프 위 → 물통 위쪽 끝 점 (여기에 릴레이 NO · GND 선이 닿는다)
  const plus = { x: x + w / 2 + 14, y: y + 14 }, minus = { x: x + w / 2 + 30, y: y + 14 };
  out.push(`<path d="M${px + 30} ${py} V${y + 26} H${plus.x} V${plus.y}" stroke="#e03131" stroke-width="3"/>`);
  out.push(`<path d="M${px + 38} ${py} V${y + 30} H${minus.x} V${minus.y}" stroke="#212529" stroke-width="3"/>`);
  out.push(`<circle cx="${plus.x}" cy="${plus.y}" r="3" fill="#e03131" stroke="none"/><circle cx="${minus.x}" cy="${minus.y}" r="3" fill="#212529" stroke="none"/>`);
  // 호스 (펌프 → 물통 위로 → 화분 쪽)
  const hx0 = px + 8, hy = y - 14, hx = hose === "left" ? hx0 - 30 : hx0 + 30;
  const hoseEnd = { x: hx, y: hy };
  const hoseD = `M${hx0} ${py} V${hy} H${hx}`;
  out.push(`<path d="${hoseD}" stroke="#a5d8ff" stroke-width="7" opacity="0.9"/><path d="${hoseD}" stroke="#4dabf7" stroke-width="2"/>`);
  rec("parts", { type: "prop", kind: "pump", x, y, w, h, label });
  return { svg: mark(out.join("")), plus, minus, hose: hoseEnd };
}

/** 배터리 홀더(AA 6개) — 세로로 세운 상자, 위에서 빨강·검정 선이 나온다. 반환 { svg, plus, minus } (선이 나오는 점) */
export function batteryHolder(x, y, { label = "배터리 홀더" } = {}) {
  const w = 58, h = 128;
  const out = [`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="6" fill="#343a40" stroke="currentColor"/>`];
  for (let i = 0; i < 6; i++) {
    const cy = y + 10 + i * 19.5;
    out.push(`<rect x="${x + 8}" y="${cy}" width="${w - 16}" height="15" rx="7" fill="#868e96" stroke="none"/><rect x="${x + w - 12}" y="${cy + 4}" width="4" height="7" rx="1" fill="#ced4da" stroke="none"/>`);
  }
  rec("parts", { type: "prop", kind: "battery", x, y, w, h, label });
  return { svg: mark(out.join("")), plus: { x: x + 20, y }, minus: { x: x + 38, y } };
}
