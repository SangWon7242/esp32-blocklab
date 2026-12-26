import { useMemo, useRef, type RefObject } from "react";
import * as THREE from "three";
import { PAL, Person, type Gait, type PersonLook } from "../../kit";
import { newBodies, resetBodies, ROUTES, stepCrowd } from "./crowd";
import { useStep, type FireState } from "./layout";

/*
 * 집과 학교에 있는 사람들을 그린다. 어디로 걷는지는 crowd.ts 가 정한다 (경보를 알아채면 모이는 곳으로, 끝나면 돌아온다).
 */

/** 차림 (crowd.ts 의 ROUTES 와 같은 차례) */
const CAST: { look: PersonLook; scale: number }[] = [
  { look: { shirt: PAL.orange, pants: PAL.navy }, scale: 1.1 },
  { look: { shirt: PAL.yellow, pants: PAL.blue, cap: PAL.red }, scale: 0.84 },
  { look: { shirt: PAL.green, pants: "#6b5b4b", hair: "#b9b4ab" }, scale: 1.06 },
  { look: { shirt: PAL.pink, pants: PAL.navy, bag: PAL.blue }, scale: 0.86 },
  { look: { shirt: "#7a68c2", pants: PAL.dark }, scale: 1.12 },
  { look: { shirt: PAL.green, pants: PAL.navy, bag: PAL.red }, scale: 0.85 },
  { look: { shirt: PAL.blue, pants: "#6b5b4b", bag: PAL.yellow, cap: PAL.yellow }, scale: 0.88 },
];

/** 소방관: 소방차가 닿으면 내려서 불을 끄고 돌아간다 (어디로 걷는지는 logic.ts 의 stepCrew). 타고 있는 동안에는 보이지 않는다 */
export function Firefighter({ st }: { st: FireState }) {
  const g = useRef<THREE.Group>(null);
  const gait = useMemo(() => ({ current: { speed: 0, wave: 0 } as Gait }), []);
  useStep(st, () => {
    const c = st.crew;
    // 멈춘 동안에는 그 자리에 선다 (걸음도 멈춘다)
    gait.current.speed = st.live ? c.speed : 0;
    if (!g.current) return;
    g.current.visible = c.mode !== "ride";
    g.current.position.set(c.x, 0, c.z);
    g.current.rotation.y = c.rot;
  });
  return (
    <group ref={g} visible={false}>
      <Person look={{ shirt: "#d9480f", pants: "#2b3138", cap: PAL.yellow }} scale={1.16} gait={gait} />
    </group>
  );
}

export function People({ st, hasDoor }: { st: FireState; hasDoor: RefObject<boolean> }) {
  const groups = useRef<(THREE.Group | null)[]>([]);
  const gaits = useMemo(() => CAST.map(() => ({ current: { speed: 0, wave: 0 } as Gait })), []);
  const bodies = useMemo(newBodies, []);
  const epoch = useRef(st.epoch);

  useStep(st, (dt) => {
    // 새 판이면 모두 제자리에서 다시 시작한다
    if (epoch.current !== st.epoch) { epoch.current = st.epoch; resetBodies(bodies); }
    stepCrowd(bodies, st, dt, hasDoor.current === true);
    for (let i = 0; i < bodies.length; i++) {
      const p = bodies[i], g = groups.current[i], gait = gaits[i].current;
      gait.speed = p.speed;
      gait.wave = p.wave > 0 ? 1 : 0;
      if (g) { g.position.set(p.x, 0, p.z); g.rotation.y = p.rot; }
    }
  });

  return (
    <>
      {CAST.map((w, i) => (
        <group key={i} ref={(g) => { groups.current[i] = g; }} position={[ROUTES[i].a[0], 0, ROUTES[i].a[1]]} rotation={[0, ROUTES[i].fa, 0]}>
          <Person look={w.look} scale={w.scale} gait={gaits[i]} />
        </group>
      ))}
    </>
  );
}
