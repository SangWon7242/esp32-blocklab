import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { glowTexture } from "../../../track/wiring3d/materials";
import { Interactable, type TouchState } from "../../interact";
import { Box, Cyl, Label, mat, useOwnMat } from "../../kit";
import type { V3 } from "./build";
import { Water } from "./fx";
import { DOOR_X, EXTING, HEADS, PIPE_Z, SENSOR, SPOT, WALL, WALL_Y, useStep, type FireState } from "./layout";

/*
 * 경보 장치 한 벌 (방 기준 자리). 프로젝트에 있는 부품만 그린다.
 * 모두 FireState.o — 시뮬레이션 출력에서 읽은 값 — 만 보고 움직인다. 조건을 여기서 다시 따지지 않는다.
 */

const ease = (cur: number, goal: number, dt: number, rate = 6) => cur + (goal - cur) * Math.min(1, dt * rate);
const RED = "#e5533d", IRON = "#39424d";

/** 장치 이름표 */
function Tag({ text, at, w = 62 }: { text: string; at: V3; w?: number }) {
  return <Label text={text} w={w} h={15} at={at} bg="#ffffff" fg="#22303f" weight={600} />;
}

/* ── 불꽃 센서: 벽에서 뻗은 팔 밑에 달려 불 자리를 내려다본다 ── */

export function Sensor({ st }: { st: FireState }) {
  const { quat, len } = useMemo(() => {
    const d = new THREE.Vector3(SPOT[0] - SENSOR[0], SPOT[1] + 14 - SENSOR[1], SPOT[2] - SENSOR[2]);
    return { len: d.length(), quat: new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), d.clone().normalize()) };
  }, []);
  const view = useMemo(() => new THREE.MeshBasicMaterial({ color: "#ffd43b", transparent: true, opacity: 0.2, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }), []);
  useEffect(() => () => view.dispose(), [view]);
  const led = useOwnMat("#ff5a4a", { emissive: "#ff3b2f", glow: 0, rough: 0.4 });
  const t = useRef(0), calm = useMemo(() => new THREE.Color("#ffd43b"), []), hot = useMemo(() => new THREE.Color("#ff5a3c"), []), k = useRef(0);
  useStep(st, (dt) => {
    const seen = st.burning;
    t.current += dt;
    k.current = ease(k.current, seen ? 1 : 0, dt, 8);
    view.color.copy(calm).lerp(hot, k.current);
    view.opacity = 0.22 + k.current * (0.16 + 0.08 * Math.sin(t.current * 9));
    led.emissiveIntensity = seen ? 2.4 : 0.1;
  });
  return (
    <group position={SENSOR}>
      <Box size={[7, 14, 7]} at={[0, 9, 0]} mat={mat(IRON)} />
      <group quaternion={quat} scale={1.3}>
        <Box size={[30, 5, 22]} at={[0, 2.5, 0]} mat={mat("#2f6fb5", { rough: 0.5 })} />
        <Cyl r={6} h={14} at={[0, -6, 0]} mat={mat("#1d2228", { rough: 0.3 })} seg={10} />
        <Box size={[8, 4, 8]} at={[-9, -1.5, -5]} mat={mat("#f4f1e8")} cast={false} />
        <Box size={[5, 3, 5]} at={[10, -1, 6]} mat={led} cast={false} />
        <mesh position={[0, -len / 2.6, 0]} material={view} raycast={() => null} renderOrder={5}><coneGeometry args={[44, len / 1.3, 20, 1, true]} /></mesh>
      </group>
      <Tag text="불꽃 센서" at={[-14, 34, 6]} w={66} />
    </group>
  );
}

/* ── 경보기 (부저): 울리는 동안 고리가 퍼진다 ── */

export function Siren({ st }: { st: FireState }) {
  const body = useRef<THREE.Group>(null), rings = useRef<(THREE.Mesh | null)[]>([]);
  const mats = useMemo(() => [0, 1, 2].map(() => new THREE.MeshBasicMaterial({ color: "#ff5b3a", transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, toneMapped: false })), []);
  useEffect(() => () => mats.forEach((m) => m.dispose()), [mats]);
  const t = useRef(0), on = useRef(0);
  useStep(st, (dt) => {
    t.current += dt;
    on.current = ease(on.current, st.o.buzz ? 1 : 0, dt, 10);
    if (body.current) body.current.rotation.z = st.o.buzz ? Math.sin(t.current * 46) * 0.07 : 0;
    for (let k = 0; k < mats.length; k++) {
      const r = rings.current[k];
      if (!r) continue;
      const p = (t.current * 0.9 + k / 3) % 1, s = 26 + p * 100;
      r.visible = on.current > 0.02;
      r.scale.set(s, s, 1);
      mats[k].opacity = on.current * (1 - p) * 0.85;
    }
  });
  return (
    <group position={[WALL.siren, WALL_Y, -166]}>
      <group ref={body}>
        <Cyl r={24} h={6} at={[0, 0, 3]} rot={[Math.PI / 2, 0, 0]} mat={mat("#b8322a")} seg={20} />
        <Cyl r={19} h={10} at={[0, 0, 9]} rot={[Math.PI / 2, 0, 0]} mat={mat(RED, { rough: 0.45 })} seg={20} r2={15} />
        <Cyl r={6} h={8} at={[0, 0, 16]} rot={[Math.PI / 2, 0, 0]} mat={mat("#d5dbe1", { rough: 0.3, metal: 0.5 })} seg={12} />
        <Box size={[16, 10, 8]} at={[0, 27, 5]} mat={mat(IRON)} />
      </group>
      {mats.map((m, k) => (
        <mesh key={k} ref={(x) => { rings.current[k] = x; }} position={[0, 0, 20 + k]} material={m} visible={false} raycast={() => null} renderOrder={4}><ringGeometry args={[0.9, 1, 40]} /></mesh>
      ))}
      <Tag text="경보기 · 부저" at={[0, -36, 3]} w={70} />
    </group>
  );
}

/* ── 경광등 (LED · RGB LED): 핀이 켜진 만큼 그 색으로 빛난다. 경고색이면 돈다 ── */

export function Beacon({ st, kind }: { st: FireState; kind: "led" | "rgb" }) {
  const dome = useOwnMat("#6d2a24", { emissive: "#000000", glow: 0, rough: 0.35 });
  const { beam, halo, col, dull } = useMemo(() => ({
    beam: new THREE.MeshBasicMaterial({ color: "#ff3b2f", transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, toneMapped: false }),
    halo: new THREE.SpriteMaterial({ map: glowTexture(), color: "#ff3b2f", transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }),
    col: new THREE.Color(), dull: new THREE.Color("#6d2a24"),
  }), []);
  useEffect(() => () => { beam.dispose(); halo.dispose(); }, [beam, halo]);
  const spin = useRef<THREE.Group>(null), lit = useRef(0), turn = useRef(0);
  useStep(st, (dt) => {
    const o = st.o;
    let level = 0, warn = false;
    if (kind === "led") { level = o.led; col.set(o.ledColor); warn = level > 0.5; }
    else {
      const r = o.rgb[0], g = o.rgb[1], b = o.rgb[2];
      level = Math.max(r, g, b);
      if (level > 0.02) col.setRGB(r / level, g / level, b / level, THREE.SRGBColorSpace);
      warn = warnColor(o.rgb);
    }
    lit.current = ease(lit.current, level, dt, 12);
    turn.current = ease(turn.current, warn ? 1 : 0, dt, 6);
    dome.color.copy(dull).lerp(col, Math.min(1, lit.current * 1.2));
    dome.emissive.copy(col);
    dome.emissiveIntensity = lit.current * 2.2;
    beam.color.copy(col); halo.color.copy(col);
    beam.opacity = lit.current * turn.current * 0.42;
    halo.opacity = lit.current * 0.75;
    if (spin.current) { spin.current.rotation.y += dt * turn.current * 7; spin.current.visible = beam.opacity > 0.01; }
  });
  const x = kind === "led" ? WALL.led : WALL.rgb;
  return (
    <group position={[x, WALL_Y - 8, -150]}>
      <Box size={[10, 6, 24]} at={[0, -5, -8]} mat={mat(IRON)} />
      <Cyl r={13} h={8} at={[0, 0, 0]} mat={mat(IRON)} seg={14} />
      <Cyl r={10.5} h={16} at={[0, 12, 0]} mat={dome} seg={14} />
      <mesh position={[0, 20, 0]} material={dome}><sphereGeometry args={[10.5, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2]} /></mesh>
      <group ref={spin} position={[0, 14, 0]} visible={false}>
        {[-1, 1].map((sx) => (
          <mesh key={sx} position={[sx * 46, 0, 0]} rotation={[0, 0, sx * Math.PI / 2]} material={beam} raycast={() => null} renderOrder={3}><coneGeometry args={[17, 84, 10, 1, true]} /></mesh>
        ))}
      </group>
      <sprite position={[0, 16, 6]} scale={[130, 130, 1]} material={halo} raycast={() => null} />
      <Tag text={kind === "led" ? "경광등 · LED" : "경광등 · RGB"} at={[0, kind === "led" ? -20 : -37, 8]} w={66} />
    </group>
  );
}

/** 경고로 보는 색: 빨강이 뚜렷이 센 빛 (초록 · 파랑 · 흰빛은 경고가 아니다) */
export const warnColor = ([r, g, b]: readonly [number, number, number]) => r > 0.5 && r > g + 0.3 && r > b + 0.3;

/* ── 스프링클러 (릴레이 · 펌프): 릴레이가 붙은 동안 물을 뿌린다 ── */

export function Sprinkler({ st }: { st: FireState }) {
  const pipe = mat("#d9412f", { rough: 0.5 }), metal = mat("#d5dbe1", { rough: 0.3, metal: 0.5 });
  const lamp = useOwnMat("#3ddc84", { emissive: "#3ddc84", glow: 0, rough: 0.4 });
  useStep(st, () => { lamp.emissiveIntensity = st.o.pump ? 2.2 : 0.05; });
  return (
    <group>
      <Cyl r={4} h={396} at={[0, 256, PIPE_Z]} rot={[0, 0, Math.PI / 2]} mat={pipe} seg={8} />
      <Cyl r={3.4} h={250} at={[192, 131, PIPE_Z]} mat={pipe} seg={8} />
      <Box size={[26, 34, 26]} at={[186, 21, PIPE_Z]} mat={mat("#3f86d9", { rough: 0.5 })} />
      <Box size={[6, 6, 3]} at={[178, 30, PIPE_Z + 14]} mat={lamp} cast={false} />
      {HEADS.map((h, k) => (
        <group key={k} position={h}>
          <Cyl r={5} h={9} at={[0, 2, 0]} mat={metal} seg={8} />
          <Cyl r={9} h={1.6} at={[0, -4, 0]} mat={metal} seg={10} />
        </group>
      ))}
      <Water st={st} />
      <Tag text="스프링클러 · 펌프" at={[4, 274, PIPE_Z + 2]} w={86} />
    </group>
  );
}

/* ── 배기 팬 ── */

export function Fan({ st }: { st: FireState }) {
  const blades = useRef<THREE.Group>(null), v = useRef(0);
  useStep(st, (dt) => {
    v.current = ease(v.current, st.o.fan ? 20 : 0, dt, 2.5);
    if (blades.current) blades.current.rotation.z -= v.current * dt;
  });
  const blade = mat("#f4f1e8", { rough: 0.5 });
  return (
    <group position={[WALL.fan, WALL_Y - 6, -166]}>
      <Box size={[60, 60, 8]} at={[0, 0, 3]} mat={mat("#d5dbe1")} />
      <Cyl r={26} h={9} at={[0, 0, 4]} rot={[Math.PI / 2, 0, 0]} mat={mat("#2b3138")} seg={20} />
      <group ref={blades} position={[0, 0, 10]}>
        {[0, 1, 2, 3].map((k) => <Box key={k} size={[22, 9, 2]} at={[Math.cos(k * Math.PI / 2) * 13, Math.sin(k * Math.PI / 2) * 13, 0]} rot={[0.35, 0, k * Math.PI / 2]} mat={blade} cast={false} />)}
        <Cyl r={5} h={4} at={[0, 0, 1]} rot={[Math.PI / 2, 0, 0]} mat={mat(IRON)} seg={10} />
      </group>
      <Tag text="배기 팬" at={[0, 39, 3]} w={50} />
    </group>
  );
}

/* ── 안내판 (OLED): 화면에 띄운 글자를 그대로 보여 준다 ── */

export function Notice({ st }: { st: FireState }) {
  // 글자는 이 조각만 다시 그린다 (장면 전체가 아니라). 값을 매번 새로 찍는 코드라도 1초에 여덟 번까지만 고친다
  const [text, setText] = useState(st.o.oled);
  const shown = useRef(text), wait = useRef(0);
  useStep(st, (dt) => {
    wait.current -= dt;
    if (st.o.oled === shown.current || wait.current > 0) return;
    shown.current = st.o.oled; wait.current = 0.12;
    setText(st.o.oled);
  });
  return (
    <group position={[WALL.oled, WALL_Y, -166]}>
      <Box size={[82, 50, 6]} at={[0, 0, 2]} mat={mat("#22303f", { rough: 0.5 })} />
      <Label text={text || " "} w={74} h={42} at={[0, 0, 5.4]} bg="#08131c" fg="#8fe3ff" glow={0.9} />
      <Tag text="안내판 · OLED" at={[0, 34, 3]} w={74} />
    </group>
  );
}

/* ── 비상구 문 (서보): 서보 각도만큼 열린다 ── */

export function ExitDoor({ st }: { st: FireState }) {
  const door = useRef<THREE.Group>(null), open = useRef(0);
  useStep(st, (dt) => {
    open.current = ease(open.current, st.o.door, dt, 5);
    if (door.current) door.current.rotation.y = open.current * 1.75;
  });
  const frame = mat("#fbf9f4"), green = mat("#2f9e58", { rough: 0.6 });
  return (
    <group position={[DOOR_X, 0, 166]}>
      {[-1, 1].map((sx) => <Box key={sx} size={[9, 224, 12]} at={[sx * 46.5, 112, 0]} mat={frame} />)}
      <Box size={[102, 12, 12]} at={[0, 218, 0]} mat={frame} />
      <group ref={door} position={[42, 0, 2]}>
        <Box size={[82, 206, 5]} at={[-41, 104, 0]} mat={green} />
        <Box size={[60, 8, 6]} at={[-41, 112, 0.4]} mat={frame} cast={false} />
        <Box size={[5, 18, 9]} at={[-74, 104, 0]} mat={mat("#d5dbe1", { rough: 0.3, metal: 0.5 })} cast={false} />
      </group>
      <Label text="비상구" w={62} h={20} at={[0, 240, 6.2]} bg="#2f9e58" fg="#ffffff" />
      <Tag text="비상문 · 서보" at={[0, 262, 6.2]} w={66} />
    </group>
  );
}

/* ── 불이 나는 자리 · 소화기 (만질 수 있다) ── */

const LOCKED = "실제 보드 모드예요. 여기서는 바꿀 수 없고, 진짜 불꽃 센서가 본 대로 움직여요.";
/** 올리면 뜨는 고리 색 · 「여기를 눌러 봐요」 표지 (올려 두면 고리가 대신하므로 숨는다) */
const YELLOW = "#ffd43b";
const GEM = (
  <mesh material={new THREE.MeshBasicMaterial({ color: YELLOW, toneMapped: false })} raycast={() => null} scale={[1, 1.5, 1]}>
    <octahedronGeometry args={[12, 0]} />
  </mesh>
);
const away = (on: () => boolean) => (t: TouchState) => !t.over && on();
/** 멈춰 있는 동안(가상 모드): 불은 장치가 도는 동안에만 붙이고 끌 수 있다 — 멈춘 불은 번지지도 꺼지지도 않는다 */
const STOPPED = "「실행」 을 누른 뒤에 불을 붙이고 끌 수 있어요";

export function Spot({ st, place, onIgnite, onPutOut }: { st: FireState; place: string; onIgnite(): void; onPutOut(): void }) {
  return (
    <Interactable
      virtual realHint={LOCKED}
      hint={() => (!st.live ? STOPPED : st.burning ? "불 끄기 (누르면 소화기를 뿌려요)" : `불이 났어요 (눌러서 ${place}에 불 붙이기)`)}
      onUse={() => (st.burning ? onPutOut() : onIgnite())}
      ring={50} ringAt={[SPOT[0], SPOT[1] + 1.5, SPOT[2] + 4]} ringColor={YELLOW}
      beacon={away(() => st.live && !st.burning && st.fire <= 0)} beaconY={70} beaconBob={5} mark={GEM}
    >
      <mesh position={[SPOT[0], SPOT[1] + 40, SPOT[2] + 6]} material={mat("#ffffff", { opacity: 0 })}><boxGeometry args={[92, 100, 70]} /></mesh>
    </Interactable>
  );
}

export function Extinguisher({ st, onPutOut }: { st: FireState; onPutOut(): void }) {
  const red = mat(RED, { rough: 0.4 });
  return (
    <Interactable
      virtual realHint={LOCKED}
      hint={() => (!st.live ? STOPPED : st.burning ? "소화기 (눌러서 불 끄기)" : "소화기 — 불이 났을 때 눌러요")}
      onUse={onPutOut}
      ring={30} ringAt={[EXTING[0], 5.5, EXTING[2]]} ringColor={YELLOW}
      beacon={away(() => st.live && st.burning && !st.exting)} beaconY={96} beaconBob={5} mark={GEM}
    >
      <group position={EXTING} scale={1.45}>
        <Cyl r={9} h={40} at={[0, 22, 0]} mat={red} seg={12} />
        <mesh position={[0, 42, 0]} material={red} castShadow><sphereGeometry args={[9, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2]} /></mesh>
        <Cyl r={3.4} h={8} at={[0, 53, 0]} mat={mat(IRON)} seg={8} />
        <Box size={[16, 3, 5]} at={[4, 58, 0]} mat={mat(IRON)} />
        <Box size={[3, 22, 3]} at={[11, 44, 3]} rot={[0, 0, -0.25]} mat={mat("#1d2228")} />
        <Box size={[12, 12, 1]} at={[0, 26, 9.2]} mat={mat("#fbf9f4")} cast={false} />
      </group>
    </Interactable>
  );
}

/** 경보기를 달지 않은 방: 팔 밑 빈 자리를 누르면 경보 장치를 이쪽으로 옮긴다 */
export function MoveHere({ st, room, onMove }: { st: FireState; room: string; onMove(): void }) {
  const ghost = mat("#ffffff", { opacity: 0.55 });
  return (
    <Interactable
      hint={() => (st.burning || st.fire > 0 ? "불이 꺼진 뒤에 경보기를 옮길 수 있어요" : `경보기를 ${room} 옮기기`)}
      onUse={onMove}
      ring={30} ringAt={[SENSOR[0], SENSOR[1] - 30, SENSOR[2]]} ringColor={YELLOW}
      beacon={away(() => !st.burning && st.fire <= 0)} beaconY={-10} beaconBob={5} mark={GEM}
    >
      <group position={SENSOR}>
        <Box size={[7, 14, 7]} at={[0, 9, 0]} mat={mat(IRON)} />
        <Box size={[30, 5, 22]} at={[0, -2, 0]} mat={ghost} cast={false} />
        <Tag text="여기로 옮기기" at={[-14, 34, 6]} w={66} />
        <mesh position={[0, -14, 0]} material={mat("#ffffff", { opacity: 0 })}><boxGeometry args={[80, 70, 60]} /></mesh>
      </group>
    </Interactable>
  );
}
