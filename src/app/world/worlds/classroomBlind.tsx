import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { deviceKind, servoAngle, simOut } from "../../track/wiring3d/diorama/common";
import { useViewer } from "../../track/wiring3d/store";
import { flag, num } from "@/track/world/mission";
import { isReal, newRun, setFact, setInput, UNMEASURED, unmeasured, useTick, type WorldDef } from "../api";
import { Interactable } from "../interact";
import { Label, PAL, ease, mat } from "../kit";
import { dayFlows, newDay, stepDay, touchDay } from "./classroomBlind/day";
import { RoomLights, Shade, SunBeams } from "./classroomBlind/light";
import { FLOOR, PAINT, PIER, ROOM, SUN_DIR, clamp01, makeLive, type Live } from "./classroomBlind/live";
import { missions, pct } from "./classroomBlind/missions";
import { Flag, HIT, Outside, Runners, SunInSky } from "./classroomBlind/outside";
import { Bubble, Student, Teacher, type StudentSpot } from "./classroomBlind/people";
import { DashRing } from "./classroomBlind/ring";
import { Blind, ClockHands, PANEL, Room, ServoHorn, panelGeo, seatOf } from "./classroomBlind/room";

/*
 * 햇빛 드는 교실 (자동 블라인드). 벽 둘과 지붕을 잘라 낸 교실을 들여다본다.
 *   바깥 세상 → 장치: 하늘의 해(저절로 뜨고 진다 · 끌어도 된다)가 빛 센서 값을, 조작판의 버튼 · 손잡이가 버튼 · 가변저항 값을 정한다
 *   장치 → 장면: 블라인드 살은 서보에 내린 각도로만 눕는다. 0도 닫힘 · 180도 열림 (수업의 약속)
 * 눈부심 · 교실 밝기는 「해 × 살이 연 정도」 로 장면이 셈한다 — 수업의 기준 숫자(1500 · 3000)는 여기에 없다.
 * 자율 프로젝트(빛 센서 + 서보)에서도 쓴다: 버튼 · 손잡이가 없으면 조작판을 그리지 않는다.
 */

/** 쉬는 모습(실행하지 않을 때)의 블라인드: 닫힘 */
const REST = 0;

/** 손잡이의 처음 자리 (makeLive 와 같다) */
const KNOB_REST = 0.15;

/** 매 화면: 장치와 바깥 세상을 잇고, 빛을 셈해 알린다 */
function Brain({ live }: { live: Live }) {
  const seen = useRef({ run: -1 });
  useTick((s, dt, w) => {
    const L = live, inp = s.sim?.inputs;
    L.t += dt;
    const photo = deviceKind(s, "photo"), pot = deviceKind(s, "pot"), button = deviceKind(s, "button"), servo = deviceKind(s, "servo");
    L.real = isReal(s);
    // 새 판: 이 장면이 판을 넘겨 쥐는 사건은 「짧게 누른 버튼」 뿐이다 (해 · 손잡이는 바깥 세상이라 그대로 둔다)
    // 저절로 흐르는 하루도 처음부터다: 쉬던 시간을 지우고, 해는 지금 자리에서 기우는 쪽으로 다시 간다
    if (newRun(w, seen.current)) { L.pulse = 0; Object.assign(L.day, newDay()); }
    if (inp && !L.ready) {
      // 들어올 때: 바깥 세상이 하던 그대로 이어받는다 (모드를 바꿔도 해가 제자리에 있다)
      L.ready = true;
      L.sun = clamp01(inp.light);
      if (pot && inp.knob[pot.part] !== undefined) L.knob = inp.knob[pot.part];
    }
    if (import.meta.env.DEV) {
      // 화면 찍기 스크립트가 바깥 세상을 정할 수 있게 (개발 서버에서만)
      const f = w.facts;
      if (typeof f.debugSun === "number") { L.sun = clamp01(f.debugSun); touchDay(L.day); delete f.debugSun; }
      // debugDay 를 false 로 두면 저절로 흐르는 하루가 쉰다 (해를 한자리에 두고 찍을 때)
      if (f.debugDay === false) touchDay(L.day);
      if (typeof f.debugKnob === "number") { L.knob = clamp01(f.debugKnob); delete f.debugKnob; }
      if (f.debugPress === true) { L.pulse = 0.3; delete f.debugPress; }
    }
    // 저절로 흐르는 하루: 실행 중인 가상 보드에서만 해가 스스로 뜨고 진다. 움직이는 것은 해뿐이다 —
    // 빛 센서 값과 블라인드는 아래에서 지금처럼 코드가 낸 값만 따른다 (코드가 틀리면 눈부신 채로 남는다)
    const k = stepDay(L.day, Math.sqrt(L.sun), dt, dayFlows(s.running, L.real, photo !== undefined), L.grab);
    if (L.day.on) L.sun = k * k;
    if (L.real && inp) {
      // 실제 보드: 실물 센서가 잰 값 자리에 해 · 손잡이 · 버튼을 놓는다
      if (photo) L.sun = clamp01(inp.light);
      // 이번 실행에서 아직 잰 적 없는 손잡이는 처음 자리에 둔다 (지난 실행의 자리로 미션을 판정하지 않게)
      if (pot) L.knob = unmeasured(s, pot) ? KNOB_REST : clamp01(inp.knob[pot.part] ?? L.knob);
      L.down = button ? inp.pressed[button.part] === true : false;
      L.held = false; L.pulse = 0;
    } else {
      L.pulse = Math.max(0, L.pulse - dt);
      L.down = L.held || L.pulse > 0;
      setInput(s, (i) => {
        if (photo) i.light = L.sun;
        if (pot) i.knob[pot.part] = L.knob;
        if (button) i.pressed[button.part] = L.down;
      });
    }
    L.k = Math.sqrt(L.sun);
    // 블라인드는 서보에 내린 각도만 따라간다 (서보가 돌아가는 데 걸리는 시간만큼 늦다)
    L.cmd = servoAngle(s, REST);
    // 쉬는 모습도 닫힘(0도)이라 각도만으로는 「코드가 닫았다」 를 알 수 없다: 이번 실행에서 서보에 내린 명령이 있는지 따로 본다
    L.set = servo !== undefined && simOut(s)?.servo[servo.pin] !== undefined;
    L.open = ease(L.open, clamp01(L.cmd / 180), dt, 4.5);
    L.glare = L.sun * L.open;
    L.room = clamp01(0.1 + 0.9 * L.k * (0.25 + 0.75 * L.open));
    setFact(s, "sun", L.sun);
    setFact(s, "blindDeg", L.cmd);
    setFact(s, "servoSet", L.set);
    setFact(s, "through", L.open);
    setFact(s, "glare", L.glare);
    setFact(s, "roomLight", L.room);
    setFact(s, "dial", L.knob);
    setFact(s, "buttonDown", L.down);
    setFact(s, "hasPanel", Boolean(pot && button));
    // 해가 약하면 하늘도 흐려진다
    setFact(s, "night", (1 - L.k) * 0.34);
  });
  return null;
}

/** 조작판: 모드 버튼과 손잡이 (그 부품이 있을 때만) */
function Panel({ live, button, dial }: { live: Live; button: boolean; dial: boolean }) {
  const geo = useMemo(() => panelGeo(button, dial), [button, dial]);
  useEffect(() => () => geo.dispose(), [geo]);
  const cap = useRef<THREE.Mesh>(null), knob = useRef<THREE.Group>(null), push = useRef(0);
  useFrame((_, raw) => {
    push.current = ease(push.current, live.down ? 1 : 0, Math.min(raw, 0.05), 22);
    if (cap.current) cap.current.position.z = ROOM.z0 + 7.4 - push.current * 2.6;
    if (knob.current) knob.current.rotation.z = -(live.knob - 0.5) * 1.5 * Math.PI;
  });
  const px = PIER.panel, z = ROOM.z0;
  return (
    <>
      <mesh geometry={geo} material={PAINT()} receiveShadow />
      <Label text="블라인드 조작판" w={48} h={9} at={[px, PANEL.title, z + 3.9]} bg="#f5f2ea" fg="#3a4654" />
      {button && (
        <>
          <Label text="모드 버튼" w={28} h={6.5} at={[px, PANEL.label, z + 3.9]} bg="#f5f2ea" fg="#5c6875" />
          <Interactable hint="모드 버튼 — 눌러서 자동과 수동을 바꿔요 (E)" realHint="실제 보드 모드예요. 보드에 꽂은 진짜 버튼을 눌러요" virtual
            onHold={(down) => { live.held = down; if (!down) live.pulse = Math.max(live.pulse, 0.15); }} onUse={() => { live.pulse = Math.max(live.pulse, 0.3); }}>
            <mesh ref={cap} position={[px, PANEL.button, z + 7.4]} rotation={[Math.PI / 2, 0, 0]} material={mat(PAL.red, { rough: 0.45 })}><cylinderGeometry args={[8.6, 8.6, 5, 24]} /></mesh>
            <mesh position={[px, PANEL.button, z + 8]} material={HIT}><sphereGeometry args={[15, 10, 8]} /></mesh>
            <DashRing r={17} at={[px, PANEL.button, z + 12]} />
          </Interactable>
        </>
      )}
      {dial && (
        <Interactable hint="손잡이 — 누른 채 옆으로 끌어서 돌려요" realHint="실제 보드 모드예요. 보드에 꽂은 진짜 손잡이를 돌려요" virtual
          onDrag={(d) => { live.knob = clamp01(live.knob + (d.dx - d.dy) / 190); }}>
          <group ref={knob} position={[px, PANEL.dial, z + 8.4]}>
            <mesh rotation={[Math.PI / 2, 0, 0]} material={mat(PAL.blue, { rough: 0.5 })}><cylinderGeometry args={[10.5, 12, 8, 20]} /></mesh>
            <mesh position={[0, 6, 4.3]} material={mat("#ffffff", { rough: 0.5 })}><boxGeometry args={[2.6, 8.5, 1]} /></mesh>
          </group>
          <mesh position={[px, PANEL.dial, z + 8]} material={HIT}><sphereGeometry args={[19, 10, 8]} /></mesh>
          <DashRing r={22} at={[px, PANEL.dial, z + 14]} />
        </Interactable>
      )}
    </>
  );
}

const STUDENTS: StudentSpot[] = [
  { desk: 0, look: { shirt: PAL.yellow, pants: "#3b4654", hair: PAL.hair }, phase: 0 },
  { desk: 1, look: { shirt: "#8fc7e8", pants: PAL.navy, hair: "#5a3d2b", tail: true }, phase: 1.7 },
  { desk: 5, look: { shirt: PAL.green, pants: "#6b5a4a", hair: "#2f2722" }, phase: 3.1 },
  { desk: 10, look: { shirt: PAL.pink, pants: PAL.navy, hair: "#4a3528", tail: true, skin: PAL.skinDark }, phase: 4.4 },
];
const over = (desk: number): [number, number, number] => { const s = seatOf(desk); return [s.at[0], 168, s.at[1]]; };

function Scene() {
  const live = useMemo(makeLive, []);
  // 배선에 있는 부품만 그린다 (자율 프로젝트에는 버튼 · 손잡이가 없다)
  const kinds = useViewer((s) => s.devices.map((d) => d.kind).join(","));
  const has = (k: string) => kinds.split(",").includes(k);
  return (
    <>
      <Brain live={live} />
      <Outside live={live} />
      <SunInSky live={live} shown={has("photo")} />
      <Runners live={live} />
      <Flag live={live} />
      <group position={[0, FLOOR, 0]}>
        <Shade />
        <Room />
        <Blind live={live} />
        <ServoHorn live={live} />
        <ClockHands />
        {(has("button") || has("pot")) && <Panel live={live} button={has("button")} dial={has("pot")} />}
        <RoomLights live={live} />
        <SunBeams live={live} />
        {STUDENTS.map((s) => <Student key={s.desk} spot={s} live={live} />)}
        <Teacher live={live} />
        <Bubble text="눈부셔요!" at={over(1)} live={live} show={(l) => (l.glare > 0.3 ? 1 : 0)} />
        <Bubble text="어두워요" at={over(5)} live={live} show={(l) => (l.room < 0.2 ? 1 : 0)} />
      </group>
    </>
  );
}

const def: WorldDef = {
  id: "classroom-blind",
  title: "햇빛 드는 교실",
  about: "해가 세면 블라인드가 닫히고, 흐리면 열려요. 해는 저절로 뜨고 지고, 끌어서 옮길 수도 있어요.",
  look: { sky: ["#79bbee", "#e8f4fb"], sun: SUN_DIR, sunColor: "#fff1dc", fog: [3400, 9500] },
  shots: [
    { id: "wide", name: "교실 전체", pos: [470, 330, 900], look: [-70, 160, -150] },
    { id: "window", name: "창가", pos: [250, 250, 330], look: [60, 170, -300] },
    { id: "panel", name: "조작판", pos: [-45, 185, 40], look: [-105, 148, -300] },
    { id: "yard", name: "운동장에서", pos: [650, 460, -1120], look: [160, 80, -300] },
  ],
  bounds: { min: [-420, -820], max: [420, 420] },
  radius: 1300,
  Scene,
  missions,
  drives: ["photo", "button", "pot"],
  readings: (s) => {
    const f = s.world?.facts ?? {}, photo = deviceKind(s, "photo"), pot = deviceKind(s, "pot");
    const rows: [string, string][] = [["바깥 밝기", unmeasured(s, photo) ? UNMEASURED : pct(num(f, "sun"))]];
    // 코드가 마지막으로 읽은 빛 센서 값 (읽지 않았으면 적지 않는다)
    const adc = photo ? s.sim?.readings.get(`${photo.pin}번 아날로그`) : undefined;
    if (adc !== undefined) rows.push(["빛 센서 값", adc]);
    if (pot) rows.push(["손잡이", unmeasured(s, pot) ? UNMEASURED : pct(num(f, "dial"))]);
    rows.push(["서보 명령 각도", !simOut(s) ? "멈춤" : flag(f, "servoSet") ? `${Math.round(num(f, "blindDeg"))}°` : "아직 없음"]);
    rows.push(["책상 눈부심", pct(num(f, "glare"))]);
    return rows;
  },
};
export default def;
