import * as THREE from "three";
import { canvasTexture } from "../../materials";

/*
 * 현장 모형(자율 프로젝트)의 실사 재질: 무늬는 모두 캔버스에 그린다 (그림 파일을 내려받지 않는다).
 *   나무 결 · 마루 · 보도블록 · 회벽 · 벽돌 · 흙 · 현관 매트 · 콘크리트
 * 같은 이름 · 같은 반복 수면 한 번만 만들어 나눠 쓴다. 무늬 한 장이 색(map)과 올록볼록(bumpMap)을 함께 맡는다.
 */

/** 늘 같은 무늬가 나오게 하는 난수 (이름으로 씨앗을 정한다) */
function seeded(name: string): () => number {
  let a = 2166136261;
  for (let i = 0; i < name.length; i++) a = Math.imul(a ^ name.charCodeAt(i), 16777619);
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type G = CanvasRenderingContext2D;
type Paint = (g: G, w: number, h: number, r: () => number) => void;

/** 잔 얼룩: 어둡고 밝은 점을 흩뿌린다 */
function speckle(g: G, w: number, h: number, r: () => number, n: number, alpha: number, size = 2) {
  for (let i = 0; i < n; i++) {
    const v = r() < 0.5 ? 0 : 255;
    g.fillStyle = `rgba(${v},${v},${v},${r() * alpha})`;
    g.fillRect(r() * w, r() * h, 1 + r() * size, 1 + r() * size);
  }
}

/** 넓고 흐린 얼룩 (회벽 · 콘크리트의 물 얼룩) */
function blotch(g: G, w: number, h: number, r: () => number, n: number, alpha: number) {
  for (let i = 0; i < n; i++) {
    const x = r() * w, y = r() * h, rad = (0.08 + r() * 0.22) * w;
    const v = r() < 0.5 ? 0 : 255;
    const gr = g.createRadialGradient(x, y, 0, x, y, rad);
    gr.addColorStop(0, `rgba(${v},${v},${v},${alpha * (0.4 + r() * 0.6)})`);
    gr.addColorStop(1, `rgba(${v},${v},${v},0)`);
    g.fillStyle = gr;
    g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
}

/** 나무 결: 한 방향(세로)으로 흐르는 가는 줄. 옹이 몇 개 */
const grain = (base: string, knots = 2): Paint => (g, w, h, r) => {
  g.fillStyle = base; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 170; i++) {
    g.strokeStyle = r() < 0.55 ? `rgba(58,30,10,${0.04 + r() * 0.11})` : `rgba(255,232,196,${0.03 + r() * 0.08})`;
    g.lineWidth = 0.5 + r() * 2.2;
    let x = r() * w;
    g.beginPath(); g.moveTo(x, -2);
    for (let y = 0; y <= h + 16; y += 16) { x += (r() - 0.5) * 3.2; g.lineTo(x, y); }
    g.stroke();
  }
  for (let k = 0; k < knots; k++) {
    const x = (0.2 + r() * 0.6) * w, y = (0.15 + r() * 0.7) * h;
    for (let j = 5; j > 0; j--) {
      g.strokeStyle = `rgba(58,30,10,${0.05 + (5 - j) * 0.035})`;
      g.lineWidth = 1.2;
      g.beginPath(); g.ellipse(x, y, j * 2.1, j * 4.4, 0, 0, Math.PI * 2); g.stroke();
    }
  }
  speckle(g, w, h, r, 500, 0.05, 1);
};

/** 마루: 긴 널을 엇갈려 깐다 (널은 가로로 길다) */
const planks = (tones: string[]): Paint => (g, w, h, r) => {
  const rows = 6, ph = h / rows;
  for (let row = 0; row < rows; row++) {
    const shift = (row % 2 ? 0.5 : 0) * w + r() * 30;
    for (const x0 of [shift - w, shift]) {
      g.fillStyle = tones[Math.floor(r() * tones.length)];
      g.fillRect(x0, row * ph, w, ph);
      for (let i = 0; i < 26; i++) {
        g.strokeStyle = r() < 0.5 ? `rgba(60,32,12,${0.04 + r() * 0.09})` : `rgba(255,236,204,${0.03 + r() * 0.07})`;
        g.lineWidth = 0.5 + r() * 1.6;
        let y = row * ph + r() * ph;
        g.beginPath(); g.moveTo(x0, y);
        for (let x = x0; x <= x0 + w; x += 20) { y += (r() - 0.5) * 1.6; g.lineTo(x, y); }
        g.stroke();
      }
      // 널 끝의 이음매
      g.fillStyle = "rgba(40,22,10,0.5)"; g.fillRect(x0, row * ph, 1.5, ph);
    }
    g.fillStyle = "rgba(40,22,10,0.55)"; g.fillRect(0, row * ph, w, 1.4);
    g.fillStyle = "rgba(255,240,214,0.18)"; g.fillRect(0, row * ph + 1.4, w, 1);
  }
  speckle(g, w, h, r, 600, 0.04, 1);
};

/** 보도블록: 2:1 블록을 엇갈려 깐다. 블록마다 색이 조금씩 다르고 줄눈에 모래가 낀다 */
const pavers = (tones: string[], joint: string): Paint => (g, w, h, r) => {
  const rows = 8, cols = 4, bh = h / rows, bw = w / cols;
  g.fillStyle = joint; g.fillRect(0, 0, w, h);
  for (let row = 0; row < rows; row++) {
    for (let c = -1; c < cols; c++) {
      const x = (c + (row % 2 ? 0.5 : 0)) * bw, y = row * bh;
      g.fillStyle = tones[Math.floor(r() * tones.length)];
      g.beginPath(); g.roundRect(x + 1.2, y + 1.2, bw - 2.4, bh - 2.4, 2.5); g.fill();
      // 윗변은 빛을 받아 밝고 아랫변은 어둡다 (깎인 모서리)
      g.fillStyle = "rgba(255,255,255,0.14)"; g.fillRect(x + 2.5, y + 1.6, bw - 5, 1.2);
      g.fillStyle = "rgba(0,0,0,0.10)"; g.fillRect(x + 2.5, y + bh - 2.8, bw - 5, 1.2);
    }
  }
  speckle(g, w, h, r, 2600, 0.07, 1.6);
  blotch(g, w, h, r, 10, 0.05);
};

/** 정사각 타일 (실내 바닥) */
const tiles = (base: string, joint: string): Paint => (g, w, h, r) => {
  const n = 4, s = w / n;
  g.fillStyle = joint; g.fillRect(0, 0, w, h);
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    g.fillStyle = base;
    g.beginPath(); g.roundRect(i * s + 1, j * s + 1, s - 2, s - 2, 2); g.fill();
    const v = r() < 0.5 ? 0 : 255;
    g.fillStyle = `rgba(${v},${v},${v},${r() * 0.035})`;
    g.fillRect(i * s + 1, j * s + 1, s - 2, s - 2);
  }
  speckle(g, w, h, r, 900, 0.035, 1.4);
};

/** 회벽 · 칠한 벽: 흐린 얼룩과 고운 알갱이 */
const plaster = (base: string): Paint => (g, w, h, r) => {
  g.fillStyle = base; g.fillRect(0, 0, w, h);
  blotch(g, w, h, r, 26, 0.045);
  speckle(g, w, h, r, 3200, 0.05, 1.5);
};

/** 벽돌: 줄마다 엇갈리고 벽돌마다 구운 색이 다르다 */
const bricks = (tones: string[], mortar: string): Paint => (g, w, h, r) => {
  const rows = 8, cols = 4, bh = h / rows, bw = w / cols;
  g.fillStyle = mortar; g.fillRect(0, 0, w, h);
  for (let row = 0; row < rows; row++) for (let c = -1; c < cols; c++) {
    const x = (c + (row % 2 ? 0.5 : 0)) * bw, y = row * bh;
    g.fillStyle = tones[Math.floor(r() * tones.length)];
    g.fillRect(x + 1.6, y + 1.6, bw - 3.2, bh - 3.2);
    g.fillStyle = `rgba(0,0,0,${r() * 0.12})`; g.fillRect(x + 1.6, y + 1.6, bw - 3.2, bh - 3.2);
  }
  speckle(g, w, h, r, 2200, 0.09, 1.6);
};

/** 흙: 알갱이와 덩어리 (색은 재질의 color 로 물들인다 — 마른 흙 · 젖은 흙) */
const soil: Paint = (g, w, h, r) => {
  g.fillStyle = "#cfcfcf"; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 900; i++) {
    const v = Math.floor(90 + r() * 150);
    g.fillStyle = `rgba(${v},${v},${v},${0.25 + r() * 0.5})`;
    g.beginPath(); g.arc(r() * w, r() * h, 0.6 + r() * 2.6, 0, Math.PI * 2); g.fill();
  }
  // 작은 돌 · 나무 부스러기
  for (let i = 0; i < 40; i++) {
    g.fillStyle = r() < 0.5 ? "rgba(255,255,255,0.55)" : "rgba(40,40,40,0.5)";
    g.beginPath(); g.ellipse(r() * w, r() * h, 1 + r() * 2.4, 0.8 + r() * 1.4, r() * 3, 0, Math.PI * 2); g.fill();
  }
};

/** 현관 매트 (야자 섬유): 짧은 털과 어두운 테두리 */
const coir: Paint = (g, w, h, r) => {
  g.fillStyle = "#b08a52"; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 5200; i++) {
    g.strokeStyle = r() < 0.5 ? `rgba(70,45,18,${0.12 + r() * 0.25})` : `rgba(236,206,150,${0.1 + r() * 0.25})`;
    g.lineWidth = 0.8;
    const x = r() * w, y = r() * h;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 3, y + 2 + r() * 3); g.stroke();
  }
  g.strokeStyle = "#3f2e1c"; g.lineWidth = w * 0.06; g.strokeRect(w * 0.03, h * 0.05, w * 0.94, h * 0.9);
};

/** 콘크리트 · 돌 받침: 잔 구멍과 얼룩 */
const concrete = (base: string): Paint => (g, w, h, r) => {
  g.fillStyle = base; g.fillRect(0, 0, w, h);
  blotch(g, w, h, r, 18, 0.06);
  speckle(g, w, h, r, 3800, 0.08, 1.8);
};

/** 솔질한 금속: 한 방향으로 아주 가는 줄 */
const brushed = (base: string): Paint => (g, w, h, r) => {
  g.fillStyle = base; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 520; i++) {
    const v = r() < 0.5 ? 0 : 255;
    g.fillStyle = `rgba(${v},${v},${v},${0.03 + r() * 0.06})`;
    g.fillRect(0, r() * h, w, 0.6 + r());
  }
};

/** 무늬를 옆으로 눕힌다 (결이 가로로 흐르는 책상 윗면) */
const turned = (paint: Paint): Paint => (g, w, h, r) => {
  g.save();
  g.translate(w, 0); g.rotate(Math.PI / 2);
  paint(g, h, w, r);
  g.restore();
};

const PAINT: Record<string, { size: [number, number]; paint: Paint }> = {
  desk: { size: [512, 512], paint: turned(grain("#cfa877", 4)) },
  oak: { size: [256, 256], paint: grain("#b98552") },
  walnut: { size: [256, 256], paint: grain("#7d5433", 3) },
  pine: { size: [256, 256], paint: grain("#d9b382", 3) },
  painted: { size: [256, 256], paint: grain("#f4f1ea", 0) },
  floorboards: { size: [512, 256], paint: planks(["#c79a69", "#bd8e5c", "#d0a474", "#b98755"]) },
  pavers: { size: [256, 256], paint: pavers(["#b7ab98", "#a99d8a", "#c0b5a3", "#a09481", "#b0a491"], "#857b6b") },
  tiles: { size: [256, 256], paint: tiles("#e9e2d6", "#c4bbac") },
  stucco: { size: [256, 256], paint: plaster("#f1e9db") },
  wallpaint: { size: [256, 256], paint: plaster("#f3f0e8") },
  brick: { size: [256, 256], paint: bricks(["#b5593c", "#a94f35", "#c06648", "#9c4a34", "#b86045"], "#d9cdbb") },
  soil: { size: [128, 128], paint: soil },
  coir: { size: [256, 160], paint: coir },
  concrete: { size: [256, 256], paint: concrete("#c9c5bd") },
  steel: { size: [128, 128], paint: brushed("#c9ced6") },
};

export type Surface = keyof typeof PAINT;

const textures = new Map<string, THREE.CanvasTexture>();

/** 무늬 한 장. rx · ry 는 한 면에 몇 번 되풀이할지 */
export function surfaceTexture(name: Surface, rx = 1, ry = 1): THREE.CanvasTexture {
  const key = `${name}|${rx}|${ry}`;
  let t = textures.get(key);
  if (t) return t;
  let base = textures.get(`${name}|1|1`);
  if (!base) {
    const p = PAINT[name], r = seeded(name);
    base = canvasTexture(p.size[0], p.size[1], (g, w, h) => p.paint(g, w, h, r));
    base.wrapS = base.wrapT = THREE.RepeatWrapping;
    textures.set(`${name}|1|1`, base);
  }
  if (rx === 1 && ry === 1) return base;
  // 그림은 나눠 쓰고(같은 source) 되풀이 수만 다르다
  t = base.clone();
  t.repeat.set(rx, ry);
  t.needsUpdate = true;
  textures.set(key, t);
  return t;
}

type SurfOpts = { repeat?: [number, number]; color?: string; rough?: number; metal?: number; bump?: number; env?: number };

const mats = new Map<string, THREE.MeshStandardMaterial>();

/** 무늬가 있는 실사 재질 (나눠 쓴다 — 색 · 밝기를 바꿀 것은 surfaceOwn) */
export function surface(name: Surface, o: SurfOpts = {}): THREE.MeshStandardMaterial {
  const key = `${name}|${o.repeat?.join("x") ?? ""}|${o.color ?? ""}|${o.rough ?? ""}|${o.metal ?? ""}|${o.bump ?? ""}|${o.env ?? ""}`;
  let m = mats.get(key);
  if (!m) { m = surfaceOwn(name, o); mats.set(key, m); }
  return m;
}

/** 이 물건만의 무늬 재질 (흙처럼 색이 바뀌는 것). 쓰고 나면 dispose */
export function surfaceOwn(name: Surface, o: SurfOpts = {}): THREE.MeshStandardMaterial {
  const tex = surfaceTexture(name, o.repeat?.[0] ?? 1, o.repeat?.[1] ?? 1);
  const m = new THREE.MeshStandardMaterial({
    map: tex, color: o.color ?? "#ffffff", roughness: o.rough ?? 0.82, metalness: o.metal ?? 0,
    bumpMap: o.bump === 0 ? null : tex, bumpScale: o.bump ?? 0.6,
  });
  if (o.env !== undefined) m.envMapIntensity = o.env;
  return m;
}

const plain = new Map<string, THREE.MeshStandardMaterial>();

/** 무늬 없는 실사 재질: 거칠기 · 금속감 · 투명도를 직접 정한다 (유리 · 물 · 도자기 · 칠한 금속) */
export function pbr(color: string, o: { rough?: number; metal?: number; opacity?: number; env?: number; emissive?: string; glow?: number; side?: THREE.Side } = {}): THREE.MeshStandardMaterial {
  const key = `${color}|${o.rough ?? ""}|${o.metal ?? ""}|${o.opacity ?? ""}|${o.env ?? ""}|${o.emissive ?? ""}|${o.glow ?? ""}|${o.side ?? ""}`;
  let m = plain.get(key);
  if (!m) { m = pbrOwn(color, o); plain.set(key, m); }
  return m;
}

export function pbrOwn(color: string, o: { rough?: number; metal?: number; opacity?: number; env?: number; emissive?: string; glow?: number; side?: THREE.Side } = {}): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({
    color, roughness: o.rough ?? 0.5, metalness: o.metal ?? 0,
    emissive: o.emissive ?? "#000000", emissiveIntensity: o.glow ?? 0,
    side: o.side ?? THREE.FrontSide,
  });
  if (o.opacity !== undefined && o.opacity < 1) { m.transparent = true; m.opacity = o.opacity; m.depthWrite = false; }
  if (o.env !== undefined) m.envMapIntensity = o.env;
  return m;
}

/** 자주 쓰는 재질 */
export const M = {
  /** 맑은 유리 (얇게 비치고 주변이 맺힌다) */
  glass: () => pbr("#dff1fb", { rough: 0.04, opacity: 0.22, env: 1.6 }),
  /** 물 */
  water: () => pbr("#3d9be9", { rough: 0.06, opacity: 0.62, env: 1.4 }),
  /** 검은 칠한 금속 (가로등 · 문틀) */
  iron: () => pbr("#33373d", { rough: 0.42, metal: 0.75 }),
  /** 은빛 금속 (손잡이 · 경첩) */
  chrome: () => pbr("#d5dae0", { rough: 0.18, metal: 1 }),
  /** 구운 흙 화분 */
  terracotta: () => pbr("#c06a44", { rough: 0.86 }),
  /** 유약 바른 도자기 */
  glaze: () => pbr("#f4f1ea", { rough: 0.14, env: 1.2 }),
  /** 무광 플라스틱 */
  plastic: (color: string) => pbr(color, { rough: 0.46 }),
  /** 고무 · 호스 */
  rubber: (color: string) => pbr(color, { rough: 0.9 }),
};

/** 둥근 그림자 얼룩 (물건 바로 밑이 어두워지는 접촉 그림자) · 물결 고리에 쓰는 흐린 원 */
let blobTex: THREE.CanvasTexture | null = null;
export function blobTexture(): THREE.CanvasTexture {
  if (!blobTex) {
    blobTex = canvasTexture(64, 64, (g) => {
      const gr = g.createRadialGradient(32, 32, 2, 32, 32, 32);
      gr.addColorStop(0, "rgba(0,0,0,0.85)");
      gr.addColorStop(0.55, "rgba(0,0,0,0.35)");
      gr.addColorStop(1, "rgba(0,0,0,0)");
      g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    });
  }
  return blobTex;
}
