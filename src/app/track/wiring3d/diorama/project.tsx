import { useEffect, useMemo, useRef, type ReactNode } from "react";
import { useFrame, type ThreeEvent } from "@react-three/fiber";
import * as THREE from "three";
import { parseProjectId, type Recipe } from "@/track/projects/recipe";
import { PersonFigure } from "../figures";
import { Ball, Box, Cyl, Part } from "../kit";
import { glowTexture, noOutline, toon, toonOwn } from "../materials";
import { useViewerApi, type ViewerState } from "../store";
import { buzzing, deviceKind, ease, pinLevel, rgbOf, servoAngle, simOut } from "./common";
import { CardPair, Clap, CoverToggle, KnobDial, Lighter, partOf, PressPad, Slider, TiltToggle, Walker } from "./controls";
import { PlantBench, plantBenchWidth } from "./garden";
import { LiveOled, Paving, Sign } from "./pieces";

/*
 * 자율 프로젝트의 현장 모형: 고른 부품마다 「칸」 하나씩을 한 줄로 놓는다 (알아채는 부품 → 움직이는 부품).
 *   - 알아채는 부품은 학생이 만진다: 사람을 끌어 오기 · 카드 대기 · 손으로 가리기 · 해 누르기 · 버튼 누르기 …
 *   - 움직이는 부품은 시뮬레이션 출력(서보 각도 · 핀 · OLED)을 따른다: 문이 열리고, 등이 켜지고, 펌프가 물을 준다
 * 몇 가지는 한 칸에 모은다 (실제로 한 물건이라): 서보(문) + 초음파 = 자동문, 서보(문) + 카드 = 출입문,
 * 흙 · 물통 · 릴레이(펌프) = 화분.
 */

type V3 = [number, number, number];
/** 바닥 판(Paving) 윗면 */
const FLOOR = 6;
const GAP = 14, MARGIN = 26, DEPTH = 230;

type Bay = { key: string; w: number; name: string };

/** 그 프로젝트의 칸들 (왼쪽부터) */
export function projectBays(r: Recipe): Bay[] {
  const ids = new Set([...r.inputs, ...r.outputs].map((m) => m.id));
  const door = ids.has("servo");
  const plant = ids.has("soil") || ids.has("water") || ids.has("relay");
  const out: Bay[] = [];
  const plantBay = (): Bay => ({ key: "plant", w: plantBenchWidth(ids.has("water") || ids.has("relay")), name: ids.has("relay") ? "화분 · 물통 · 펌프" : ids.has("water") && !ids.has("soil") ? "물통(수위 센서)" : "화분" });
  let plantDone = false;
  for (const m of [...r.inputs, ...r.outputs]) {
    if (m.id === "soil" || m.id === "water" || m.id === "relay") {
      if (plant && !plantDone) { out.push(plantBay()); plantDone = true; }
      continue;
    }
    // 문에 달리는 센서는 문 칸에서 함께 그린다
    if (door && (m.id === "ultrasonic" || m.id === "rfid")) continue;
    out.push({ key: m.id, w: WIDTH[m.id] ?? 80, name: m.id === "servo" ? "문(서보 모터)" : m.name });
  }
  return out;
}

const WIDTH: Record<string, number> = {
  ultrasonic: 110, light: 80, dht: 90, pir: 130, sound: 84, flame: 84, tilt: 90, obstacle: 84, button: 74, touch: 74, knob: 74, rfid: 120,
  led: 74, boardled: 90, rgb: 74, buzzer: 84, servo: 150, fan: 90, oled: 96,
};

export function projectRoom(r: Recipe): { w: number; d: number } {
  const bays = projectBays(r);
  const w = bays.reduce((sum, b) => sum + b.w, 0) + GAP * (bays.length - 1) + MARGIN * 2;
  return { w: Math.max(240, w), d: DEPTH };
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

export function ProjectSite({ chapterId }: { chapterId: string }) {
  const recipe = useMemo(() => parseProjectId(chapterId), [chapterId]);
  const bays = useMemo(() => (recipe ? projectBays(recipe) : []), [recipe]);
  if (!recipe) return null;
  const room = projectRoom(recipe);
  const ids = new Set([...recipe.inputs, ...recipe.outputs].map((m) => m.id));
  const total = bays.reduce((sum, b) => sum + b.w, 0) + GAP * (bays.length - 1);
  let x = -total / 2;
  return (
    <group>
      <Paving w={room.w} d={room.d} />
      {bays.map((b) => {
        const cx = x + b.w / 2;
        x += b.w + GAP;
        return (
          <group key={b.key} position={[cx, 0, 0]}>
            {bayView(b.key, ids)}
            <NamePlate w={Math.min(b.w - 8, 110)} text={b.name} />
          </group>
        );
      })}
    </group>
  );
}

function bayView(key: string, ids: ReadonlySet<string>): ReactNode {
  switch (key) {
    case "plant": return <group position={[0, FLOOR - 2, 0]}><PlantBench soil={ids.has("soil")} level={ids.has("water")} pump={ids.has("relay")} /></group>;
    case "ultrasonic": return <SonarBay />;
    case "light": return <><Pedestal h={34} /><CoverToggle at={[0, FLOOR + 34, 0]} label="빛 센서" /></>;
    case "dht": return <ThermoBay />;
    case "pir": return <PirBay />;
    case "sound": return <><SensorStand color="#e8590c"><Cyl r={5} h={5} at={[0, 0, 4]} rot={[Math.PI / 2, 0, 0]} mat={toon("#343a40")} seg={16} /></SensorStand><Clap at={[0, FLOOR, 30]} /></>;
    case "flame": return <><SensorStand color="#c92a2a"><Cyl r={2.6} h={9} at={[0, 0, 6]} rot={[Math.PI / 2, 0, 0]} mat={toon("#212529")} seg={12} /></SensorStand><Lighter at={[0, FLOOR, 30]} /></>;
    case "tilt": return <TiltBay />;
    case "obstacle": return <ObstacleBay />;
    case "button": return <><Pedestal h={28} /><PressPad at={[0, FLOOR + 28, 0]} label="버튼" /></>;
    case "touch": return <><Pedestal h={28} /><PressPad kind="touch" flat color="#d4a72c" at={[0, FLOOR + 28, 0]} label="터치 핀" /></>;
    case "knob": return <><Pedestal h={28} /><KnobDial at={[0, FLOOR + 28, 0]} /></>;
    case "rfid": return <RfidBay />;
    case "led": return <LampBay />;
    case "boardled": return <BoardBay />;
    case "rgb": return <MoodBay />;
    case "buzzer": return <SirenBay />;
    case "servo": return <DoorBay sonar={ids.has("ultrasonic")} reader={ids.has("rfid")} />;
    case "fan": return <FanBay />;
    case "oled": return <><Pedestal h={26} w={48} d={22} /><LiveOled w={56} h={28} at={[0, FLOOR + 26 + 18, 0]} /></>;
    default: return null;
  }
}

/* ── 함께 쓰는 조각 ── */

/** 칸 앞의 이름표 (바닥에 세운 작은 판) */
function NamePlate({ w, text }: { w: number; text: string }) {
  return (
    <group position={[0, FLOOR, DEPTH / 2 - 12]}>
      <Box size={[w + 4, 19, 2]} at={[0, 9.5, -1.2]} mat={toon("#ffffff")} cast={false} />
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

function Pedestal({ h, w = 36, d = 36, at = [0, 0, 0] }: { h: number; w?: number; d?: number; at?: V3 }) {
  return <Box size={[w, h, d]} at={[at[0], FLOOR + h / 2, at[2]]} mat={toon("#e9e4da")} />;
}

/** 뒤쪽 받침대 위에 세운 센서 모듈 (앞이 +z). children 은 판 앞면의 부품 */
function SensorStand({ color, children }: { color: string; children?: ReactNode }) {
  return (
    <group position={[0, 0, -34]}>
      <Pedestal h={30} w={30} d={24} />
      <group position={[0, FLOOR + 30 + 13, 0]}>
        <Box size={[20, 26, 3]} at={[0, 0, 0]} mat={toon(color)} />
        <group position={[0, 2, 1.5]}>{children}</group>
      </group>
    </group>
  );
}

/** 초음파 센서 머리 (앞이 +z) */
function SonarHead({ at }: { at: V3 }) {
  return (
    <group position={at}>
      <Box size={[44, 18, 6]} at={[0, 0, 0]} mat={toon("#2b8a3e")} />
      {[-11, 11].map((x) => (
        <group key={x}>
          <Cyl r={7} h={7} at={[x, 0, 6]} rot={[Math.PI / 2, 0, 0]} mat={toon("#d9dde3")} seg={18} />
          <Cyl r={4} h={1} at={[x, 0, 9.8]} rot={[Math.PI / 2, 0, 0]} mat={toon("#495057", { outline: false })} seg={14} />
        </group>
      ))}
    </group>
  );
}

/** 센서 앞으로 걸어오는 사람 (끌어서 거리를 바꾼다). sensorZ 는 센서 앞면 */
function Approacher({ sensorZ, start = 58 }: { sensorZ: number; start?: number }) {
  return (
    <group position={[0, FLOOR, 0]}>
      <Slider sensor={sensorZ} start={start} min={sensorZ + 8} max={96} label="사람" text="센서 쪽으로 끌어 보세요. 거리가 기준보다 가까워지면 알아채요." tagY={132}>
        <group rotation={[0, Math.PI, 0]}><PersonFigure /></group>
      </Slider>
    </group>
  );
}

/** 카드 리더기 판 (앞이 +z) */
function ReaderPanel({ at }: { at: V3 }) {
  return (
    <group position={at}>
      <Box size={[20, 26, 4]} at={[0, 0, 0]} mat={toon("#111827")} />
      <Sign w={16} h={16} at={[0, 3, 2.2]} px={128} paint={(g, cw, ch) => {
        g.fillStyle = "#111827"; g.fillRect(0, 0, cw, ch);
        g.strokeStyle = "#74c0fc"; g.lineWidth = 6;
        for (const r of [14, 28, 42]) { g.beginPath(); g.arc(cw * 0.3, ch * 0.7, r, -Math.PI / 2, 0); g.stroke(); }
      }} />
      <Box size={[14, 3, 1]} at={[0, -9, 2.2]} mat={toon("#2f9e44", { outline: false })} cast={false} />
    </group>
  );
}

/** 값이 바뀔 때만 다시 그리는 작은 글자 판 */
function useTag(w = 200, h = 64) {
  const tag = useMemo(() => {
    const cv = document.createElement("canvas");
    cv.width = w; cv.height = h;
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    return { cv, tex, mat: noOutline(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false })), text: "" };
  }, [w, h]);
  useEffect(() => () => { tag.tex.dispose(); tag.mat.dispose(); }, [tag]);
  const draw = (text: string, ink = "#0f2239") => {
    if (tag.text === text + ink) return;
    tag.text = text + ink;
    const c = tag.cv.getContext("2d");
    if (!c) return;
    const { width: cw, height: ch } = tag.cv;
    c.clearRect(0, 0, cw, ch);
    c.fillStyle = "#ffffff"; c.strokeStyle = "rgba(15,34,57,0.75)"; c.lineWidth = 4;
    c.beginPath(); c.roundRect(4, 4, cw - 8, ch - 8, 14); c.fill(); c.stroke();
    c.fillStyle = ink; c.font = `700 ${Math.round(ch * 0.46)}px system-ui, sans-serif`; c.textAlign = "center"; c.textBaseline = "middle";
    c.fillText(text, cw / 2, ch / 2 + 1);
    tag.tex.needsUpdate = true;
  };
  return { mat: tag.mat, draw };
}

/** 켜지면 빛나는 재질과 둘레 빛 */
function useGlow(color: string, emissive: string) {
  const mat = useMemo(() => toonOwn({ color, emissive, emissiveIntensity: 0 }), [color, emissive]);
  const halo = useMemo(() => noOutline(new THREE.SpriteMaterial({ map: glowTexture(), color: emissive, transparent: true, depthWrite: false, opacity: 0 })), [emissive]);
  useEffect(() => () => { mat.dispose(); halo.dispose(); }, [mat, halo]);
  return { mat, halo };
}

/* ── 알아채는 부품 ── */

function SonarBay() {
  const z = -62;
  return (
    <group>
      <Box size={[8, 74, 8]} at={[0, FLOOR + 37, z - 6]} mat={toon("#868e96")} />
      <Part id="site-sonar" label="초음파 센서" text="소리를 쏘고 돌아오는 시간으로 앞에 있는 것까지의 거리를 재요.">
        <SonarHead at={[0, FLOOR + 78, z]} />
      </Part>
      <Approacher sensorZ={z + 10} />
    </group>
  );
}

function ThermoBay() {
  const api = useViewerApi();
  const column = useRef<THREE.Mesh>(null);
  const shown = useRef(24);
  const tag = useTag();
  const click = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (e.delta > 4) return;
    const s = api.getState();
    if (s.sim) s.sim.inputs.temp = s.sim.inputs.temp >= 28 ? 24 : 32;
    s.invalidate();
  };
  useFrame((_, dt) => {
    const s = api.getState();
    const goal = s.sim?.inputs.temp ?? 24;
    const before = shown.current;
    shown.current = ease(shown.current, goal, dt, 4);
    const h = Math.max(2, (shown.current / 45) * 54);
    if (column.current) { column.current.scale.y = h; column.current.position.y = FLOOR + 18 + h / 2; }
    tag.draw(`${goal} °C`, goal >= 28 ? "#c2410c" : "#1864ab");
    if (Math.abs(shown.current - before) > 1e-3) s.invalidate();
  });
  return (
    <group>
      <Part id="site-thermo" label="방 온도" text="누르면 방이 더워져요(32도). 다시 누르면 시원해져요(24도). 위쪽 온도 막대로도 바꿀 수 있어요." card={false} lift={false}>
        <group onClick={click}>
          <Cyl r={13} h={4} at={[-10, FLOOR + 2, 0]} mat={toon("#ced4da")} seg={20} />
          <Box size={[14, 72, 5]} at={[-10, FLOOR + 42, 0]} mat={toon("#ffffff")} />
          <Ball r={7} at={[-10, FLOOR + 14, 2]} mat={toon("#e03131")} />
          <mesh ref={column} position={[-10, FLOOR + 30, 2.8]} material={toon("#e03131", { outline: false })}><boxGeometry args={[4, 1, 1.2]} /></mesh>
        </group>
      </Part>
      <Part id="site-dht" label="온습도 센서(DHT11)" text="방의 온도와 습도를 재요. 2초에 한 번만 잴 수 있어요.">
        <Pedestal h={22} w={22} d={18} at={[24, 0, 0]} />
        <Box size={[16, 20, 8]} at={[24, FLOOR + 32, 0]} mat={toon("#74c0fc")} />
        <Box size={[20, 6, 3]} at={[24, FLOOR + 23, 0]} mat={toon("#1971c2")} />
      </Part>
      <sprite material={tag.mat} position={[-10, FLOOR + 96, 0]} scale={[56, 18, 1]} renderOrder={7} raycast={() => null} />
    </group>
  );
}

function PirBay() {
  return (
    <group>
      <Box size={[8, 62, 8]} at={[0, FLOOR + 31, -70]} mat={toon("#868e96")} />
      <Part id="site-pir" label="사람 감지 센서(PIR)" text="따뜻한 것(사람)이 움직이면 1 을 내보내요.">
        <Box size={[20, 20, 6]} at={[0, FLOOR + 66, -66]} mat={toon("#2f9e44")} />
        <Ball r={8} at={[0, FLOOR + 66, -62]} mat={toon("#f8f9fa")} />
      </Part>
      <Walker center={[0, 0, -18]} R={40} start={[44, 0, 62]}>
        <group position={[0, FLOOR, 0]} rotation={[0, Math.PI, 0]}><PersonFigure shirt="#f08c00" bag={false} /></group>
      </Walker>
    </group>
  );
}

function TiltBay() {
  return (
    <TiltToggle label="상자(기울기 스위치)">
      <Box size={[40, 32, 32]} at={[0, FLOOR + 16, 0]} mat={toon("#d9a066")} />
      <Box size={[40.6, 5, 6]} at={[0, FLOOR + 22, 0]} mat={toon("#b9814a", { outline: false })} cast={false} />
      <Cyl r={3.4} h={11} at={[0, FLOOR + 38, 0]} mat={toon("#343a40")} seg={12} />
    </TiltToggle>
  );
}

function ObstacleBay() {
  const api = useViewerApi();
  const thing = useRef<THREE.Group>(null);
  const click = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (e.delta > 4) return;
    const s = api.getState();
    const p = partOf(s, "obstacle");
    if (s.sim && p !== undefined) s.sim.inputs.obstacle[p] = !s.sim.inputs.obstacle[p];
    s.invalidate();
  };
  useFrame(() => {
    const s = api.getState();
    const p = partOf(s, "obstacle");
    if (thing.current) thing.current.visible = Boolean(p !== undefined && s.sim?.inputs.obstacle[p]);
  });
  return (
    <Part id="site-obstacle" label="장애물 감지 센서" text="누르면 센서 앞에 물건을 놓아요. 다시 누르면 치워요." card={false} lift={false}>
      <group onClick={click}>
        <SensorStand color="#1864ab">
          {[-5, 5].map((x, k) => <Cyl key={x} r={2.4} h={8} at={[x, 4, 5]} rot={[Math.PI / 2, 0, 0]} mat={toon(k ? "#212529" : "#e7f5ff")} seg={12} />)}
        </SensorStand>
        {/* 물건을 놓는 자리 */}
        <Box size={[30, 0.8, 24]} at={[0, FLOOR + 0.4, 6]} mat={toon("#cfc7b8", { outline: false })} cast={false} />
      </group>
      <group ref={thing} visible={false}>
        <Box size={[26, 30, 20]} at={[0, FLOOR + 15, 6]} mat={toon("#f59f00")} />
      </group>
    </Part>
  );
}

function RfidBay() {
  return (
    <group>
      <Box size={[34, 74, 14]} at={[0, FLOOR + 37, -42]} mat={toon("#adb5bd")} />
      <Part id="site-reader" label="카드 리더기(RFID)" text="카드를 대면 카드 번호를 읽어요. 등록된 카드인지 코드가 확인해요.">
        <ReaderPanel at={[0, FLOOR + 54, -33]} />
      </Part>
      <CardPair reader={[0, FLOOR + 54, -29]} homes={[[-22, FLOOR + 1, 44], [22, FLOOR + 1, 44]]} />
    </group>
  );
}

/* ── 움직이는 부품 ── */

const ledPin = (s: ViewerState) => deviceKind(s, "led")?.pin;

function LampBay() {
  const api = useViewerApi();
  const { mat, halo } = useGlow("#ffc9c9", "#ff2d2d");
  useFrame(() => {
    const s = api.getState();
    const on = pinLevel(s, ledPin(s));
    mat.emissiveIntensity = on * 2.2;
    halo.opacity = on * 0.9;
  });
  return (
    <Part id="site-led" label="LED 등" text="핀에 1 을 보내면 켜지고 0 을 보내면 꺼져요.">
      <Cyl r={11} h={4} at={[0, FLOOR + 2, 0]} mat={toon("#495057")} seg={20} />
      <Cyl r={2.6} h={78} at={[0, FLOOR + 41, 0]} mat={toon("#495057")} seg={12} />
      <Ball r={10} at={[0, FLOOR + 88, 0]} mat={mat} />
      <sprite material={halo} position={[0, FLOOR + 88, 4]} scale={[64, 64, 1]} raycast={() => null} />
    </Part>
  );
}

/** 고른 출력이 없을 때: 보드에 붙어 있는 파란 LED(2번) */
function BoardBay() {
  const api = useViewerApi();
  const { mat, halo } = useGlow("#d0ebff", "#1c7ed6");
  useFrame(() => {
    const s = api.getState();
    const on = pinLevel(s, 2);
    mat.emissiveIntensity = on * 2.6;
    halo.opacity = on * 0.9;
  });
  const top = FLOOR + 22;
  return (
    <Part id="site-board" label="보드의 파란 LED(2번)" text="보드에 처음부터 붙어 있는 LED 예요. 2번 핀에 1 을 보내면 켜져요.">
      <Pedestal h={20} w={56} d={84} />
      <Box size={[44, 3, 72]} at={[0, top, 0]} mat={toon("#212529")} />
      <Box size={[26, 5, 30]} at={[0, top + 4, -14]} mat={toon("#ced4da", { metal: 0.7, rough: 0.35 })} />
      <Box size={[12, 5, 9]} at={[0, top + 4, 33]} mat={toon("#adb5bd", { metal: 0.7, rough: 0.35 })} />
      <Ball r={2.8} at={[12, top + 3, 14]} mat={mat} />
      <sprite material={halo} position={[12, top + 6, 14]} scale={[34, 34, 1]} raycast={() => null} />
    </Part>
  );
}

function MoodBay() {
  const api = useViewerApi();
  const { mat, halo } = useGlow("#e9ecef", "#ffffff");
  useFrame(() => {
    const s = api.getState();
    const [r, g, b] = rgbOf(s);
    const lit = Math.max(r, g, b);
    if (lit > 0.02) {
      mat.color.setRGB(r, g, b); mat.emissive.setRGB(r, g, b);
      halo.color.setRGB(r, g, b);
    } else {
      mat.color.set("#e9ecef");
    }
    mat.emissiveIntensity = lit > 0.02 ? 1.8 : 0;
    halo.opacity = lit > 0.02 ? 0.85 : 0;
  });
  return (
    <Part id="site-rgb" label="RGB LED 등" text="빨강 · 초록 · 파랑 빛을 섞어 색을 만들어요.">
      <Pedestal h={22} w={30} d={30} />
      <Ball r={15} at={[0, FLOOR + 36, 0]} mat={mat} />
      <sprite material={halo} position={[0, FLOOR + 36, 6]} scale={[80, 80, 1]} raycast={() => null} />
    </Part>
  );
}

function SirenBay() {
  const api = useViewerApi();
  const rings = useRef<THREE.Group>(null);
  const clock = useRef(0);
  const ring = useMemo(() => noOutline(new THREE.MeshBasicMaterial({ color: "#e03131", transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide })), []);
  useEffect(() => () => ring.dispose(), [ring]);
  useFrame((_, dt) => {
    const s = api.getState();
    const on = buzzing(s);
    clock.current += dt;
    rings.current?.children.forEach((m, k) => {
      const ph = (clock.current * 1.6 + k / 3) % 1;
      m.visible = on;
      m.scale.setScalar(12 + ph * 26);
    });
    if (on) s.invalidate();
  });
  return (
    <Part id="site-buzzer" label="부저" text="핀에 1 을 보내면 삐 소리가 나요. 위쪽 스피커 단추를 켜면 소리도 들려요.">
      <Pedestal h={30} w={30} d={30} />
      <Cyl r={13} h={11} at={[0, FLOOR + 35.5, 0]} mat={toon("#212529")} seg={24} />
      <Cyl r={3} h={1} at={[0, FLOOR + 41.4, 0]} mat={toon("#868e96", { outline: false })} seg={12} />
      <group ref={rings} position={[0, FLOOR + 42, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        {[0, 1, 2].map((k) => <mesh key={k} material={ring} visible={false} raycast={() => null}><ringGeometry args={[0.88, 1, 40]} /></mesh>)}
      </group>
    </Part>
  );
}

function FanBay() {
  const api = useViewerApi();
  const blades = useRef<THREE.Group>(null);
  const speed = useRef(0);
  useFrame((_, dt) => {
    const s = api.getState();
    const d = deviceKind(s, "fan");
    const goal = d ? pinLevel(s, d.inP) - pinLevel(s, d.inM) : 0;
    speed.current = ease(speed.current, goal, dt, 2.5);
    if (blades.current) blades.current.rotation.z += speed.current * dt * 24;
    if (Math.abs(speed.current) > 0.01) s.invalidate();
  });
  const hub = FLOOR + 58;
  return (
    <Part id="site-fan" label="팬 모터" text="한쪽 핀에 1, 다른 쪽에 0 을 보내면 날개가 돌아요. 둘 다 0 이면 멈춰요.">
      <Cyl r={16} h={4} at={[0, FLOOR + 2, 0]} mat={toon("#1c7ed6")} seg={24} />
      <Cyl r={3} h={hub - FLOOR - 4} at={[0, (hub + FLOOR) / 2, -4]} mat={toon("#1c7ed6")} seg={12} />
      <Cyl r={7} h={12} at={[0, hub, -2]} rot={[Math.PI / 2, 0, 0]} mat={toon("#ced4da")} seg={16} />
      <group ref={blades} position={[0, hub, 5]}>
        {[0, 1, 2].map((k) => (
          <group key={k} rotation={[0, 0, (k * 2 * Math.PI) / 3]}>
            <mesh position={[0, 13, 0]} scale={[0.5, 1, 0.12]} material={toon("#74c0fc")} castShadow><sphereGeometry args={[13, 16, 10]} /></mesh>
          </group>
        ))}
        <Cyl r={4} h={4} at={[0, 0, 1]} rot={[Math.PI / 2, 0, 0]} mat={toon("#f8f9fa")} seg={12} />
      </group>
      <mesh position={[0, hub, 5]} material={toon("#495057")}><torusGeometry args={[28, 1.3, 8, 40]} /></mesh>
    </Part>
  );
}

/** 문: 서보 각도를 따른다 (0도 닫힘 → 180도 활짝). 초음파 · 카드 리더기를 골랐으면 문에 단다 */
function DoorBay({ sonar, reader }: { sonar: boolean; reader: boolean }) {
  const api = useViewerApi();
  const door = useRef<THREE.Group>(null);
  const open = useRef(0);
  useFrame((_, dt) => {
    const s = api.getState();
    // 멈춰 있을 때는 닫힌 모습
    const goal = simOut(s) ? (servoAngle(s, 0) / 180) * 1.48 : 0;
    const before = open.current;
    open.current = ease(open.current, goal, dt, 4);
    if (door.current) door.current.rotation.y = open.current;
    if (Math.abs(open.current - before) > 1e-4) s.invalidate();
  });
  const wallZ = -52, H = 132, gap = 72, doorH = 112, side = 30;
  const WALL = "#efe4d2", FRAME = "#4b5563";
  return (
    <group>
      {[-1, 1].map((k) => <Box key={k} size={[side, H, 12]} at={[k * (gap / 2 + side / 2), FLOOR + H / 2, wallZ - 6]} mat={toon(WALL)} />)}
      <Box size={[gap, H - doorH, 12]} at={[0, FLOOR + doorH + (H - doorH) / 2, wallZ - 6]} mat={toon(WALL)} />
      <Box size={[gap + side * 2 + 8, 6, 20]} at={[0, FLOOR + H + 3, wallZ - 5]} mat={toon("#6b7280")} />
      {[-1, 1].map((k) => <Box key={k} size={[4, doorH, 14]} at={[k * (gap / 2 + 1), FLOOR + doorH / 2, wallZ - 6]} mat={toon(FRAME)} />)}
      <Part id="site-door" label="문(서보 모터)" text="서보 모터가 180도로 돌면 문이 열리고, 0도로 돌면 닫혀요.">
        <group ref={door} position={[-gap / 2 + 1, FLOOR, wallZ - 3]}>
          <Box size={[gap - 4, doorH - 3, 4]} at={[(gap - 4) / 2, (doorH - 3) / 2, 0]} mat={toon("#c7d2de")} />
          <Box size={[gap - 22, 60, 4.6]} at={[(gap - 4) / 2, 68, 0]} mat={toon("#a5d8ff")} />
          <Cyl r={2} h={16} at={[gap - 13, 52, 4]} mat={toon("#adb5bd")} seg={10} />
        </group>
      </Part>
      <Box size={[gap - 6, 1.2, 28]} at={[0, FLOOR + 0.6, wallZ + 18]} mat={toon("#4b5563", { outline: false })} cast={false} />
      {sonar && (
        <>
          <Part id="site-sonar" label="초음파 센서" text="문 위에서 앞에 있는 것까지의 거리를 재요.">
            <SonarHead at={[0, FLOOR + doorH + 10, wallZ + 3]} />
          </Part>
          <group position={[-6, 0, 0]}><Approacher sensorZ={wallZ + 14} /></group>
        </>
      )}
      {reader && (
        <>
          <Part id="site-reader" label="카드 리더기(RFID)" text="카드를 대면 카드 번호를 읽어요. 등록된 카드인지 코드가 확인해요.">
            <ReaderPanel at={[gap / 2 + side / 2, FLOOR + 64, wallZ + 2]} />
          </Part>
          <CardPair reader={[gap / 2 + side / 2, FLOOR + 64, wallZ + 6]} homes={[[sonar ? 34 : 4, FLOOR + 1, 62], [sonar ? 62 : 44, FLOOR + 1, 62]]} />
        </>
      )}
    </group>
  );
}
