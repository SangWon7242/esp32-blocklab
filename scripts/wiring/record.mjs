// 3D 배선 보기용 장면 기록. build.mjs 가 그림 하나를 그리는 동안 켜 두면,
// 보드·브레드보드·부품·선·연결 표가 SVG 와 같은 좌표(px)로 모인다 → <이름>.3d.json
let scene = null;
const r1 = (n) => Math.round(n * 10) / 10;
export const pt = (p) => ({ x: r1(p.x), y: r1(p.y) });
// 부품 함수가 돌려준 SVG 조각들. compose() 가 받은 조각 가운데 여기에 없는 것(챕터가 손으로 그린 그림)이 있으면
// 3D 로는 그 부품이 빠지게 되므로 장면을 내지 않는다(unsupported).
let known = new Set();
export function startScene() {
  scene = { boards: [], breadboards: [], parts: [], wires: [], rows: [], title: "", composed: false, unsupported: false };
  known = new Set();
}
/** 부품 · 선의 SVG 조각을 "3D 로 그릴 줄 아는 것" 으로 적어 두고 그대로 돌려준다 */
export function mark(svg) {
  if (scene) known.add(svg);
  return svg;
}
/** compose() 가 부른다: 조각마다 아는 것인지(또는 글자뿐인지) 본다 */
export function checkPieces(pieces) {
  if (!scene) return;
  scene.composed = true;
  for (const piece of pieces) {
    if (known.has(piece) || /^\s*(<text\b[^>]*>[^<]*<\/text>\s*)*$/.test(piece)) continue;
    scene.unsupported = true;
    if (typeof process !== "undefined" && process.env.WIRING_DEBUG) console.error("UNKNOWN:", piece.replace(/\s+/g, " ").slice(0, 160));
  }
}
/**
 * 선의 SVG 길(d: M · L · H · V · C, 절대 좌표)을 점들로 (그림 배선도의 신호 흐름 화살표가 그 선 위에 놓인다).
 * 곡선(C)은 잘게 나눈다. 읽지 못하는 명령이 있으면 null.
 */
export function pathPts(d) {
  const toks = d.match(/[MLHVC]|-?\d*\.?\d+(?:e-?\d+)?/g) ?? [];
  const out = [];
  let i = 0, cmd = "", x = 0, y = 0;
  const num = () => Number(toks[i++]);
  while (i < toks.length) {
    if (/[MLHVC]/.test(toks[i])) cmd = toks[i++];
    if (cmd === "M" || cmd === "L") { x = num(); y = num(); out.push({ x, y }); }
    else if (cmd === "H") { x = num(); out.push({ x, y }); }
    else if (cmd === "V") { y = num(); out.push({ x, y }); }
    else if (cmd === "C") {
      const [x1, y1, x2, y2, x3, y3] = [num(), num(), num(), num(), num(), num()];
      for (let k = 1; k <= 12; k++) {
        const t = k / 12, u = 1 - t;
        out.push({ x: u * u * u * x + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t * x3, y: u * u * u * y + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t * y3 });
      }
      x = x3; y = y3;
    } else return null;
  }
  return out.length >= 2 ? out.map(pt) : null;
}

export function rec(kind, item) {
  if (scene) scene[kind].push(item);
}
/** 지금까지 기록된 브레드보드 · 부품 · 선의 수 (moveSince 와 함께 쓴다) */
export function recCount() {
  return scene ? { breadboards: scene.breadboards.length, parts: scene.parts.length, wires: scene.wires.length } : null;
}
/**
 * since(recCount 의 값) 뒤로 기록된 것들을 SVG 의 transform="translate(tx ty) scale(s)" 처럼 옮긴다.
 * 그룹을 키워 그린 그림(예: 6장 브레드보드)도 3D 좌표가 그림과 같게.
 */
export function moveSince(since, tx, ty, s) {
  if (!scene || !since) return;
  const move = mover(tx, ty, s);
  for (const kind of ["breadboards", "parts", "wires"]) {
    for (let i = since[kind]; i < scene[kind].length; i++) scene[kind][i] = move(scene[kind][i]);
  }
}
/** SVG transform="translate(tx ty) scale(s)" 처럼 기록 하나를 옮기는 함수 (x · y · w · h · holes · xs · gap) */
function mover(tx, ty, s) {
  const X = (x) => r1(tx + s * x), Y = (y) => r1(ty + s * y), L = (n) => r1(s * n);
  const move = (v) => {
    if (Array.isArray(v)) return v.map(move);
    if (!v || typeof v !== "object") return v;
    const o = {};
    for (const [k, val] of Object.entries(v)) {
      if (k === "x" && typeof val === "number") o[k] = X(val);
      else if (k === "y" && typeof val === "number") o[k] = Y(val);
      else if ((k === "w" || k === "h") && typeof val === "number") o[k] = L(val);
      else if (k === "holes" && Array.isArray(val) && Array.isArray(val[0])) o[k] = val.map(([hx, hy]) => [X(hx), Y(hy)]);
      else if (k === "xs") o[k] = val.map(X);
      else if (k === "gap") o[k] = val.map(Y);
      else o[k] = move(val);
    }
    return o;
  };
  return move;
}
/**
 * 마지막으로 기록된 보드를 translate(tx ty) scale(s) 로 옮기고 extra 를 덧붙인다.
 * 확장 보드(boards/expansion.mjs)가 기본 보드 DevKit 그림을 줄여 얹을 때 DevKit 기록도 그림과 같은 자리로.
 */
export function moveLastBoard(tx, ty, s, extra = {}) {
  if (!scene || !scene.boards.length) return;
  const i = scene.boards.length - 1;
  scene.boards[i] = { ...mover(tx, ty, s)(scene.boards[i]), ...extra };
}
export function recTitle(title) {
  if (scene) scene.title = title;
}
export function endScene() {
  const s = scene;
  scene = null;
  return s;
}
