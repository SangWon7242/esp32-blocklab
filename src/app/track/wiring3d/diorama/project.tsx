import { useEffect, useMemo, useRef, type ReactNode } from "react";
import { useFrame, type ThreeEvent } from "@react-three/fiber";
import * as THREE from "three";
import { CARDS } from "@/track/sim/engine";
import { parseProjectId, type Recipe } from "@/track/projects/recipe";
import { Ball, Box, Cyl, onPlane, Part, Tube, useDrag } from "../kit";
import { canvasTexture, noOutline } from "../materials";
import { useViewerApi, type ViewerState } from "../store";
import { buzzing, deviceKind, pinLevel, rgbOf, servoAngle, simOut } from "./common";
import { Clap, KnobDial, Lighter, partOf, PressPad, TiltToggle } from "./controls";
import { LiveOled, Sign } from "./pieces";
import { Blob, frameDt, useLamp } from "./realism/look";
import { ReachHand, SitePerson } from "./realism/people";
import { PlantBay, plantBayWidth, useTag } from "./realism/plant";
import { DeskSet, EntranceSet, FLOOR, Post, Ruler, SET, SideTable, StreetSet, Topiary, type Setting } from "./realism/sets";
import { M, pbr, pbrOwn, surface } from "./realism/textures";

/*
 * 자율 프로젝트의 현장 모형: 고른 부품마다 「칸」 하나씩을 한 줄로 놓는다 (알아채는 부품 → 움직이는 부품).
 *   - 알아채는 부품은 학생이 만진다: 사람을 끌어 오기 · 카드 대기 · 손으로 가리기 · 하늘의 해 누르기 · 버튼 누르기 …
 *   - 움직이는 부품은 시뮬레이션 출력(서보 각도 · 핀 · OLED)을 따른다: 문이 열리고, 등이 켜지고, 펌프가 물을 준다
 *   - 실물을 따라갈 때는 보드가 보낸 값이 같은 입력(sim.inputs)으로 들어온다 — 사람이 그 거리만큼 걸어가고, 흙이 마르고, 날이 저문다
 * 진짜 장소처럼 보이게 자리를 꾸민다 (realism/sets.tsx): 문이 있으면 집 현관 앞, 사람 · 빛 센서가 있으면 골목, 그 밖은 창가 책상 위.
 * 몇 가지는 한 칸에 모은다 (실제로 한 물건이라): 서보(문) + 초음파 = 자동문, 서보(문) + 카드 = 출입문, 흙 · 물통 · 릴레이(펌프) = 화분.
 */

type V3 = [number, number, number];
const GAP = 14, MARGIN = 26;

type Bay = { key: string; w: number; name: string; table: boolean };

const idsOf = (r: Recipe) => new Set([...r.inputs, ...r.outputs].map((m) => m.id));

/** 그 프로젝트의 자리: 문이 있으면 현관 앞, 사람이 오가거나 빛을 재면 골목, 그 밖은 책상 위 */
export function projectSetting(r: Recipe): Setting {
  const ids = idsOf(r);
  if (ids.has("servo")) return "entrance";
  if (ids.has("ultrasonic") || ids.has("pir") || ids.has("rfid") || ids.has("light")) return "street";
  return "desk";
}

/** 책상 위에 놓을 때의 칸 폭 (책상 물건 크기) */
const DESK_W: Record<string, number> = {
  light: 84, dht: 100, sound: 90, flame: 86, tilt: 90, obstacle: 92, button: 78, touch: 78, knob: 78,
  led: 92, boardled: 96, rgb: 84, buzzer: 84, fan: 104, oled: 100,
};
/** 현관 · 골목에서 사람 크기로 서는 것의 칸 폭 */
const HUMAN_W: Record<string, number> = { ultrasonic: 112, pir: 140, rfid: 136, servo: 180, led: 96, buzzer: 92, fan: 104, oled: 96, light: 92 };
/** 책상 물건을 현관 · 골목에 놓을 때: 작은 탁자에 올리고 이만큼 줄인다 */
const TABLE_SCALE = 0.55;

/** 그 프로젝트의 칸들 (화면 왼쪽부터) */
export function projectBays(r: Recipe): Bay[] {
  const ids = idsOf(r);
  const human = projectSetting(r) !== "desk";
  const door = ids.has("servo");
  const plant = ids.has("soil") || ids.has("water") || ids.has("relay");
  const out: Bay[] = [];
  const size = (key: string, deskW: number): Pick<Bay, "w" | "table"> => {
    if (!human) return { w: deskW, table: false };
    if (HUMAN_W[key]) return { w: HUMAN_W[key], table: false };
    return { w: Math.round(deskW * TABLE_SCALE) + 28, table: true };
  };
  let plantDone = false;
  for (const m of [...r.inputs, ...r.outputs]) {
    if (m.id === "soil" || m.id === "water" || m.id === "relay") {
      if (plant && !plantDone) {
        out.push({ key: "plant", ...size("plant", plantBayWidth(ids.has("water") || ids.has("relay"))), name: ids.has("relay") ? "화분 · 물통 · 펌프" : ids.has("water") && !ids.has("soil") ? "물통(수위 센서)" : "화분" });
        plantDone = true;
      }
      continue;
    }
    // 문에 달리는 센서는 문 칸에서 함께 그린다
    if (door && (m.id === "ultrasonic" || m.id === "rfid")) continue;
    out.push({ key: m.id, ...size(m.id, DESK_W[m.id] ?? 84), name: m.id === "servo" ? "문(서보 모터)" : m.name });
  }
  return out;
}

export function projectRoom(r: Recipe): { w: number; d: number } {
  const bays = projectBays(r);
  const w = bays.reduce((sum, b) => sum + b.w, 0) + GAP * (bays.length - 1) + MARGIN * 2;
  return { w: Math.max(250, w), d: SET[projectSetting(r)].depth };
}

/** 챕터 id 가 자율 프로젝트면 그 방 크기 */
const rooms = new Map<string, { w: number; d: number } | undefined>();
/**
 * 같은 조합이면 같은 객체를 돌려준다 — 방이 바뀌면 3D 배치(Layout)를 새로 짓고 부품이 모두 다시 지어지므로,
 * 화면을 다시 그릴 때마다 새 객체를 주면 실행 중에 화면이 멈춘다.
 */
export function projectRoomFor(chapterId: string | null | undefined): { w: number; d: number } | undefined {
  if (!chapterId) return undefined;
  if (!rooms.has(chapterId)) {
    const r = parseProjectId(chapterId);
    rooms.set(chapterId, r ? projectRoom(r) : undefined);
  }
  return rooms.get(chapterId);
}

/** 화면에 담을 높이 · 바라볼 높이 (자리마다) */
const FRAME: Record<Setting, { height: number; focusY: number }> = {
  entrance: { height: 236, focusY: 78 },
  street: { height: 226, focusY: 74 },
  desk: { height: 178, focusY: 56 },
};
/** 챕터 id 가 자율 프로젝트면 그 현장을 화면에 담는 틀 (같은 조합이면 같은 객체) */
export function projectFrameFor(chapterId: string | null | undefined): { height: number; focusY: number } | undefined {
  const r = chapterId ? parseProjectId(chapterId) : null;
  return r ? FRAME[projectSetting(r)] : undefined;
}

/** 문 구멍 (현관): 폭 · 높이 */
const DOOR = { w: 76, h: 160 };

type Ctx = { setting: Setting; ids: ReadonlySet<string> };

export function ProjectSite({ chapterId }: { chapterId: string }) {
  const recipe = useMemo(() => parseProjectId(chapterId), [chapterId]);
  const bays = useMemo(() => (recipe ? projectBays(recipe) : []), [recipe]);
  if (!recipe) return null;
  const room = projectRoom(recipe);
  const ids = idsOf(recipe);
  const setting = projectSetting(recipe);
  const total = bays.reduce((sum, b) => sum + b.w, 0) + GAP * (bays.length - 1);
  let x = -total / 2;
  const placed = bays.map((b) => { const cx = x + b.w / 2; x += b.w + GAP; return { ...b, cx }; });
  const ctx: Ctx = { setting, ids };
  const plant = placed.find((b) => b.key === "plant");
  const sun = { night: ids.has("light"), dry: Boolean(plant) };
  return (
    <group>
      {setting === "entrance" && (
        <EntranceSet w={room.w}
          doors={placed.filter((b) => b.key === "servo").map((b) => ({ x: b.cx + DOOR_DX, w: DOOR.w, h: DOOR.h }))}
          windows={placed.filter((b) => b.key !== "servo" && b.key !== "oled" && b.w >= 90).map((b) => b.cx)} />
      )}
      {setting === "desk" && <DeskSet w={room.w} window={plant && !plant.table ? plant.cx + PLANT_WINDOW_DX : 0} sun={sun} />}
      {setting === "street" && <StreetSet w={room.w} sun={sun} />}
      {placed.map((b) => (
        <group key={b.key} position={[b.cx, 0, 0]}>
          {b.table ? <OnTable w={b.w}>{bayView(b.key, ctx)}</OnTable> : <group position={[0, FLOOR, 0]}>{bayView(b.key, ctx)}</group>}
          <NamePlate w={Math.min(b.w - 8, 110)} text={b.name} z={room.d / 2 - 12} />
        </group>
      ))}
    </group>
  );
}

/** 문 구멍은 문 칸 가운데에서 조금 왼쪽 (오른쪽 벽에 카드 리더기 · 화면 자리를 남긴다) */
const DOOR_DX = -16;
/** 창문은 화분 쪽으로 (화분 칸 가운데에서) */
const PLANT_WINDOW_DX = -40;

/** 칸 하나의 모습. 서 있는 면(바닥 · 책상 · 탁자 윗면)이 y = 0 */
function bayView(key: string, c: Ctx): ReactNode {
  const human = c.setting !== "desk";
  switch (key) {
    case "plant": return <><PlantBay soil={c.ids.has("soil")} level={c.ids.has("water")} pump={c.ids.has("relay")} />{c.setting === "entrance" && <DrySun />}</>;
    case "ultrasonic": return <SonarBay />;
    case "light": return <LightBay tall={human} />;
    case "dht": return <ThermoBay />;
    case "pir": return <PirBay />;
    case "sound": return <><ModuleStand color="#e8590c"><Cyl r={5} h={5} at={[0, 0, 4]} rot={[Math.PI / 2, 0, 0]} mat={pbr("#2b2f36", { rough: 0.4, metal: 0.5 })} seg={16} /></ModuleStand><Clap at={[0, 0, 26]} /></>;
    case "flame": return <><ModuleStand color="#c92a2a"><Cyl r={2.6} h={9} at={[0, 0, 6]} rot={[Math.PI / 2, 0, 0]} mat={pbr("#16181b", { rough: 0.25 })} seg={12} /></ModuleStand><Blob at={[0, 0, 26]} r={11} /><Lighter at={[0, 0, 26]} /></>;
    case "tilt": return <TiltBay />;
    case "obstacle": return <ObstacleBay />;
    case "button": return <><ControlBox /><PressPad at={[0, 20, 0]} label="버튼" /></>;
    case "touch": return <><ControlBox /><PressPad kind="touch" flat color="#d4a72c" at={[0, 20, 0]} label="터치 핀" /></>;
    case "knob": return <><ControlBox /><KnobDial at={[0, 20, 0]} /></>;
    case "rfid": return <RfidBay />;
    case "led": return human ? <StreetLamp /> : <DeskLamp />;
    case "boardled": return <BoardBay />;
    case "rgb": return <MoodBay />;
    case "buzzer": return human ? <PoleSiren /> : <DeskBuzzer />;
    case "servo": return <DoorBay sonar={c.ids.has("ultrasonic")} reader={c.ids.has("rfid")} />;
    case "fan": return <FanBay tall={human} />;
    case "oled": return <ScreenBay setting={c.setting} />;
    default: return null;
  }
}

/* ── 함께 쓰는 조각 ── */

/** 칸 앞의 이름표 (바닥에 세운 작은 판) */
function NamePlate({ w, text, z }: { w: number; text: string; z: number }) {
  return (
    <group position={[0, FLOOR, z]}>
      <Box size={[w + 4, 19, 2]} at={[0, 9.5, -1.2]} mat={pbr("#ffffff", { rough: 0.5 })} cast={false} />
      <Sign w={w} h={17} at={[0, 9.5, 0]} px={512} paint={(g, cw, ch) => {
        g.fillStyle = "#ffffff"; g.fillRect(0, 0, cw, ch);
        g.fillStyle = "#0f2239"; g.textAlign = "center"; g.textBaseline = "middle";
        let size = Math.round(ch * 0.62);
        g.font = `700 ${size}px system-ui, sans-serif`;
        while (g.measureText(text).width > cw - 16 && size > 10) { size -= 2; g.font = `700 ${size}px system-ui, sans-serif`; }
        g.fillText(text, cw / 2, ch / 2 + 1);
      }} />
    </group>
  );
}

/** 책상 물건을 현관 · 골목에 놓을 때: 작은 나무 탁자에 줄여서 올린다 */
function OnTable({ w, children }: { w: number; children: ReactNode }) {
  const top = 58;
  return (
    <>
      <SideTable w={w - 8} d={96} top={top} at={[0, FLOOR, 4]} wood="pine" />
      <group position={[0, FLOOR + top, 4]} scale={TABLE_SCALE}>{children}</group>
    </>
  );
}

/** 책상 위 작은 조작 상자 (버튼 · 손잡이가 달린 흰 상자) */
function ControlBox() {
  return (
    <>
      <Blob at={[0, 0, 0]} r={30} rz={26} />
      <Box size={[44, 20, 36]} at={[0, 10, 0]} mat={M.plastic("#f1efe9")} />
      <Box size={[44.6, 2, 36.6]} at={[0, 3, 0]} mat={M.plastic("#3a3f47")} cast={false} />
      {[[-18, -14], [18, -14], [-18, 14], [18, 14]].map(([x, z]) => <Cyl key={`${x}${z}`} r={1.3} h={0.6} at={[x, 20.2, z]} mat={M.chrome()} seg={8} />)}
    </>
  );
}

/** 작은 받침에 세운 센서 모듈 (앞이 +z). children 은 판 앞면의 부품 */
function ModuleStand({ color, children, z = -30 }: { color: string; children?: ReactNode; z?: number }) {
  return (
    <group position={[0, 0, z]}>
      <Blob at={[0, 0, 0]} r={18} rz={14} />
      <Box size={[26, 5, 18]} at={[0, 2.5, 0]} mat={surface("walnut", { rough: 0.6 })} />
      <Cyl r={1.6} h={14} at={[0, 12, -2]} mat={M.chrome()} seg={10} />
      <group position={[0, 30, 0]}>
        <Box size={[20, 26, 2.4]} at={[0, 0, 0]} mat={pbr(color, { rough: 0.42 })} />
        {[-7, 7].map((x) => <Cyl key={x} r={1.2} h={0.5} at={[x, 10, 1.3]} rot={[Math.PI / 2, 0, 0]} mat={M.chrome()} seg={8} />)}
        <group position={[0, 2, 1.3]}>{children}</group>
      </group>
    </group>
  );
}

/** 초음파 센서 머리 (앞이 +z) */
function SonarHead({ at }: { at: V3 }) {
  return (
    <group position={at}>
      <Box size={[44, 18, 4]} at={[0, 0, 0]} mat={pbr("#1f6f3a", { rough: 0.4 })} />
      {[-11, 11].map((x) => (
        <group key={x}>
          <Cyl r={7} h={8} at={[x, 0, 5.5]} rot={[Math.PI / 2, 0, 0]} mat={pbr("#cfd4da", { rough: 0.22, metal: 1 })} seg={22} />
          <Cyl r={5.6} h={0.6} at={[x, 0, 9.6]} rot={[Math.PI / 2, 0, 0]} mat={pbr("#23262b", { rough: 0.7 })} seg={18} />
        </group>
      ))}
      <Box size={[8, 4, 2]} at={[0, 6, 2.4]} mat={M.chrome()} cast={false} />
    </group>
  );
}

/**
 * 센서 앞으로 걸어오는 사람. 끌면 따라 걷고, 사람과 센서 앞면 사이가 거리(cm)다 (1cm = perCm 단위).
 * 다른 곳(실물 보드 · 회로 보기)이 거리를 바꾸면 그 거리만큼 걸어간다. sensorZ 는 센서 앞면
 */
function Approacher({ sensorZ, start = 58, max = 96, perCm = 3 }: { sensorZ: number; start?: number; max?: number; perCm?: number }) {
  const api = useViewerApi();
  const g = useRef<THREE.Group>(null);
  const min = sensorZ + 8;
  const st = useRef({ target: start, shown: start, grab: null as number | null, wrote: undefined as number | undefined, follow: false, ready: false });
  const tag = useTag(220, 76);
  const drag = useDrag((e) => {
    const q = onPlane(e, FLOOR + 20), root = g.current?.parent;
    if (!q || !root) return;
    const z = root.worldToLocal(q.clone()).z, c = st.current;
    if (c.grab === null) c.grab = c.shown - z;
    c.target = THREE.MathUtils.clamp(z + c.grab, min, max);
    c.follow = false;
  }, () => { st.current.grab = null; });
  useFrame((_, raw) => {
    const s = api.getState(), dt = frameDt(raw), c = st.current;
    const part = deviceKind(s, "ultrasonic")?.part;
    const cur = part !== undefined ? s.sim?.inputs.distance[part] : undefined;
    const zOf = (cm: number) => THREE.MathUtils.clamp(sensorZ + cm * perCm, min, max + 24);
    if (!c.ready && s.sim) {
      // 이미 정해진 거리가 있으면(회로 보기에서 옮겼거나 실물 값) 그 자리에서 시작한다
      c.ready = true;
      if (cur !== undefined) { c.target = c.shown = zOf(cur); c.wrote = cur; }
    } else if (cur !== undefined && c.wrote !== undefined && Math.abs(cur - c.wrote) > 0.05 && c.grab === null) {
      c.target = zOf(cur); c.follow = true; c.wrote = cur;
    }
    const before = c.shown, gap = c.target - c.shown;
    // 끌 때는 손을 바짝 따라가고, 값을 따라갈 때는 걷는 빠르기로
    if (Math.abs(gap) < 0.05) c.shown = c.target;
    else if (c.follow) c.shown += Math.sign(gap) * Math.min(Math.abs(gap), 120 * dt);
    else c.shown += gap * Math.min(1, dt * 12);
    let d = cur ?? 0;
    if (!c.follow || cur === undefined) {
      d = Math.round(Math.max(2, (c.shown - sensorZ) / perCm) * 10) / 10;
      if (s.sim && part !== undefined) { s.sim.inputs.distance[part] = d; c.wrote = d; }
    }
    if (g.current) g.current.position.z = c.shown;
    tag.draw(`${d.toFixed(1)} cm`);
    if (c.shown !== before) s.invalidate();
  });
  return (
    <group ref={g} position={[0, 0, start]} {...drag}>
      <Part id="site-slider-0" label="사람" text="센서 쪽으로 끌어 보세요. 거리가 기준보다 가까워지면 알아채요." card={false} lift={false}>
        <SitePerson />
      </Part>
      <sprite material={tag.mat} position={[0, 136, 0]} scale={[60, 21, 1]} renderOrder={7} raycast={() => null} />
    </group>
  );
}

/* ── 알아채는 부품 ── */

function SonarBay() {
  const z = -44;
  return (
    <group>
      <Post h={76} at={[0, 0, z - 6]} />
      <Part id="site-sonar" label="초음파 센서" text="소리를 쏘고 돌아오는 시간으로 앞에 있는 것까지의 거리를 재요.">
        <SonarHead at={[0, 80, z]} />
      </Part>
      <Ruler at={[-22, 0, z + 10]} len={132} />
      <Approacher sensorZ={z + 10} />
    </group>
  );
}

/** 빛 센서: 누르면 손이 뻗어 와 가린다. tall 이면 기둥 위(골목 · 현관), 아니면 책상 받침 위 */
function LightBay({ tall }: { tall: boolean }) {
  const api = useViewerApi();
  const top = tall ? 60 : 16;
  const click = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (e.delta > 4) return;
    const s = api.getState(), p = partOf(s, "photo");
    if (s.sim && p !== undefined) s.sim.inputs.covered[p] = !s.sim.inputs.covered[p];
    s.invalidate();
  };
  const covered = () => { const s = api.getState(), p = partOf(s, "photo"); return p !== undefined && s.sim?.inputs.covered[p] ? 1 : 0; };
  return (
    <group position={[0, 0, tall ? -8 : 0]}>
      {tall ? <Post h={top - 4} /> : <><Blob at={[0, 0, 0]} r={16} /><Cyl r={11} h={top - 4} at={[0, (top - 4) / 2, 0]} mat={surface("walnut", { rough: 0.6 })} seg={24} /></>}
      <Part id="site-photo-0" label="빛 센서" text="누르면 손으로 가려 어둡게 해요. 다시 누르면 손을 떼요. 하늘을 누르면 밤이 돼요." card={false} lift={false}>
        <group position={[0, top, 0]} onClick={click}>
          <Box size={[26, 4, 22]} at={[0, -2, 0]} mat={pbr("#1c5fa8", { rough: 0.45 })} />
          <Cyl r={6.4} h={2.4} at={[0, 1.2, 0]} mat={M.plastic("#f1f3f5")} seg={22} />
          <Ball r={4.8} at={[0, 2.2, 0]} mat={pbr("#e8590c", { rough: 0.25 })} half />
          {/* 누르는 자리를 넉넉하게 (보이지 않는 칸) */}
          <mesh position={[0, 6, 0]}><boxGeometry args={[34, 18, 30]} /><meshBasicMaterial transparent opacity={0} depthWrite={false} /></mesh>
        </group>
        <group position={[0, top + 3.2, 0]}><ReachHand amount={covered} scale={tall ? 1.5 : 1.2} /></group>
      </Part>
    </group>
  );
}

const HOT = new THREE.Color("#e03131"), COOL = new THREE.Color("#1c7ed6");

function ThermoBay() {
  const api = useViewerApi();
  const column = useRef<THREE.Mesh>(null), haze = useRef<THREE.Group>(null);
  const st = useRef({ shown: 24, clock: 0 });
  const tag = useTag();
  const liquid = useMemo(() => pbrOwn("#e03131", { rough: 0.25, emissive: "#e03131", glow: 0.25 }), []);
  const wave = useMemo(() => noOutline(new THREE.MeshBasicMaterial({ color: "#ff8a3d", transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide })), []);
  useEffect(() => () => { liquid.dispose(); wave.dispose(); }, [liquid, wave]);
  const click = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (e.delta > 4) return;
    const s = api.getState();
    if (s.sim) s.sim.inputs.temp = s.sim.inputs.temp >= 28 ? 24 : 32;
    s.invalidate();
  };
  useFrame((_, raw) => {
    const s = api.getState(), dt = frameDt(raw), c = st.current;
    const goal = s.sim?.inputs.temp ?? 24, before = c.shown;
    c.shown = Math.abs(goal - before) < 0.02 ? goal : before + (goal - before) * Math.min(1, dt * 3);
    const h = Math.max(2, (c.shown / 45) * 50);
    if (column.current) { column.current.scale.y = h; column.current.position.y = 19 + h / 2; }
    const heat = THREE.MathUtils.smoothstep(c.shown, 26, 32);
    liquid.color.copy(COOL).lerp(HOT, THREE.MathUtils.smoothstep(c.shown, 18, 28));
    liquid.emissive.copy(liquid.color);
    // 더우면 아지랑이가 피어오른다 (실행 중에만 움직인다)
    if (s.running) c.clock += dt;
    wave.opacity = heat * 0.34;
    haze.current?.children.forEach((m, k) => {
      const ph = (c.clock * 0.45 + k / 3) % 1;
      m.visible = heat > 0.02;
      m.position.set(Math.sin(c.clock * 2.2 + k * 2) * 2.5, 6 + ph * 34, 0);
      m.scale.set(1 + ph * 0.5, 1, 1);
      m.rotation.z = Math.sin(c.clock * 3 + k) * 0.25;
    });
    tag.draw(`${goal} °C`, goal >= 28 ? "#c2410c" : "#1864ab");
    if (c.shown !== before) s.invalidate();
  });
  return (
    <group position={[0, 0, -6]}>
      <Part id="site-thermo" label="방 온도" text="누르면 방이 더워져요(32도). 다시 누르면 시원해져요(24도). 위쪽 온도 막대로도 바꿀 수 있어요." card={false} lift={false}>
        <group position={[-18, 0, 0]} onClick={click}>
          <Blob at={[0, 0, 0]} r={19} rz={13} />
          {/* 나무 받침 · 등판 · 유리관 · 알뿌리 · 눈금 */}
          <Box size={[30, 5, 16]} at={[0, 2.5, 0]} mat={surface("walnut", { rough: 0.6 })} />
          <Box size={[20, 76, 3.4]} at={[0, 43, -1]} mat={surface("pine", { rough: 0.6 })} />
          <Cyl r={2.4} h={56} at={[0, 46, 1.6]} mat={M.glass()} seg={14} />
          <Ball r={5.4} at={[0, 15, 1.8]} mat={liquid} />
          <mesh ref={column} position={[0, 30, 1.6]} material={liquid}><cylinderGeometry args={[1.3, 1.3, 1, 10]} /></mesh>
          {Array.from({ length: 9 }, (_, k) => <Box key={k} size={[k % 2 ? 3 : 5, 0.7, 0.5]} at={[6.6, 22 + k * 6.2, 0.9]} mat={pbr("#3b2a20", { rough: 0.7 })} cast={false} />)}
        </group>
      </Part>
      <Part id="site-dht" label="온습도 센서(DHT11)" text="방의 온도와 습도를 재요. 2초에 한 번만 잴 수 있어요.">
        <group position={[22, 0, 4]}>
          <Blob at={[0, 0, 0]} r={15} rz={12} />
          <Box size={[22, 4, 16]} at={[0, 2, 0]} mat={pbr("#1c5fa8", { rough: 0.45 })} />
          <Box size={[15, 20, 8]} at={[0, 14, -1]} mat={pbr("#58b3ee", { rough: 0.5 })} />
          {[-4, 0, 4].map((x) => [0, 1, 2].map((y) => <Box key={`${x}${y}`} size={[2.4, 2.4, 0.6]} at={[x, 9 + y * 5, 3.2]} mat={pbr("#2a7fc0", { rough: 0.6 })} cast={false} />))}
        </group>
      </Part>
      <group ref={haze} position={[22, 28, 4]}>
        {[0, 1, 2].map((k) => <mesh key={k} material={wave} visible={false} raycast={() => null}><torusGeometry args={[5, 0.5, 6, 20, Math.PI]} /></mesh>)}
      </group>
      <sprite material={tag.mat} position={[-18, 100, 0]} scale={[56, 18, 1]} renderOrder={7} raycast={() => null} />
    </group>
  );
}

/**
 * 사람 감지 센서 앞의 사람: 초록 자리(센서가 보는 곳) 안으로 끌면 알아챈다.
 * 다른 곳(실물 보드)이 감지 값을 바꾸면 사람이 그 자리 안으로 걸어 들어오거나 밖으로 나간다
 */
function PirWalker({ center, R, home }: { center: V3; R: number; home: V3 }) {
  const api = useViewerApi();
  const g = useRef<THREE.Group>(null);
  const st = useRef({ target: new THREE.Vector3(...home), shown: new THREE.Vector3(...home), wrote: undefined as boolean | undefined, follow: false, grab: false });
  const zone = useMemo(() => noOutline(new THREE.MeshBasicMaterial({ map: zoneTexture(), color: "#2f9e44", transparent: true, opacity: 0.5, depthWrite: false, toneMapped: false })), []);
  useEffect(() => () => zone.dispose(), [zone]);
  const drag = useDrag((e) => {
    const q = onPlane(e, FLOOR + 20), root = g.current?.parent;
    if (!q || !root) return;
    const l = root.worldToLocal(q.clone()), c = st.current;
    c.target.set(l.x, 0, THREE.MathUtils.clamp(l.z, center[2] - R + 6, 96));
    c.follow = false; c.grab = true;
  }, () => { st.current.grab = false; });
  useFrame((_, raw) => {
    const s = api.getState(), dt = frameDt(raw), c = st.current;
    const cur = s.sim?.inputs.motion;
    if (cur !== undefined && c.wrote !== undefined && cur !== c.wrote && !c.grab) {
      c.follow = true; c.wrote = cur;
      c.target.set(cur ? center[0] + 6 : home[0], 0, cur ? center[2] + 8 : home[2]);
    }
    const before = c.shown.clone(), gap = c.target.clone().sub(c.shown), len = gap.length();
    if (len < 0.05) c.shown.copy(c.target);
    else if (c.follow) c.shown.addScaledVector(gap, Math.min(len, 120 * dt) / len);
    else c.shown.addScaledVector(gap, Math.min(1, dt * 12));
    const inside = Math.hypot(c.shown.x - center[0], c.shown.z - center[2]) < R;
    if (!c.follow && s.sim) { if (s.sim.inputs.motion !== inside) { s.sim.inputs.motion = inside; s.invalidate(); } c.wrote = inside; }
    const seen = c.follow ? Boolean(cur) : inside;
    zone.color.set(seen ? "#f08c00" : "#2f9e44");
    zone.opacity = seen ? 0.7 : 0.45;
    g.current?.position.copy(c.shown);
    if (!c.shown.equals(before)) s.invalidate();
  });
  return (
    <>
      <mesh position={[center[0], 0.35, center[2]]} rotation={[-Math.PI / 2, 0, 0]} material={zone} renderOrder={1} raycast={() => null}><planeGeometry args={[R * 2, R * 2]} /></mesh>
      <group ref={g} position={home} {...drag}>
        <Part id="site-walker" label="사람" text="초록 자리(움직임 센서가 보는 곳) 안으로 끌어 보세요." card={false} lift={false}>
          <SitePerson shirt="#f08c00" bag={false} />
        </Part>
      </group>
    </>
  );
}

let zoneTex: THREE.CanvasTexture | null = null;
/** 감지 자리: 가장자리가 또렷하고 안이 옅은 원 + 점선 테두리 */
function zoneTexture() {
  if (!zoneTex) {
    zoneTex = canvasTexture(256, 256, (g) => {
      g.clearRect(0, 0, 256, 256);
      const gr = g.createRadialGradient(128, 128, 20, 128, 128, 124);
      gr.addColorStop(0, "rgba(255,255,255,0.16)"); gr.addColorStop(0.9, "rgba(255,255,255,0.4)"); gr.addColorStop(1, "rgba(255,255,255,0)");
      g.fillStyle = gr; g.beginPath(); g.arc(128, 128, 124, 0, Math.PI * 2); g.fill();
      g.strokeStyle = "rgba(255,255,255,0.95)"; g.lineWidth = 5; g.setLineDash([16, 12]);
      g.beginPath(); g.arc(128, 128, 118, 0, Math.PI * 2); g.stroke();
    });
  }
  return zoneTex;
}

function PirBay() {
  const api = useViewerApi();
  const led = useMemo(() => pbrOwn("#ffd8d8", { rough: 0.3, emissive: "#ff3b30" }), []);
  useEffect(() => () => led.dispose(), [led]);
  useFrame(() => { led.emissiveIntensity = api.getState().sim?.inputs.motion ? 2.6 : 0; });
  const z = -54;
  return (
    <group>
      <Post h={74} at={[0, 0, z - 6]} />
      <Part id="site-pir" label="사람 감지 센서(PIR)" text="따뜻한 것(사람)이 움직이면 1 을 내보내요.">
        <group position={[0, 78, z]} rotation={[0.3, 0, 0]}>
          <Box size={[22, 22, 7]} at={[0, 0, 0]} mat={M.plastic("#f1efe9")} />
          <Ball r={8.5} at={[0, -1, 3]} mat={pbr("#fbfbf8", { rough: 0.2, opacity: 0.92 })} />
          <Ball r={1.5} at={[7, 8, 3.6]} mat={led} />
        </group>
      </Part>
      <PirWalker center={[0, 0, -4]} R={42} home={[46, 0, 64]} />
    </group>
  );
}

function TiltBay() {
  return (
    <>
      <Blob at={[0, 0, 0]} r={30} rz={24} />
      <TiltToggle label="상자(기울기 스위치)">
        <Box size={[40, 32, 32]} at={[0, 16, 0]} mat={surface("pine", { rough: 0.8, color: "#e3c9a3" })} />
        <Box size={[40.6, 5, 6]} at={[0, 22, 0]} mat={pbr("#c9a86c", { rough: 0.35, opacity: 0.9 })} cast={false} />
        <Cyl r={3.4} h={11} at={[0, 38, 0]} mat={pbr("#2b2f36", { rough: 0.35, metal: 0.6 })} seg={12} />
      </TiltToggle>
    </>
  );
}

function ObstacleBay() {
  const api = useViewerApi();
  const thing = useRef<THREE.Group>(null);
  const shown = useRef(0);
  const click = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (e.delta > 4) return;
    const s = api.getState(), p = partOf(s, "obstacle");
    if (s.sim && p !== undefined) s.sim.inputs.obstacle[p] = !s.sim.inputs.obstacle[p];
    s.invalidate();
  };
  useFrame((_, raw) => {
    const s = api.getState(), p = partOf(s, "obstacle");
    const goal = p !== undefined && s.sim?.inputs.obstacle[p] ? 1 : 0, before = shown.current;
    shown.current = Math.abs(goal - before) < 0.004 ? goal : before + (goal - before) * Math.min(1, frameDt(raw) * 8);
    // 물건이 옆에서 밀려 들어온다
    if (thing.current) { thing.current.visible = shown.current > 0.01; thing.current.position.x = (1 - shown.current) * 44; }
    if (shown.current !== before) s.invalidate();
  });
  return (
    <Part id="site-obstacle" label="장애물 감지 센서" text="누르면 센서 앞에 물건을 놓아요. 다시 누르면 치워요." card={false} lift={false}>
      <group onClick={click}>
        <ModuleStand color="#1864ab">
          {[-5, 5].map((x, k) => <Cyl key={x} r={2.4} h={8} at={[x, 4, 5]} rot={[Math.PI / 2, 0, 0]} mat={pbr(k ? "#16181b" : "#e7f5ff", { rough: 0.2, opacity: k ? 1 : 0.9 })} seg={12} />)}
        </ModuleStand>
        {/* 물건을 놓는 자리 (누르는 칸) */}
        <mesh position={[0, 0.3, 8]} rotation={[-Math.PI / 2, 0, 0]} material={pbr("#ffffff", { rough: 0.8, opacity: 0.35 })}><planeGeometry args={[34, 28]} /></mesh>
      </group>
      <group ref={thing} visible={false}>
        <Blob at={[0, 0, 8]} r={20} rz={16} />
        <Box size={[26, 30, 20]} at={[0, 15, 8]} mat={surface("pine", { rough: 0.85, color: "#d9b27c" })} />
        <Box size={[26.4, 30.4, 4]} at={[0, 15, 8]} mat={pbr("#c9a86c", { rough: 0.4 })} cast={false} />
      </group>
    </Part>
  );
}

/** 카드 리더기 판 (앞이 +z). 카드를 읽으면 불빛이 바뀐다: 등록된 카드 초록 · 모르는 카드 빨강 */
function ReaderPanel({ at }: { at: V3 }) {
  const api = useViewerApi();
  const led = useMemo(() => pbrOwn("#dbe9ff", { rough: 0.3, emissive: "#4dabf7", glow: 0.6 }), []);
  useEffect(() => () => led.dispose(), [led]);
  useFrame(() => {
    const card = api.getState().sim?.inputs.card ?? null;
    led.emissive.set(card === null ? "#4dabf7" : card === CARDS.known ? "#2fd35a" : "#ff3b30");
    led.emissiveIntensity = card === null ? 0.6 : 2.6;
  });
  return (
    <group position={at}>
      <Box size={[22, 30, 4.4]} at={[0, 0, 0]} mat={pbr("#16191f", { rough: 0.32 })} />
      <Sign w={16} h={16} at={[0, 4, 2.4]} px={128} paint={(g, cw, ch) => {
        g.fillStyle = "#16191f"; g.fillRect(0, 0, cw, ch);
        g.strokeStyle = "#74c0fc"; g.lineWidth = 6;
        for (const r of [14, 28, 42]) { g.beginPath(); g.arc(cw * 0.3, ch * 0.7, r, -Math.PI / 2, 0); g.stroke(); }
      }} />
      <Box size={[14, 2.6, 1]} at={[0, -10.5, 2.3]} mat={led} cast={false} />
    </group>
  );
}

/**
 * RFID 카드 둘: 끌어서 리더기(reader)에 대면 세워져 닿고 읽힌다. 놓으면 제자리로 미끄러져 돌아간다.
 * homes 는 카드가 놓인 자리 (탁자 윗면)
 */
function Cards({ reader, homes }: { reader: V3; homes: [V3, V3] }) {
  const api = useViewerApi();
  const refs = [useRef<THREE.Group>(null), useRef<THREE.Group>(null)];
  const R = useMemo(() => new THREE.Vector3(...reader), [reader]);
  const st = useRef(homes.map((h) => ({ target: new THREE.Vector3(...h), shown: new THREE.Vector3(...h), stand: 0, on: false, held: false })));
  const mk = (k: number) => useDrag((e) => {
    const q = onPlane(e, FLOOR + reader[1]), root = refs[k].current?.parent;
    if (!q || !root) return;
    const c = st.current[k];
    c.target.copy(root.worldToLocal(q.clone()));
    c.target.z = Math.max(c.target.z, R.z);
    c.held = true;
  }, () => {
    const s = api.getState(), c = st.current[k];
    c.held = false;
    const near = c.target.distanceTo(R) < 34;
    if (near) { c.target.copy(R); c.on = true; if (s.sim) s.sim.inputs.card = k === 0 ? CARDS.known : CARDS.unknown; }
    else { c.target.set(...homes[k]); if (c.on && s.sim) s.sim.inputs.card = null; c.on = false; }
    // 다른 카드는 리더기에서 치운다
    const o = st.current[1 - k];
    if (near && o.on) { o.on = false; o.target.set(...homes[1 - k]); }
  });
  // 훅은 늘 같은 순서로 둘
  const drags = [mk(0), mk(1)];
  useFrame((_, raw) => {
    const s = api.getState(), dt = frameDt(raw);
    st.current.forEach((c, k) => {
      const g = refs[k].current;
      if (!g) return;
      const before = c.shown.clone(), b0 = c.stand;
      c.shown.lerp(c.target, Math.min(1, dt * (c.held ? 16 : 8)));
      if (c.shown.distanceTo(c.target) < 0.05) c.shown.copy(c.target);
      // 리더기 가까이에서는 카드를 세워 판에 댄다
      const want = c.shown.distanceTo(R) < 40 ? 1 : 0;
      c.stand = Math.abs(want - c.stand) < 0.004 ? want : c.stand + (want - c.stand) * Math.min(1, dt * 10);
      g.position.copy(c.shown);
      g.rotation.x = c.stand * (Math.PI / 2);
      if (!c.shown.equals(before) || c.stand !== b0) s.invalidate();
    });
  });
  return (
    <>
      {[["등록된 카드", "#1c7ed6"], ["모르는 카드", "#e8590c"]].map(([name, color], k) => (
        <group key={name} ref={refs[k]} position={homes[k]} {...drags[k]}>
          <Part id={`site-card${k}`} label={name} text={k === 0 ? "문을 열 수 있게 등록해 둔 카드예요. 리더기로 끌어다 대 보세요." : "등록하지 않은 카드예요. 대도 열리지 않아야 해요."} card={false} lift={false}>
            <Box size={[34, 1.6, 22]} at={[0, 0.8, 0]} mat={pbr(color, { rough: 0.3 })} />
            <Box size={[8, 0.5, 6]} at={[-9, 1.8, 0]} mat={pbr("#e8b93c", { rough: 0.3, metal: 0.95 })} cast={false} />
            <Box size={[14, 0.5, 3]} at={[6, 1.8, 5]} mat={pbr(k === 0 ? "#a5d8ff" : "#ffd8a8", { rough: 0.5 })} cast={false} />
            {k === 0 && <Box size={[4, 0.5, 4]} at={[10, 1.8, -5]} mat={pbr("#ffd43b", { rough: 0.5 })} cast={false} />}
            {/* 얇은 카드를 잡기 쉽게 (보이지 않는 칸) */}
            <mesh position={[0, 4, 0]}><boxGeometry args={[38, 9, 26]} /><meshBasicMaterial transparent opacity={0} depthWrite={false} /></mesh>
          </Part>
        </group>
      ))}
    </>
  );
}

/** 카드를 올려 둔 작은 탁자와 카드 둘. reader 는 카드를 댈 자리 */
function CardTable({ at, reader }: { at: V3; reader: V3 }) {
  const top = 40;
  return (
    <>
      <SideTable w={46} d={66} top={top} at={[at[0], at[1], at[2]]} wood="pine" />
      <Cards reader={reader} homes={[[at[0], top + 0.2, at[2] - 15], [at[0], top + 0.2, at[2] + 15]]} />
    </>
  );
}

function RfidBay() {
  const z = -40;
  return (
    <group>
      {/* 출입 기둥: 쇠 기둥 위에 리더기 */}
      <Blob at={[0, 0, z - 4]} r={22} rz={16} />
      <Box size={[30, 86, 14]} at={[0, 43, z - 7]} mat={pbr("#aeb4bc", { rough: 0.35, metal: 0.8 })} />
      <Box size={[34, 4, 18]} at={[0, 2, z - 7]} mat={M.iron()} />
      <Part id="site-reader" label="카드 리더기(RFID)" text="카드를 대면 카드 번호를 읽어요. 등록된 카드인지 코드가 확인해요.">
        <ReaderPanel at={[0, 64, z + 2]} />
      </Part>
      <CardTable at={[34, 0, 50]} reader={[0, 64, z + 6]} />
    </group>
  );
}

/* ── 움직이는 부품 ── */

const ledPin = (s: ViewerState) => deviceKind(s, "led")?.pin;
const LAMP = "#ffb454";

/** 골목 · 현관의 등: 쇠 기둥 끝에 매단 등. 켜지면 바닥에 빛이 고이고 빛줄기가 퍼진다 */
function StreetLamp() {
  const api = useViewerApi();
  const lamp = useLamp(LAMP);
  useFrame((_, raw) => { const s = api.getState(); lamp.apply(pinLevel(s, ledPin(s)), frameDt(raw), 52000); });
  const H = 150, X = 17;
  return (
    <group position={[-8, 0, 4]}>
      <Part id="site-led" label="LED 등" text="핀에 1 을 보내면 켜지고 0 을 보내면 꺼져요.">
        <Post h={H} r={2.5} />
        {/* 팔 · 갓 · 전구 */}
        <Box size={[X + 4, 2.6, 2.6]} at={[X / 2, H - 1, 0]} mat={M.iron()} />
        <Cyl r={11.5} r2={4} h={7} at={[X, H - 6, 0]} mat={M.iron()} seg={22} />
        <Cyl r={11.9} h={1.2} at={[X, H - 9.6, 0]} mat={M.iron()} seg={22} />
        <mesh position={[X, H - 10, 0]} rotation={[Math.PI, 0, 0]} scale={[1, 0.62, 1]} material={lamp.bulb}><sphereGeometry args={[8.4, 22, 10, 0, Math.PI * 2, 0, Math.PI / 2]} /></mesh>
      </Part>
      <sprite material={lamp.halo} position={[X, H - 13, 3]} scale={[70, 70, 1]} raycast={() => null} />
      <mesh position={[X, (H - 12) / 2, 0]} material={lamp.cone} raycast={() => null}><coneGeometry args={[62, H - 12, 28, 1, true]} /></mesh>
      <mesh position={[X, 0.4, 0]} rotation={[-Math.PI / 2, 0, 0]} material={lamp.pool} renderOrder={2} raycast={() => null}><planeGeometry args={[190, 190]} /></mesh>
      <pointLight ref={lamp.light} position={[X, H - 20, 2]} color={LAMP} intensity={0} distance={560} decay={2} />
    </group>
  );
}

/** 책상 위 스탠드: 굽은 목 끝의 갓 아래에서 책상을 비춘다 */
function DeskLamp() {
  const api = useViewerApi();
  const lamp = useLamp(LAMP);
  useFrame((_, raw) => { const s = api.getState(); lamp.apply(pinLevel(s, ledPin(s)), frameDt(raw), 9000); });
  const neck = useMemo(() => [new THREE.Vector3(0, 3, -10), new THREE.Vector3(0, 34, -16), new THREE.Vector3(1, 60, -8), new THREE.Vector3(4, 64, 6)], []);
  const head: V3 = [5, 58, 12];
  return (
    <group>
      <Part id="site-led" label="LED 등" text="핀에 1 을 보내면 켜지고 0 을 보내면 꺼져요.">
        <Blob at={[0, 0, -10]} r={19} />
        <Cyl r={14} r2={12} h={3.4} at={[0, 1.7, -10]} mat={M.iron()} seg={26} />
        <Tube points={neck} radius={1.5} mat={M.chrome()} />
        <group position={head} rotation={[0.45, 0, -0.1]}>
          <mesh material={pbr("#2f6f73", { rough: 0.35, metal: 0.3, side: THREE.DoubleSide })} castShadow><cylinderGeometry args={[4, 14, 13, 26, 1, true]} /></mesh>
          <Cyl r={4.2} h={3} at={[0, 7.4, 0]} mat={pbr("#2f6f73", { rough: 0.35, metal: 0.3 })} seg={16} />
          <mesh position={[0, -2, 0]} material={lamp.bulb}><sphereGeometry args={[5, 18, 14]} /></mesh>
        </group>
      </Part>
      <sprite material={lamp.halo} position={[head[0], head[1] - 6, head[2] + 4]} scale={[46, 46, 1]} raycast={() => null} />
      <mesh position={[head[0], (head[1] - 8) / 2, head[2] + 6]} material={lamp.cone} raycast={() => null}><coneGeometry args={[38, head[1] - 8, 26, 1, true]} /></mesh>
      <mesh position={[head[0], 0.4, head[2] + 8]} rotation={[-Math.PI / 2, 0, 0]} material={lamp.pool} renderOrder={2} raycast={() => null}><planeGeometry args={[120, 120]} /></mesh>
      <pointLight ref={lamp.light} position={[head[0], head[1] - 12, head[2] + 6]} color={LAMP} intensity={0} distance={330} decay={2} />
    </group>
  );
}

/** 고른 출력이 없을 때: 보드에 붙어 있는 파란 LED(2번) */
function BoardBay() {
  const api = useViewerApi();
  const lamp = useLamp("#3d9bff", "#d0ebff");
  useFrame((_, raw) => { const s = api.getState(); lamp.apply(pinLevel(s, 2), frameDt(raw), 900); });
  const top = 5;
  return (
    <Part id="site-board" label="보드의 파란 LED(2번)" text="보드에 처음부터 붙어 있는 LED 예요. 2번 핀에 1 을 보내면 켜져요.">
      <Blob at={[0, 0, 0]} r={32} rz={46} />
      {[-18, 18].map((x) => <Box key={x} size={[5, 4, 70]} at={[x, 2, 0]} mat={M.plastic("#22252a")} />)}
      <Box size={[46, 2.2, 74]} at={[0, top, 0]} mat={pbr("#1e2026", { rough: 0.5 })} />
      <Box size={[26, 5, 30]} at={[0, top + 3.4, -16]} mat={pbr("#c9ced6", { rough: 0.3, metal: 0.9 })} />
      <Box size={[12, 5, 9]} at={[0, top + 3.4, 34]} mat={pbr("#b6bcc5", { rough: 0.3, metal: 0.9 })} />
      {[-21, 21].map((x) => Array.from({ length: 9 }, (_, k) => <Box key={`${x}${k}`} size={[1.4, 3, 1.4]} at={[x, top + 2, -30 + k * 7.5]} mat={pbr("#e8b93c", { rough: 0.3, metal: 0.95 })} cast={false} />))}
      <Ball r={2.6} at={[12, top + 2.6, 14]} mat={lamp.bulb} />
      <sprite material={lamp.halo} position={[12, top + 6, 14]} scale={[34, 34, 1]} raycast={() => null} />
      <pointLight ref={lamp.light} position={[12, top + 12, 14]} color="#3d9bff" intensity={0} distance={150} decay={2} />
    </Part>
  );
}

/** 무드등: 뿌연 유리 공이 섞은 색으로 빛나고 주변을 그 색으로 물들인다 */
function MoodBay() {
  const api = useViewerApi();
  const lamp = useLamp("#ffffff", "#f1f3f5");
  useFrame((_, raw) => {
    const s = api.getState();
    const [r, g, b] = rgbOf(s);
    const lit = Math.max(r, g, b);
    if (lit > 0.02) lamp.setColor(r, g, b);
    lamp.apply(lit > 0.02 ? 1 : 0, frameDt(raw), 7000);
  });
  return (
    <Part id="site-rgb" label="RGB LED 등" text="빨강 · 초록 · 파랑 빛을 섞어 색을 만들어요.">
      <Blob at={[0, 0, 0]} r={22} />
      <Cyl r={13} r2={15} h={8} at={[0, 4, 0]} mat={surface("walnut", { rough: 0.55 })} seg={26} />
      <mesh position={[0, 23, 0]} material={lamp.bulb} castShadow><sphereGeometry args={[16, 28, 20]} /></mesh>
      <sprite material={lamp.halo} position={[0, 23, 6]} scale={[84, 84, 1]} raycast={() => null} />
      <mesh position={[0, 0.4, 0]} rotation={[-Math.PI / 2, 0, 0]} material={lamp.pool} renderOrder={2} raycast={() => null}><planeGeometry args={[130, 130]} /></mesh>
      <pointLight ref={lamp.light} position={[0, 30, 8]} intensity={0} distance={300} decay={2} />
    </Part>
  );
}

/** 소리가 퍼지는 고리: 울리는 동안 앞으로 나아가며 커지고 옅어진다. 고리의 +z 가 소리가 가는 쪽 */
function SoundRings({ on, size = 1, color = "#e03131" }: { on: (s: ViewerState) => boolean; size?: number; color?: string }) {
  const api = useViewerApi();
  const g = useRef<THREE.Group>(null);
  const st = useRef({ clock: 0, level: 0 });
  const mats = useMemo(() => [0, 1, 2].map(() => noOutline(new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }))), [color]);
  useEffect(() => () => mats.forEach((m) => m.dispose()), [mats]);
  useFrame((_, raw) => {
    const s = api.getState(), dt = frameDt(raw), c = st.current;
    const goal = on(s) ? 1 : 0, before = c.level;
    c.level = Math.abs(goal - before) < 0.004 ? goal : before + (goal - before) * Math.min(1, dt * 10);
    if (c.level > 0) c.clock += dt;
    g.current?.children.forEach((m, k) => {
      const ph = (c.clock * 1.5 + k / 3) % 1;
      m.visible = c.level > 0.01;
      m.position.z = ph * 30 * size;
      m.scale.setScalar((7 + ph * 22) * size);
      mats[k].opacity = (1 - ph) * 0.95 * c.level;
    });
    if (c.level > 0 || c.level !== before) s.invalidate();
  });
  return (
    <group ref={g}>
      {mats.map((m, k) => <mesh key={k} material={m} visible={false} raycast={() => null}><ringGeometry args={[0.86, 1, 44]} /></mesh>)}
    </group>
  );
}

/** 울리는 동안 가늘게 떠는 몸통 */
function Buzz({ children }: { children: ReactNode }) {
  const api = useViewerApi();
  const g = useRef<THREE.Group>(null);
  const clock = useRef(0);
  useFrame((_, raw) => {
    const on = buzzing(api.getState());
    clock.current += frameDt(raw);
    if (g.current) g.current.position.set(on ? Math.sin(clock.current * 140) * 0.32 : 0, on ? Math.cos(clock.current * 117) * 0.22 : 0, 0);
  });
  return <group ref={g}>{children}</group>;
}

const BUZZ_TEXT = "핀에 1 을 보내면 삐 소리가 나요. 위쪽 스피커 단추를 켜면 소리도 들려요.";

/** 골목 · 현관의 경보기: 기둥에 단 나팔 스피커 */
function PoleSiren() {
  const H = 104;
  return (
    <group position={[0, 0, -10]}>
      <Part id="site-buzzer" label="부저" text={BUZZ_TEXT}>
        <Post h={H} />
        <Box size={[10, 12, 10]} at={[0, H + 2, 0]} mat={M.iron()} />
        <Buzz>
          <group position={[0, H + 4, 6]} rotation={[0.16, 0.5, 0]}>
            <Cyl r={7} h={11} at={[0, 0, 2]} rot={[Math.PI / 2, 0, 0]} mat={pbr("#c92a2a", { rough: 0.35 })} seg={20} />
            <mesh position={[0, 0, 17]} rotation={[Math.PI / 2, 0, 0]} material={pbr("#e9ecef", { rough: 0.3, metal: 0.2, side: THREE.DoubleSide })} castShadow><cylinderGeometry args={[17, 5, 20, 30, 1, true]} /></mesh>
            <mesh position={[0, 0, 27]} material={pbr("#c92a2a", { rough: 0.35 })}><torusGeometry args={[17, 1.3, 8, 34]} /></mesh>
            <Cyl r={4} h={6} at={[0, 0, 12]} rot={[Math.PI / 2, 0, 0]} mat={pbr("#2b2f36", { rough: 0.5 })} seg={14} />
            <group position={[0, 0, 30]}><SoundRings on={buzzing} size={1.9} /></group>
          </group>
        </Buzz>
      </Part>
    </group>
  );
}

/** 책상 위 부저: 검은 원통. 소리 고리가 위로 퍼진다 */
function DeskBuzzer() {
  return (
    <Part id="site-buzzer" label="부저" text={BUZZ_TEXT}>
      <Blob at={[0, 0, 0]} r={22} rz={18} />
      <Box size={[34, 3, 26]} at={[0, 1.5, 0]} mat={pbr("#1c5fa8", { rough: 0.45 })} />
      <Buzz>
        <Cyl r={12} h={11} at={[0, 8.5, 0]} mat={pbr("#16181b", { rough: 0.38 })} seg={28} />
        <Cyl r={2.6} h={0.8} at={[0, 14.2, 0]} mat={pbr("#5c636b", { rough: 0.5 })} seg={12} />
      </Buzz>
      <group position={[0, 16, 0]} rotation={[-Math.PI / 2, 0, 0]}><SoundRings on={buzzing} /></group>
    </Part>
  );
}

let blurTex: THREE.CanvasTexture | null = null;
/** 빨리 도는 날개의 잔상: 중심에서 번지는 옅은 부채꼴 */
function blurTexture() {
  if (!blurTex) {
    blurTex = canvasTexture(128, 128, (g) => {
      g.clearRect(0, 0, 128, 128);
      for (let k = 0; k < 3; k++) {
        const a0 = (k * Math.PI * 2) / 3;
        for (let i = 0; i < 28; i++) {
          g.fillStyle = `rgba(255,255,255,${0.035 * (1 - i / 28)})`;
          g.beginPath(); g.moveTo(64, 64); g.arc(64, 64, 62, a0 - i * 0.045, a0 + 0.5); g.closePath(); g.fill();
        }
      }
      g.fillStyle = "rgba(255,255,255,0.16)"; g.beginPath(); g.arc(64, 64, 62, 0, Math.PI * 2); g.fill();
    });
  }
  return blurTex;
}

const RIBBONS = 3, RIB_N = 9, RIB_L = 30;

/**
 * 선풍기: 날개가 천천히 빨라지고 느려진다. 빠를수록 날개가 흐려지고 잔상 원판이 드러나며,
 * 망에 묶은 리본이 바람에 앞으로 날리며 펄럭인다. tall 이면 서 있는 선풍기(사람 크기)
 */
function FanBay({ tall }: { tall: boolean }) {
  const api = useViewerApi();
  const blades = useRef<THREE.Group>(null), disc = useRef<THREE.Mesh>(null);
  const st = useRef({ speed: 0, clock: 0 });
  const R = 27, hub = tall ? 96 : 52;
  const mats = useMemo(() => ({
    blade: pbrOwn("#8ecbff", { rough: 0.3, opacity: 0.999 }),
    blur: noOutline(new THREE.MeshBasicMaterial({ map: blurTexture(), color: "#bfe2ff", transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide })),
    ribbon: pbrOwn("#ff6b6b", { rough: 0.6, side: THREE.DoubleSide }),
  }), []);
  // 리본: 길이 방향으로 잘게 나눈 띠 (꼭짓점을 화면마다 옮긴다)
  const ribbons = useMemo(() => Array.from({ length: RIBBONS }, () => {
    const g = new THREE.PlaneGeometry(2.6, RIB_L, 1, RIB_N - 1);
    (g.attributes.position as THREE.BufferAttribute).setUsage(THREE.DynamicDrawUsage);
    return g;
  }), []);
  useEffect(() => () => { mats.blade.dispose(); mats.blur.dispose(); mats.ribbon.dispose(); ribbons.forEach((g) => g.dispose()); }, [mats, ribbons]);
  useFrame((_, raw) => {
    const s = api.getState(), dt = frameDt(raw), c = st.current;
    const d = deviceKind(s, "fan");
    const goal = d ? pinLevel(s, d.inP) - pinLevel(s, d.inM) : 0, before = c.speed;
    // 모터는 금방 돌지 않는다: 천천히 붙고 더 천천히 멎는다
    c.speed = Math.abs(goal - before) < 0.003 ? goal : before + (goal - before) * Math.min(1, dt * (Math.abs(goal) > Math.abs(before) ? 1.8 : 1.1));
    const v = Math.abs(c.speed);
    if (blades.current) blades.current.rotation.z -= c.speed * dt * 30;
    if (disc.current) disc.current.rotation.z -= c.speed * dt * 7;
    const blur = THREE.MathUtils.smoothstep(v, 0.2, 0.85);
    mats.blade.opacity = 1 - blur * 0.78;
    mats.blur.opacity = blur * 0.85;
    if (v > 0.002 || s.running) c.clock += dt;
    const t = c.clock;
    ribbons.forEach((g, k) => {
      const pos = g.attributes.position as THREE.BufferAttribute;
      // 쉴 때는 아래로 늘어지고, 바람이 세면 앞으로(+z) 눕는다
      const lift = v * 1.32, flutter = v * 3.4 + 0.12;
      for (let i = 0; i < RIB_N; i++) {
        const u = i / (RIB_N - 1), len = u * RIB_L;
        const w1 = Math.sin(t * 15 - u * 6.5 + k * 2.1) * flutter * u, w2 = Math.sin(t * 9.5 - u * 4 + k) * flutter * 0.7 * u;
        const y = -Math.cos(lift) * len + w1 * Math.sin(lift), z = Math.sin(lift) * len + w1 * Math.cos(lift) + 1.2;
        pos.setXYZ(i * 2, -1.3 + w2, y, z);
        pos.setXYZ(i * 2 + 1, 1.3 + w2, y, z);
      }
      pos.needsUpdate = true;
      g.computeVertexNormals();
    });
    if (v > 0.002 || c.speed !== before) s.invalidate();
  });
  const body = M.plastic("#f4f4f1"), wire = pbr("#aeb4bc", { rough: 0.3, metal: 0.9 });
  return (
    <group position={[0, 0, tall ? -6 : -10]} rotation={[0, 0.3, 0]}>
      <Part id="site-fan" label="팬 모터" text="한쪽 핀에 1, 다른 쪽에 0 을 보내면 날개가 돌아요. 둘 다 0 이면 멈춰요.">
        <Blob at={[0, 0, 0]} r={24} />
        <Cyl r={tall ? 20 : 18} r2={tall ? 17 : 15} h={4} at={[0, 2, 0]} mat={body} seg={30} />
        <Cyl r={tall ? 2.6 : 3.4} h={hub - 4} at={[0, (hub + 4) / 2, -5]} mat={tall ? M.chrome() : body} seg={14} />
        {/* 모터 통 · 뒤 망 · 앞 망 */}
        <Cyl r={9} h={16} at={[0, hub, -5]} rot={[Math.PI / 2, 0, 0]} mat={body} seg={22} />
        <group position={[0, hub, 0]}>
          {[-1, 9].map((z) => <mesh key={z} position={[0, 0, z]} material={wire}><torusGeometry args={[R, 0.9, 8, 44]} /></mesh>)}
          <mesh position={[0, 0, 4]} rotation={[Math.PI / 2, 0, 0]} material={wire}><cylinderGeometry args={[R + 0.6, R + 0.6, 2.4, 44, 1, true]} /></mesh>
          {Array.from({ length: 10 }, (_, k) => <mesh key={k} position={[0, 0, 9.4]} rotation={[0, 0, (k * Math.PI) / 10]} material={wire}><boxGeometry args={[R * 2, 0.6, 0.6]} /></mesh>)}
          <Cyl r={5} h={1.6} at={[0, 0, 10]} rot={[Math.PI / 2, 0, 0]} mat={pbr("#4dabf7", { rough: 0.35 })} seg={18} />
          <group ref={blades} position={[0, 0, 4]}>
            {[0, 1, 2].map((k) => (
              <group key={k} rotation={[0, 0, (k * 2 * Math.PI) / 3]}>
                <mesh position={[3, 13.5, 0]} rotation={[0, 0.42, -0.3]} scale={[0.56, 1, 0.07]} material={mats.blade} castShadow><sphereGeometry args={[11.5, 18, 10]} /></mesh>
              </group>
            ))}
            <Cyl r={4.4} h={5} at={[0, 0, 0]} rot={[Math.PI / 2, 0, 0]} mat={body} seg={16} />
          </group>
          <mesh ref={disc} position={[0, 0, 4.4]} material={mats.blur} raycast={() => null}><circleGeometry args={[R - 2.5, 40]} /></mesh>
          {ribbons.map((g, k) => {
            const a = (k - 1) * 0.62;
            return <mesh key={k} geometry={g} position={[Math.sin(a) * (R - 1), Math.cos(a) * (R - 1) - (k === 1 ? 0 : 0), 10]} material={mats.ribbon} castShadow frustumCulled={false} raycast={() => null} />;
          })}
        </group>
      </Part>
    </group>
  );
}

/** OLED 안내 화면: 책상에서는 작은 받침에 기울여 세우고, 현관에서는 벽에 걸고, 골목에서는 기둥에 단다 */
function ScreenBay({ setting }: { setting: Setting }) {
  if (setting === "entrance") {
    const z = SET.entrance.wallZ;
    return (
      <group position={[0, 108, z]}>
        <Box size={[72, 44, 5]} at={[0, 0, 2.5]} mat={pbr("#2a2e35", { rough: 0.4, metal: 0.5 })} />
        <Box size={[78, 3, 12]} at={[0, 24, 6]} mat={M.iron()} />
        <LiveOled w={60} h={30} at={[0, 0, 7.2]} />
      </group>
    );
  }
  if (setting === "street") {
    return (
      <group position={[0, 0, -20]}>
        <Post h={76} />
        <group position={[0, 96, 3]} rotation={[-0.12, 0, 0]}>
          <Box size={[70, 42, 5]} at={[0, 0, -2.5]} mat={pbr("#2a2e35", { rough: 0.4, metal: 0.5 })} />
          <LiveOled w={58} h={29} at={[0, 0, 2.2]} />
        </group>
      </group>
    );
  }
  return (
    <group position={[0, 0, -6]}>
      <Blob at={[0, 0, 0]} r={34} rz={16} />
      <Box size={[50, 4, 22]} at={[0, 2, 0]} mat={surface("walnut", { rough: 0.6 })} />
      <group position={[0, 24, 0]} rotation={[-0.22, 0, 0]}><LiveOled w={62} h={31} at={[0, 0, 0]} /></group>
    </group>
  );
}

/**
 * 현관문: 서보 각도를 따라 열린다 (0도 닫힘 → 180도 활짝). 무게가 있는 문처럼 천천히 출발해 미끄러지듯 멎는다.
 * 초음파 · 카드 리더기를 골랐으면 문에 단다
 */
function DoorBay({ sonar, reader }: { sonar: boolean; reader: boolean }) {
  const api = useViewerApi();
  const door = useRef<THREE.Group>(null), levers = useRef<(THREE.Group | null)[]>([]);
  const st = useRef({ pos: 0, vel: 0 });
  useFrame((_, raw) => {
    const s = api.getState(), dt = frameDt(raw), c = st.current;
    // 멈춰 있을 때는 닫힌 모습
    const goal = simOut(s) ? (servoAngle(s, 0) / 180) * 1.5 : 0;
    const still = Math.abs(goal - c.pos) < 5e-4 && Math.abs(c.vel) < 5e-4;
    if (still) { c.pos = goal; c.vel = 0; }
    else {
      // 용수철 + 감쇠 (살짝 덜 감쇠해 끝에서 아주 조금 넘었다 돌아온다)
      for (let i = 0; i < 2; i++) { c.vel += ((goal - c.pos) * 40 - c.vel * 10.5) * (dt / 2); c.pos += c.vel * (dt / 2); }
      s.invalidate();
    }
    if (door.current) door.current.rotation.y = c.pos;
    // 문이 움직이는 동안 손잡이가 눌린다
    const press = Math.min(0.55, Math.abs(c.vel) * 0.5);
    levers.current.forEach((l) => { if (l) l.rotation.z = -press; });
  });
  const wallZ = SET.entrance.wallZ, T = 10, ow = DOOR.w, oh = DOOR.h, lw = ow - 6, lh = oh - 4;
  const white = surface("painted", { rough: 0.45, bump: 0.3 }), oak = surface("oak", { rough: 0.5, bump: 0.5 }), oakDark = surface("oak", { rough: 0.5, color: "#d9c4ad", bump: 0.5 });
  const lever = (side: 1 | -1, k: number) => (
    <group position={[lw - 9, 78, side * 3]}>
      <Cyl r={3} h={1.4} at={[0, 0, 0]} rot={[Math.PI / 2, 0, 0]} mat={M.chrome()} seg={16} />
      <group ref={(g) => { levers.current[k] = g; }}>
        <Cyl r={1.3} h={4} at={[0, 0, side * 2]} rot={[Math.PI / 2, 0, 0]} mat={M.chrome()} seg={10} />
        <Box size={[13, 2.4, 2.2]} at={[-5, 0, side * 4]} mat={M.chrome()} />
      </group>
    </group>
  );
  return (
    <group position={[DOOR_DX, 0, 0]}>
      {/* 문틀 · 문지방 · 차양 */}
      {[-1, 1].map((k) => <Box key={k} size={[5, oh, T + 4]} at={[k * (ow / 2 - 1), oh / 2, wallZ - T / 2]} mat={white} />)}
      <Box size={[ow + 4, 5, T + 4]} at={[0, oh - 1, wallZ - T / 2]} mat={white} />
      <Box size={[ow + 12, 2.4, T + 12]} at={[0, 1.2, wallZ - T / 2 + 2]} mat={surface("concrete", { rough: 0.85, color: "#d8d3ca" })} />
      <Box size={[ow + 50, 4, 26]} at={[0, oh + 42, wallZ + 12]} mat={pbr("#4d5661", { rough: 0.5, metal: 0.4 })} />
      {[-1, 1].map((k) => <Box key={k} size={[2.4, 2.4, 30]} at={[k * (ow / 2 + 18), oh + 33, wallZ + 9]} rot={[0.62, 0, 0]} mat={M.iron()} />)}
      {/* 현관 매트 · 화분 */}
      <Box size={[58, 1.8, 36]} at={[0, 0.9, wallZ + 26]} mat={surface("coir", { rough: 1, bump: 1.4 })} cast={false} />
      <Topiary at={[-ow / 2 - 26, 0, wallZ + 18]} />
      <Part id="site-door" label="문(서보 모터)" text="서보 모터가 180도로 돌면 문이 열리고, 0도로 돌면 닫혀요.">
        <group ref={door} position={[-ow / 2 + 3, 2.4, wallZ - T / 2]}>
          {/* 아래 널 · 양옆 세로대 · 위 가로대 · 유리 · 살 */}
          <Box size={[lw, 86, 4.4]} at={[lw / 2, 43, 0]} mat={oak} />
          {[5, lw - 5].map((x) => <Box key={x} size={[10, lh - 86, 4.4]} at={[x, 86 + (lh - 86) / 2, 0]} mat={oak} />)}
          <Box size={[lw - 20, 10, 4.4]} at={[lw / 2, lh - 5, 0]} mat={oak} />
          <mesh position={[lw / 2, 86 + (lh - 96) / 2, 0]} material={M.glass()} raycast={() => null}><boxGeometry args={[lw - 20, lh - 96, 1]} /></mesh>
          <Box size={[2, lh - 96, 2.4]} at={[lw / 2, 86 + (lh - 96) / 2, 0]} mat={oak} cast={false} />
          <Box size={[lw - 20, 2, 2.4]} at={[lw / 2, 86 + (lh - 96) * 0.5, 0]} mat={oak} cast={false} />
          {/* 돋을새김 널 둘 · 발판 쇠 */}
          {[lw * 0.27, lw * 0.73].map((x) => <Box key={x} size={[lw * 0.34, 52, 5.6]} at={[x, 52, 0]} mat={oakDark} cast={false} />)}
          <Box size={[lw - 8, 13, 5.2]} at={[lw / 2, 9, 0]} mat={surface("steel", { rough: 0.32, metal: 0.9 })} cast={false} />
          {lever(1, 0)}{lever(-1, 1)}
          {[22, 80, 138].map((y) => <Cyl key={y} r={1.5} h={9} at={[-0.6, y, 0]} mat={M.chrome()} seg={10} />)}
        </group>
      </Part>
      {sonar && (
        <>
          <Part id="site-sonar" label="초음파 센서" text="문 위에서 앞에 있는 것까지의 거리를 재요.">
            <SonarHead at={[0, oh + 17, wallZ + 3]} />
          </Part>
          <group position={[-4, 0, 0]}><Approacher sensorZ={wallZ + 12} /></group>
        </>
      )}
      {reader && (
        <>
          <Part id="site-reader" label="카드 리더기(RFID)" text="카드를 대면 카드 번호를 읽어요. 등록된 카드인지 코드가 확인해요.">
            <ReaderPanel at={[ow / 2 + 22, 100, wallZ + 2.4]} />
          </Part>
          <CardTable at={[ow / 2 + 30, 0, 48]} reader={[ow / 2 + 22, 100, wallZ + 6.5]} />
        </>
      )}
    </group>
  );
}

/** 하늘이 없는 자리(현관)의 화분 옆 해: 누르고 있으면 흙이 마른다 */
function DrySun() {
  const api = useViewerApi();
  const held = useRef(false);
  const glow = useMemo(() => pbrOwn("#ffe066", { rough: 0.5, emissive: "#ffd43b", glow: 0.6 }), []);
  useEffect(() => () => glow.dispose(), [glow]);
  const rays = useRef<THREE.Group>(null);
  const set = (on: boolean) => (e?: ThreeEvent<PointerEvent>) => { e?.stopPropagation(); held.current = on; api.getState().invalidate(); };
  useFrame((_, raw) => {
    const s = api.getState(), dt = frameDt(raw);
    glow.emissiveIntensity = held.current ? 2.2 : 0.6;
    if (!held.current) return;
    if (rays.current) rays.current.rotation.z += dt * 2;
    if (s.sim) s.sim.inputs.soil = Math.max(0, s.sim.inputs.soil - dt * 0.12);
    s.invalidate();
  });
  return (
    <group position={[-70, 210, -40]}>
      <Part id="site-sun" label="햇볕" text="누르고 있으면 햇볕이 쨍쨍 내리쬐어 흙이 빨리 말라요." card={false} lift={false} glow={false}>
        <group onPointerDown={set(true)} onPointerUp={set(false)} onPointerLeave={set(false)}>
          <Ball r={14} at={[0, 0, 0]} mat={glow} />
          <group ref={rays}>
            {Array.from({ length: 8 }, (_, k) => <Box key={k} size={[3.4, 8, 2]} at={[Math.cos((k * Math.PI) / 4) * 21, Math.sin((k * Math.PI) / 4) * 21, 0]} rot={[0, 0, (k * Math.PI) / 4 - Math.PI / 2]} mat={glow} cast={false} />)}
          </group>
        </group>
      </Part>
    </group>
  );
}
