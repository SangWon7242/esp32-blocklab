import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { Label, PAL, Person, ease, mat, type Gait } from "../../kit";
import { Mesher } from "./geo";
import { PAINT, ROOM, inBeam, lerp, smooth, type Live } from "./live";
import { seatOf } from "./room";

/*
 * 교실 사람들. 앉은 학생은 kit 의 Person 과 같은 생김새(상자 몸 · 둥근 머리)를 앉은 모습으로 구운 것이다.
 * 학생은 책상에 닿는 햇빛(glare)이 세지면 손으로 눈을 가리고 몸을 돌리고, 교실이 어두우면(room) 책에 바짝 다가간다 —
 * 수업의 기준 숫자가 아니라 장면이 셈한 빛의 양에 반응한다.
 */

type Look = { shirt: string; pants: string; hair: string; skin?: string; tail?: boolean };

function studentGeo(look: Look) {
  const skin = look.skin ?? PAL.skin;
  const lower = new Mesher(), upper = new Mesher(), arm = new Mesher();
  for (const sx of [-1, 1]) {
    lower.box([15, 15, 42], [sx * 10, 52, 19], look.pants);
    lower.box([15, 40, 15], [sx * 10, 28, 36], look.pants);
    lower.box([16, 9, 25], [sx * 10, 5, 40], "#f5f1e8");
  }
  // 윗몸은 엉덩이(y 46)를 축으로 기운다
  upper.box([42, 50, 26], [0, 23, 0], look.shirt);
  upper.cyl(7, 8, [0, 52, 0], skin, { seg: 10 });
  upper.ball(19, [0, 70, 0], skin, { seg: 18 });
  upper.add(new THREE.SphereGeometry(20.5, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.56), look.hair, [0, 74, -2]);
  if (look.tail) upper.ball(8, [0, 76, -22], look.hair, { seg: 10, scale: [1, 1.3, 1] });
  for (const x of [-7, 7]) upper.ball(2.3, [x, 71, 17.5], "#2a2f36", { seg: 8 });
  arm.box([12, 46, 13], [0, -22, 0], look.shirt);
  arm.ball(7, [0, -48, 0], skin, { seg: 10 });
  return { lower: lower.build(), upper: upper.build(), arm: arm.build() };
}

export type StudentSpot = { desk: number; look: Look; phase: number };

/** 앉은 학생 한 명 (의자 자리에 앉아 책상을 본다) */
export function Student({ spot, live }: { spot: StudentSpot; live: Live }) {
  const seat = seatOf(spot.desk);
  const geo = useMemo(() => studentGeo(spot.look), [spot.look]);
  useEffect(() => () => { geo.lower.dispose(); geo.upper.dispose(); geo.arm.dispose(); }, [geo]);
  const upper = useRef<THREE.Group>(null), arms = useRef<(THREE.Group | null)[]>([]);
  const st = useRef({ react: 0, dark: 0 });
  // 창이 있는 쪽 팔로 가린다 (+1 이면 +x 팔). 창을 등지거나 마주 보면 아무 팔이나
  const side = Math.sin(seat.yaw) > 0.5 ? 1 : Math.sin(seat.yaw) < -0.5 ? -1 : spot.desk % 2 ? 1 : -1;
  const beam = useMemo(() => inBeam(seat.at[0], 105, seat.at[1]), [seat.at]);
  useFrame((_, raw) => {
    const dt = Math.min(raw, 0.05), s = st.current, t = live.t + spot.phase;
    // 햇빛 줄기 안에 앉은 학생이 먼저, 더 크게 눈부셔한다
    s.react = ease(s.react, smooth((live.glare * (0.75 + 0.5 * beam) - 0.26) / 0.22), dt, 4);
    s.dark = ease(s.dark, smooth((0.27 - live.room) / 0.09), dt, 2.5);
    if (upper.current) {
      upper.current.rotation.x = 0.06 + s.dark * 0.3 + Math.sin(t * 0.9) * 0.02 - s.react * 0.05;
      upper.current.rotation.y = Math.sin(t * 0.37) * 0.1 * (1 - s.react) - s.react * 0.3 * side;
      upper.current.rotation.z = s.react * 0.1 * side;
    }
    for (let k = 0; k < arms.current.length; k++) {
      const a = arms.current[k];
      if (!a) continue;
      const mine = (k ? 1 : -1) === side;
      const write = mine ? 0 : Math.sin(t * 7) * 0.035 * (1 - s.react);
      a.rotation.x = lerp(-1.36 + write - s.dark * 0.18, mine ? -2.5 : -1.36, s.react);
      a.rotation.z = lerp(write * 0.8, mine ? -0.52 * side : 0, s.react);
    }
  });
  const P = PAINT();
  return (
    <group position={[seat.at[0], 0, seat.at[1]]} rotation={[0, seat.yaw, 0]} scale={0.9}>
      <mesh geometry={geo.lower} material={P} receiveShadow />
      <group ref={upper} position={[0, 46, 0]}>
        <mesh geometry={geo.upper} material={P} receiveShadow />
        {[-1, 1].map((sx, k) => (
          <group key={sx} ref={(g) => { arms.current[k] = g; }} position={[sx * 27, 44, 0]}>
            <mesh geometry={geo.arm} material={P} />
          </group>
        ))}
      </group>
    </group>
  );
}

/** 말풍선: 늘 카메라를 본다. show 가 0 이면 사라진다 */
export function Bubble({ text, at, live, show }: { text: string; at: [number, number, number]; live: Live; show(l: Live): number }) {
  const g = useRef<THREE.Group>(null), v = useRef(0), tmp = useMemo(() => new THREE.Vector3(), []);
  useFrame(({ camera }, raw) => {
    const dt = Math.min(raw, 0.05);
    v.current = ease(v.current, show(live) > 0.5 ? 1 : 0, dt, 7);
    if (!g.current) return;
    // 카메라가 바로 앞까지 오면 작아진다 (화면을 가리지 않게)
    const near = smooth((g.current.getWorldPosition(tmp).distanceTo(camera.position) - 160) / 260);
    g.current.visible = v.current * near > 0.02;
    g.current.quaternion.copy(camera.quaternion);
    g.current.scale.setScalar(v.current * near * (1 + Math.sin(live.t * 4) * 0.03));
    g.current.position.y = at[1] + Math.sin(live.t * 2.2) * 1.5;
  });
  const edge = mat("#3a4654", { rough: 0.6 });
  return (
    <group ref={g} position={at} visible={false}>
      <mesh material={edge} position={[0, 0, -0.6]} raycast={() => null}><planeGeometry args={[104, 38]} /></mesh>
      <mesh material={edge} position={[0, -20, -0.6]} rotation={[0, 0, Math.PI / 4]} raycast={() => null}><planeGeometry args={[14, 14]} /></mesh>
      <Label text={text} w={98} h={32} at={[0, 0, 0]} glow={0.35} />
    </group>
  );
}

/** 선생님: 칠판 앞을 오가다 멈춰서 설명한다 (손을 든다) */
export function Teacher({ live }: { live: Live }) {
  const g = useRef<THREE.Group>(null), gait = useRef<Gait>({ speed: 0, wave: 0 });
  const st = useRef({ z: 40, goal: 110, wait: 3, yaw: Math.PI / 2 });
  useLayoutEffect(() => {
    // 교실 안은 지붕 그늘 속이라 해 그림자를 따로 그리지 않는다
    g.current?.traverse((o) => { o.castShadow = false; });
  }, []);
  useFrame((_, raw) => {
    const dt = Math.min(raw, 0.05), s = st.current;
    let yawGoal = Math.PI / 2;
    if (s.wait > 0) {
      s.wait -= dt;
      gait.current.speed = 0;
      // 멈춰 선 동안: 칠판을 가리키다 내린다. 햇빛이 눈부시면 손을 더 높이 들어 가린다
      gait.current.wave = Math.max(0.3 + 0.12 * Math.sin(live.t * 1.3), smooth((live.glare - 0.55) / 0.2) * 0.86);
      if (s.wait <= 0) s.goal = s.goal > 0 ? -110 : 110;
    } else {
      const dir = Math.sign(s.goal - s.z);
      s.z += dir * 34 * dt;
      gait.current.speed = 34;
      gait.current.wave = 0;
      yawGoal = dir > 0 ? 0 : Math.PI;
      if ((s.goal - s.z) * dir <= 0) s.wait = 5 + Math.random() * 3;
    }
    s.yaw = ease(s.yaw, yawGoal, dt, 5);
    if (g.current) { g.current.position.z = s.z; g.current.rotation.y = s.yaw; }
  });
  return (
    <group ref={g} position={[ROOM.x0 + 78, 0, 40]}>
      <Person look={{ shirt: "#f3a08c", pants: PAL.navy, hair: "#4a3528" }} gait={gait} scale={1.12} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 1.2, 0]} material={mat("#3a2a1c", { opacity: 0.2 })} renderOrder={2} raycast={() => null}><circleGeometry args={[30, 20]} /></mesh>
    </group>
  );
}
