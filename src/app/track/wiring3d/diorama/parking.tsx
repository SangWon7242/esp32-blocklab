import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { CarModel, toyCarMats } from "../carModel";
import { Box, Cyl, Part } from "../kit";
import { noOutline, toon, toonOwn } from "../materials";
import { useViewerApi } from "../store";
import { ease, rgbOf, simOut } from "./common";
import { Sign } from "./pieces";
import { partOf, Slider } from "./controls";

/*
 * 46장 주차장 빈자리 안내: 두 칸짜리 장난감 주차장.
 * 1번 칸(왼쪽) 끝 벽에는 초음파 센서 — 빨간 차를 벽 쪽으로 끌면 거리가 줄고, 10cm 안이면 차가 있다고 본다.
 * 2번 칸(오른쪽) 끝 벽에는 장애물 감지 센서 — 파란 차를 누르면 칸에 들어가거나 나온다(센서 앞에 차가 있으면 0).
 * 입구의 안내판: 숫자 화면(TM1637 글자 그대로)과 RGB 등(초록 = 빈자리 있음, 빨강 = 꽉 참).
 */
export const PARKING_ROOM = { w: 260, d: 200 };

const WALL_Z = -80; // 끝 벽 앞면
const SPOT1_X = -70, SPOT2_X = 10; // 칸 가운데
const SPOT_W = 70, SPOT_D = 120;

/** 장난감 차: 앞(-z)이 원점, 뒤로(+z) 길이 60 */
function ToyCar({ color }: { color: string }) {
  const body = useRef<THREE.Group>(null);
  const wheels = useRef<(THREE.Group | null)[]>([]);
  const point = useMemo(() => new THREE.Vector3(), []);
  useFrame(() => {
    const car = body.current;
    if (!car) return;
    // 고정된 월드에서 이동 거리만큼 바퀴를 회전한다.
    car.getWorldPosition(point);
    for (const wheel of wheels.current) if (wheel) wheel.rotation.z = point.z / (32 * 60 / 380);
  });
  return (
    <group ref={body} position={[0, 0, 30]} rotation={[0, Math.PI / 2, 0]} scale={60 / 380}>
      <CarModel wheels={wheels} mats={toyCarMats(color)} />
    </group>
  );
}

/** 숫자 화면: 시뮬레이션 TM1637 네 칸 글자를 빨간 글씨로 (앞이 +z) */
function LiveTm({ w, h, at }: { w: number; h: number; at: [number, number, number] }) {
  const api = useViewerApi();
  const tm = useMemo(() => {
    const cv = document.createElement("canvas");
    cv.width = 256; cv.height = 96;
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    return { cv, tex, mat: noOutline(new THREE.MeshBasicMaterial({ map: tex })), text: "\0" };
  }, []);
  useEffect(() => () => { tm.tex.dispose(); tm.mat.dispose(); }, [tm]);
  useFrame(() => {
    const s = api.getState();
    const text = simOut(s)?.tm ?? "";
    if (text === tm.text) return;
    tm.text = text;
    const g = tm.cv.getContext("2d");
    if (!g) return;
    g.fillStyle = "#15181c"; g.fillRect(0, 0, 256, 96);
    g.fillStyle = "#ff4d4f"; g.font = "700 72px ui-monospace, Menlo, monospace"; g.textAlign = "center"; g.textBaseline = "middle";
    g.fillText(text.padStart(4, " ").replace(/ /g, "\u2007"), 128, 52);
    tm.tex.needsUpdate = true;
    s.invalidate();
  });
  return <mesh position={at} material={tm.mat} raycast={() => null}><planeGeometry args={[w, h]} /></mesh>;
}

/** 2번 칸의 차: 누르면 칸에 들어가거나 나온다. 장애물 감지 센서 입력을 매 화면 맞춘다 */
function ClickCar() {
  const api = useViewerApi();
  const g = useRef<THREE.Group>(null);
  const parked = useRef(false);
  const z = useRef(40);
  const toggle = () => {
    parked.current = !parked.current;
    const s = api.getState(), part = partOf(s, "obstacle");
    if (s.sim && !s.world?.real && part !== undefined) s.sim.inputs.obstacle[part] = parked.current;
    api.getState().invalidate();
  };
  useFrame((_, dt) => {
    const s = api.getState();
    const part = partOf(s, "obstacle");
    if (s.sim && part !== undefined) {
      if (s.world) parked.current = !!s.sim.inputs.obstacle[part];
      else s.sim.inputs.obstacle[part] = parked.current;
    }
    const goal = parked.current ? WALL_Z + 8 : 40;
    const before = z.current;
    z.current = ease(z.current, goal, dt, 4);
    if (g.current) g.current.position.z = z.current;
    if (Math.abs(z.current - before) > 1e-3) s.invalidate();
  });
  return (
    <group ref={g} position={[SPOT2_X, 0, 40]}>
      <Part id="site-car-2" label="2번 칸 차" text="누르면 2번 칸에 들어가거나 나와요. 센서 앞에 차가 있으면 장애물 감지 센서 값이 0 이 돼요." card={false} lift={false} glow={false} onPick={toggle}>
        <ToyCar color="#1c7ed6" />
      </Part>
    </group>
  );
}

export function ParkingLot() {
  const api = useViewerApi();
  const lamp = useMemo(() => toonOwn({ color: "#343a40", emissive: "#2fd158", emissiveIntensity: 0 }), []);
  useEffect(() => () => lamp.dispose(), [lamp]);
  useFrame(() => {
    const [r, gr] = rgbOf(api.getState());
    lamp.emissive.setRGB(r, gr, 0);
    lamp.emissiveIntensity = Math.max(r, gr) > 0.05 ? 2 : 0;
  });
  const line = toon("#f8f9fa", { outline: false });
  return (
    <group>
      {/* 바닥 · 끝 벽 · 칸 선 */}
      <Box size={[PARKING_ROOM.w, 3, PARKING_ROOM.d]} at={[0, -1.5, 0]} mat={toon("#868e96")} />
      <Box size={[170, 30, 6]} at={[-30, 15, WALL_Z - 3]} mat={toon("#ced4da")} />
      {[SPOT1_X - SPOT_W / 2, SPOT1_X + SPOT_W / 2, SPOT2_X + SPOT_W / 2].map((x) => (
        <Box key={x} size={[2, 0.6, SPOT_D]} at={[x, 0.3, WALL_Z + SPOT_D / 2]} mat={line} cast={false} />
      ))}
      <Sign w={22} h={10} at={[SPOT1_X - 26, 6, WALL_Z + SPOT_D - 6]} paint={(g, cw, ch) => { g.fillStyle = "#fff"; g.font = `700 ${Math.round(ch * 0.8)}px system-ui`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("1", cw / 2, ch / 2); }} />
      <Sign w={22} h={10} at={[SPOT2_X + 26, 6, WALL_Z + SPOT_D - 6]} paint={(g, cw, ch) => { g.fillStyle = "#fff"; g.font = `700 ${Math.round(ch * 0.8)}px system-ui`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("2", cw / 2, ch / 2); }} />
      {[[SPOT1_X, 1], [SPOT2_X, 2]].map(([x, n]) => (
        <group key={n} position={[x, 0, -85]}>
          <Cyl r={1.7} h={45} at={[0, 22.5, 0]} mat={toon("#344455")} />
          <Box at={[0, 46, 0]} size={[25, 18, 3]} mat={toon("#205583")} />
          <Sign w={23} h={16} at={[0, 46, 1.7]} paint={(g,w,h) => {
            g.fillStyle = "#fff"; g.textAlign = "center"; g.font = "bold 116px sans-serif";
            g.fillText("P" + n, w / 2, h * .74);
          }} />
        </group>
      ))}
      {/* 1번 칸 끝 벽의 초음파 센서 */}
      <Box size={[26, 12, 3]} at={[SPOT1_X, 14, WALL_Z + 1.5]} mat={toon("#2f9e44")} />
      {[-6.5, 6.5].map((dx) => <Cyl key={dx} r={4.5} h={5} at={[SPOT1_X + dx, 14, WALL_Z + 5]} rot={[Math.PI / 2, 0, 0]} mat={toon("#adb5bd")} seg={18} />)}
      {/* 2번 칸 끝 벽의 장애물 감지 센서 */}
      <Box size={[16, 10, 2]} at={[SPOT2_X, 12, WALL_Z + 1]} mat={toon("#1864ab")} />
      <Cyl r={2.5} h={6} at={[SPOT2_X - 4, 12, WALL_Z + 5]} rot={[Math.PI / 2, 0, 0]} mat={toon("#e7f5ff")} seg={14} />
      <Cyl r={2.5} h={6} at={[SPOT2_X + 4, 12, WALL_Z + 5]} rot={[Math.PI / 2, 0, 0]} mat={toon("#212529")} seg={14} />
      {/* 1번 칸 차: 벽 쪽으로 끌면 가까워진다 (1cm = 2) */}
      <group position={[SPOT1_X, 0, 0]}>
        <Slider sensor={WALL_Z + 6} start={WALL_Z + 6 + 60} min={WALL_Z + 6 + 4} max={70} perCm={2} label="1번 칸 차" text="벽 쪽으로 끌어 보세요. 10cm 안에 들어오면 1번 칸에 차가 있다고 봐요." tagY={54} tagX={-42} speed={100}>
          <ToyCar color="#e03131" />
        </Slider>
      </group>
      <ClickCar />
      {/* 입구 안내판: 숫자 화면 + RGB 등 */}
      <Cyl r={2.5} h={54} at={[100, 27, 70]} mat={toon("#495057")} seg={12} />
      <Box size={[66, 42, 4]} at={[100, 74, 70]} mat={toon("#f8f9fa")} />
      <Sign w={50} h={10} at={[100, 88, 72.2]} paint={(g, cw, ch) => { g.fillStyle = "#212529"; g.font = `700 ${Math.round(ch * 0.75)}px system-ui`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("빈자리", cw / 2, ch / 2 + 1); }} />
      <LiveTm w={42} h={17} at={[92, 70, 72.2]} />
      <Cyl r={6} h={3} at={[122, 70, 72.5]} rot={[Math.PI / 2, 0, 0]} mat={lamp} seg={20} />
    </group>
  );
}
