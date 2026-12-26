import * as THREE from "three";
import { useMemo, useRef, useState, type RefObject } from "react";
import { useFrame } from "@react-three/fiber";
import type { Inputs } from "@/track/sim/engine";
import { deviceKind, servoAngle } from "../../track/wiring3d/diorama/common";
import { num } from "@/track/world/mission";
import { isReal, newRun, setFact, setInput, UNMEASURED, unmeasured, useTick, type WorldDef } from "../api";
import { Interactable } from "../interact";
import { Label, PAL, Person, type Gait, type PersonLook } from "../kit";
import { seeded } from "./storeDoor/build";
import { missions } from "./storeDoor/missions";
import { Beam, Clerk, Doors, OledBoard, Sensor, Traffic } from "./storeDoor/parts";
import { beginRun, makeWorld, step, touch, waiting, type Mover } from "./storeDoor/people";
import { LEAF, MAX_CM, Z_FAR, Z_MIN } from "./storeDoor/sense";
import { Town } from "./storeDoor/town";

/*
 * 편의점 자동문 (10장). 초음파 센서가 문 앞 사람까지의 거리를 재고, 서보가 유리문을 연다.
 *   - 문은 서보 각도만 보고 움직인다 (0° 닫힘 · 180° 열림). 「몇 cm 면 연다」 는 장면이 모른다 — 코드가 정한다.
 *   - 사람들의 자리로 센서 값을 만든다: 센서 앞 부채꼴 안에서 가장 가까운 몸까지의 거리 (없으면 400).
 *   - 실제 보드 모드에서는 거꾸로, 실물 센서가 잰 거리에 방문객을 세운다. 손님 · 행인은 센서 앞에 오지 않는다 —
 *     센서 앞에 다가온 사람이 손님이고, 멀찍이 지나간 사람이 행인이다.
 * 사람: 끌어서 옮기는 방문객 한 명 · 스스로 와서 기다리는 손님 · 문 앞을 가로질러 지나가는 행인.
 * 실행 중이면 손님과 행인이 스스로 온다 (만지지 않아도 문 앞에서 일이 벌어진다). 방문객을 만지면 새 손님은 잠깐 쉬었다 온다.
 * 사람들의 움직임과 그 판의 기록은 storeDoor/people.ts 가 셈하고, 여기서는 장치를 읽어 넘기고 화면에 옮긴다.
 */

const VISITOR_LOOKS: PersonLook[] = [
  { shirt: PAL.red, pants: PAL.navy, bag: PAL.yellow },
  { shirt: PAL.yellow, pants: "#4a5563", cap: PAL.blue },
  { shirt: "#7b5cc4", pants: PAL.navy, bag: PAL.orange },
];
const CUSTOMER_LOOKS: PersonLook[] = [{ shirt: PAL.green, pants: "#4a5563", bag: PAL.navy }, { shirt: PAL.orange, pants: PAL.navy, cap: PAL.red, skin: PAL.skinDark }];
const PASSER_LOOKS: PersonLook[] = [{ shirt: "#8fa3b8", pants: "#3f4a59", bag: "#5c6672" }, { shirt: PAL.pink, pants: "#6b7785", hair: "#6b4a2f" }];

/** 말풍선은 차양 · 나무에 가려도 보이게 맨 위에 그린다 */
function onTop(g: THREE.Group | null) {
  g?.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    o.renderOrder = 20;
    (o.material as THREE.Material).depthTest = false;
  });
}

/** 걷는 사람 한 명: 바깥 group 을 장면이 옮긴다 */
function Walker({ body, gait, look, scale = 1 }: { body: (g: THREE.Group | null) => void; gait: RefObject<Gait>; look: PersonLook; scale?: number }) {
  return <group ref={body} visible={false}><Person look={look} gait={gait} scale={scale} /></group>;
}

/** 사람 한 명을 그 자리에 놓는다 */
function place(g: THREE.Group | null, m: Mover, shown: boolean, gait: Gait) {
  if (!g) return;
  g.visible = shown && m.k > 0.02;
  g.position.set(m.x, 0, m.z);
  g.rotation.y = m.rot;
  g.scale.setScalar(Math.max(m.k, 0.001));
  gait.speed = m.v;
}

function Scene() {
  const left = useRef<THREE.Group>(null), right = useRef<THREE.Group>(null), arc = useRef<THREE.Mesh>(null);
  const visBody = useRef<THREE.Group>(null), visGait = useRef<Gait>({ speed: 0 });
  const custBody = useRef<(THREE.Group | null)[]>([]), passBody = useRef<(THREE.Group | null)[]>([]), bubbles = useRef<(THREE.Group | null)[]>([]);
  const custGaitA = useRef<Gait>({ speed: 0 }), custGaitB = useRef<Gait>({ speed: 0 }), passGaitA = useRef<Gait>({ speed: 0 }), passGaitB = useRef<Gait>({ speed: 0 });
  const custGait = [custGaitA, custGaitB], passGait = [passGaitA, passGaitB];
  // 방문객의 옷 (새 방문객이 올 때만 바뀐다) · 처음 끌기 전까지 떠 있는 표시
  const [lookAt, setLookAt] = useState(0), [touched, setTouched] = useState(false);
  const w = useMemo(() => makeWorld(seeded(2026)), []);
  const seen = useRef({ run: -1, look: 0 });
  // 가상 센서에 거리를 알리는 일 (매 화면 새 함수를 만들지 않게 하나를 두고 쓴다)
  const feed = useMemo(() => { const o = { part: 0, cm: MAX_CM, put: (i: Inputs) => { i.distance[o.part] = o.cm; } }; return o; }, []);

  useTick((s, dt, rt) => {
    const n = w.n, vis = w.vis;
    // 새 판 (실행을 새로 시작 · 다시 도전 · 모드 바꿈): 지난 판의 기록과 손님을 처음으로 돌린다
    if (newRun(rt, seen.current)) beginRun(w);
    const real = isReal(s), sensor = deviceKind(s, "ultrasonic");
    // 개발 중 확인용: 콘솔에서 __world.runtime.facts.debugVisitorZ = 30 으로 방문객을 옮긴다 (배포판에는 없다)
    if (import.meta.env.DEV && typeof rt.facts.debugVisitorZ === "number") w.want = rt.facts.debugVisitorZ;
    const deg = servoAngle(s, 0);
    // 문은 서보 각도만, 방문객은 (실제 보드면) 실물 센서가 잰 거리만 따라간다
    step(w, dt, s.running && Boolean(s.sim), real, deg, real && sensor ? s.sim?.inputs.distance[sensor.part] ?? MAX_CM : MAX_CM);
    if (sensor) { feed.part = sensor.part; feed.cm = w.sees; setInput(s, feed.put); }
    if (w.look !== seen.current.look) { seen.current.look = w.look; setLookAt(w.look % VISITOR_LOOKS.length); }

    /* ── 화면에 옮기기 ── */
    if (left.current) left.current.position.x = -LEAF / 2 - w.shownL * (LEAF - 2);
    if (right.current) right.current.position.x = LEAF / 2 + w.open * (LEAF - 2);
    if (arc.current) { arc.current.visible = w.cm < MAX_CM - 1; arc.current.scale.set(w.cm, w.cm, 1); }
    place(visBody.current, vis, true, visGait.current);
    for (let k = 0; k < w.cust.length; k++) place(custBody.current[k], w.cust[k], w.cust[k].st !== "off", custGait[k].current);
    for (let k = 0; k < w.pass.length; k++) place(passBody.current[k], w.pass[k], w.pass[k].on, passGait[k].current);
    for (let k = 0; k < w.guests.length; k++) {
      const g = w.guests[k], b = bubbles.current[k];
      if (!b) continue;
      b.visible = g.sayT > 0 && g.st !== "off";
      b.position.set(g.x, 190, g.z);
      for (let j = 0; j < b.children.length; j++) b.children[j].visible = g.say === j + 1;
    }

    /* ── 사실 알리기 ── */
    setFact(s, "real", real);
    setFact(s, "visitorCm", Math.round(w.cm * 10) / 10);
    setFact(s, "doorOpen", Math.round(w.open * 1000) / 1000);
    setFact(s, "servoDeg", deg);
    setFact(s, "entered", n.entered);
    setFact(s, "visitorIn", n.visitorIn);
    setFact(s, "customerIn", n.customerIn);
    setFact(s, "bumped", n.bumped);
    setFact(s, "gaveUp", n.gaveUp);
    setFact(s, "falseOpen", n.falseOpen);
    setFact(s, "heldOpen", n.heldOpen);
    setFact(s, "passed", n.passed);
    setFact(s, "passing", w.passing);
    setFact(s, "waiting", waiting(w));
  });
  // 말풍선은 늘 카메라를 본다
  useFrame(({ camera }) => {
    for (let k = 0; k < bubbles.current.length; k++) { const b = bubbles.current[k]; if (b?.visible) b.quaternion.copy(camera.quaternion); }
  });

  return (
    <>
      <Town />
      <Doors left={left} right={right} />
      <Sensor />
      <OledBoard at={[0, 238, 11.3]} />
      <Beam arc={arc} />
      <Clerk at={[250, 0, -160]} rotY={-1.1} />
      <Traffic />
      <group ref={visBody}>
        <Interactable
          hint="방문객 — 끌어서 문 앞으로 데려가요. 끄는 동안 다른 손님은 잠깐 쉬었다 와요" realHint="지금은 실제 보드의 센서가 자리를 정해요. 센서 앞에서 직접 움직여 봐요."
          virtual beacon={!touched} beaconY={184} ring={44}
          active={() => w.vis.st === "idle"}
          onDrag={(d) => { w.want = THREE.MathUtils.clamp(d.to.z, Z_MIN, Z_FAR); touch(w); if (!touched) setTouched(true); }}
        >
          <Person look={VISITOR_LOOKS[lookAt]} gait={visGait} />
        </Interactable>
      </group>
      {CUSTOMER_LOOKS.map((look, k) => <Walker key={k} body={(g) => { custBody.current[k] = g; }} gait={custGait[k]} look={look} scale={k ? 1.08 : 1} />)}
      {PASSER_LOOKS.map((look, k) => <Walker key={k} body={(g) => { passBody.current[k] = g; }} gait={passGait[k]} look={look} scale={k ? 0.96 : 1.1} />)}
      {[0, 1, 2].map((k) => (
        <group key={k} ref={(g) => { bubbles.current[k] = g; onTop(g); }} visible={false}>
          <Label text="앗!" w={58} h={36} at={[0, 0, 0]} bg="#fff4ec" fg="#d9480f" weight={800} glow={0.5} />
          <Label text="문이 안 열려요" w={132} h={34} at={[0, 0, 0]} bg="#ffffff" fg="#22303f" glow={0.5} />
        </group>
      ))}
    </>
  );
}

const def: WorldDef = {
  id: "store-door",
  title: "편의점 자동문",
  about: "손님이 문 앞에 오면 초음파 센서가 알아보고 유리문이 열려요.",
  look: { sky: ["#7fbdf0", "#e8f4fb"], sun: [-0.55, 1, 0.62], sunColor: "#fff1d6", fog: [2300, 6200] },
  shots: [
    { id: "wide", name: "가게 앞", pos: [-540, 310, 830], look: [-50, 108, 20] },
    { id: "door", name: "문 가까이", pos: [-430, 215, 370], look: [-50, 100, 115] },
    { id: "inside", name: "가게 안에서", pos: [120, 172, -310], look: [-50, 105, 40] },
    { id: "top", name: "위에서", pos: [-70, 760, 330], look: [-70, 0, 150] },
  ],
  // 처음 시점 뒤로 옆 건물이 있다: 좁은 화면에서는 물러서지 않고 화각만 넓힌다
  pullBack: 1,
  bounds: { min: [-520, -400], max: [520, 520] },
  radius: 1000,
  Scene,
  missions,
  drives: ["ultrasonic"],
  readings: (s) => {
    const f = s.world?.facts ?? {}, open = num(f, "doorOpen"), cm = num(f, "visitorCm", MAX_CM);
    return [
      // 실제 보드에서 코드가 아직 거리를 재지 않았으면 「아무도 없음」 이 아니라 「측정 전」 이다
      ["센서 거리", unmeasured(s, deviceKind(s, "ultrasonic")) ? UNMEASURED : cm >= MAX_CM - 1 ? "아무도 없음" : `${Math.round(cm)} cm`],
      ["서보 명령 각도", `${Math.round(num(f, "servoDeg"))}°`],
      ["문", open > 0.9 ? "열림" : open < 0.05 ? "닫힘" : "움직이는 중"],
      ["들어간 사람", `${num(f, "entered")}명`],
    ];
  },
};
export default def;
