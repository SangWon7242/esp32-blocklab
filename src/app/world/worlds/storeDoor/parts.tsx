import { useEffect, useMemo, useRef, type RefObject } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { simOut } from "../../../track/wiring3d/diorama/common";
import { useTick } from "../../api";
import { Box, Car, Cyl, Label, PAL, mat } from "../../kit";
import { CONE, DOOR_H, LEAF, SENSOR } from "./sense";
import { CREAM, SIGN } from "./town";

/*
 * 자동문의 움직이는 조각과 장치: 유리 문짝 · 초음파 센서 · 문 위 화면(OLED) · 센서가 보는 범위 · 점원 · 지나가는 자동차.
 * 문짝의 자리는 장면(storeDoor.tsx)이 서보 각도를 읽어 정한다 — 여기서는 모양만 만든다.
 */

/** 문짝 틀: 네 변과 가운데 손잡이 띠를 한 덩이로 */
function leafFrame(): THREE.BufferGeometry {
  const w = LEAF - 1, h = DOOR_H, bar = 4.5, d = 4;
  const part = (bw: number, bh: number, x: number, y: number) => new THREE.BoxGeometry(bw, bh, d).translate(x, y, 0);
  const geo = mergeGeometries([
    part(bar, h, -w / 2 + bar / 2, h / 2), part(bar, h, w / 2 - bar / 2, h / 2),
    part(w, bar, 0, h - bar / 2), part(w, 11, 0, 5.5), part(w, 6, 0, 98),
  ]);
  return geo ?? new THREE.BoxGeometry(w, h, d);
}

/** 유리 미닫이문 두 짝. 닫히면 가운데에서 만난다. left · right 는 장면이 x 를 고친다 */
export function Doors({ left, right }: { left: RefObject<THREE.Group | null>; right: RefObject<THREE.Group | null> }) {
  const frame = useMemo(leafFrame, []);
  useEffect(() => () => frame.dispose(), [frame]);
  const glass = mat(PAL.glass, { opacity: 0.36, rough: 0.08, metal: 0.1 }), rim = mat(SIGN, { rough: 0.5, metal: 0.2 });
  return (
    <>
      {[left, right].map((ref, k) => (
        <group key={k} ref={ref} position={[(k ? 1 : -1) * (LEAF / 2), 0, -6]}>
          <mesh geometry={frame} material={rim} castShadow />
          <mesh position={[0, DOOR_H / 2, 0]} material={glass} raycast={() => null}><boxGeometry args={[LEAF - 8, DOOR_H - 12, 1.2]} /></mesh>
          <Label text="자동문" w={34} h={12} at={[0, 136, 2.4]} bg={SIGN} fg={CREAM} />
        </group>
      ))}
    </>
  );
}

/** 초음파 센서: 문틀 기둥에 가슴 높이로 붙어 길 쪽(+z)을 똑바로 본다 (잘 보이게 실물보다 크게 그렸다) */
export function Sensor() {
  const eye = mat("#cfd4da", { rough: 0.3, metal: 0.7 }), pupil = mat("#22262b", { rough: 0.6 });
  return (
    <group position={SENSOR}>
      <Box size={[20, 12, 3]} at={[0, 0, -3.4]} mat={mat("#2f6fb5", { rough: 0.6 })} cast={false} />
      {[-5, 5].map((x) => (
        <group key={x}>
          <Cyl r={4} h={4} at={[x, 0, -0.6]} rot={[Math.PI / 2, 0, 0]} mat={eye} seg={16} />
          <Cyl r={2.6} h={0.6} at={[x, 0, 1.5]} rot={[Math.PI / 2, 0, 0]} mat={pupil} seg={12} />
        </group>
      ))}
    </group>
  );
}

/** 문 위 화면: OLED 에 적힌 두 줄을 그대로 보여 준다 (실행하지 않으면 꺼져 있다) */
export function OledBoard({ at }: { at: [number, number, number] }) {
  const { tex, m, draw } = useMemo(() => {
    const cv = document.createElement("canvas");
    cv.width = 512; cv.height = 128;
    const g = cv.getContext("2d")!;
    const t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    const paint = (lines: string[] | null) => {
      g.fillStyle = "#0a1017"; g.fillRect(0, 0, 512, 128);
      if (lines) {
        g.fillStyle = "#c9f4ff"; g.textAlign = "center"; g.textBaseline = "middle";
        lines.slice(0, 2).forEach((l, k) => {
          let size = 50;
          g.font = `700 ${size}px ui-monospace, Menlo, Consolas, monospace`;
          while (size > 20 && g.measureText(l).width > 480) { size -= 2; g.font = `700 ${size}px ui-monospace, Menlo, Consolas, monospace`; }
          g.fillText(l, 256, 34 + k * 60);
        });
      }
      t.needsUpdate = true;
    };
    paint(null);
    const material = new THREE.MeshBasicMaterial({ map: t });
    material.userData.outlineParameters = { visible: false };
    return { tex: t, m: material, draw: paint };
  }, []);
  useEffect(() => () => { tex.dispose(); m.dispose(); }, [tex, m]);
  // 지금 그려 둔 글 (그리는 두 줄만 견준다 — 매 화면 줄을 이어 붙여 새 글자를 만들지 않는다)
  const shown = useRef({ on: false, a: "", b: "" });
  useTick((s) => {
    const lines = simOut(s)?.oled ?? null, k = shown.current, a = lines?.[0] ?? "", b = lines?.[1] ?? "";
    if ((lines !== null) === k.on && a === k.a && b === k.b) return;
    k.on = lines !== null; k.a = a; k.b = b;
    draw(lines);
  });
  return <mesh position={at} material={m} raycast={() => null}><planeGeometry args={[116, 29]} /></mesh>;
}

/** 센서가 보는 범위 (바닥의 부채꼴 · 50cm 마다 눈금) 와 지금 잰 거리에 뜨는 줄 */
export function Beam({ arc }: { arc: RefObject<THREE.Mesh | null> }) {
  const R = 322, W = 204;
  const { tex, m, line } = useMemo(() => {
    const cv = document.createElement("canvas");
    cv.width = 324; cv.height = 512;
    const g = cv.getContext("2d")!, k = 512 / R, cx = 162;
    const fan = (r: number) => { g.beginPath(); g.moveTo(cx, 0); g.arc(cx, 0, r * k, Math.PI / 2 - CONE, Math.PI / 2 + CONE); g.closePath(); };
    const fill = g.createLinearGradient(0, 0, 0, 512);
    fill.addColorStop(0, "rgba(47,111,181,0.26)"); fill.addColorStop(1, "rgba(47,111,181,0.07)");
    fan(R - 2); g.fillStyle = fill; g.fill();
    g.strokeStyle = "rgba(47,111,181,0.5)"; g.lineWidth = 2; g.stroke();
    g.font = "700 19px Pretendard, system-ui, sans-serif"; g.textAlign = "center"; g.textBaseline = "bottom";
    for (let d = 50; d <= 300; d += 50) {
      g.setLineDash([7, 6]);
      g.beginPath(); g.arc(cx, 0, d * k, Math.PI / 2 - CONE, Math.PI / 2 + CONE); g.strokeStyle = "rgba(31,79,133,0.7)"; g.stroke();
      g.setLineDash([]);
      g.fillStyle = "rgba(31,79,133,0.92)"; g.fillText(String(d), cx, d * k - 3);
    }
    const t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    const floor = new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    const hit = new THREE.MeshBasicMaterial({ color: "#e8590c", transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
    floor.userData.outlineParameters = { visible: false }; hit.userData.outlineParameters = { visible: false };
    return { tex: t, m: floor, line: hit };
  }, []);
  useEffect(() => () => { tex.dispose(); m.dispose(); line.dispose(); }, [tex, m, line]);
  return (
    <>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[SENSOR[0], 2, SENSOR[2] + R / 2]} material={m} raycast={() => null} renderOrder={2}><planeGeometry args={[W, R]} /></mesh>
      <mesh ref={arc} rotation={[-Math.PI / 2, 0, 0]} position={[SENSOR[0], 2.5, SENSOR[2]]} material={line} visible={false} raycast={() => null} renderOrder={3}>
        <ringGeometry args={[0.965, 1, 24, 1, -Math.PI / 2 - CONE, CONE * 2]} />
      </mesh>
    </>
  );
}

/** 계산대의 점원 (가게 안이라 그림자 없이 가볍게 그린다). 가끔 고개를 돌린다 */
export function Clerk({ at, rotY }: { at: [number, number, number]; rotY: number }) {
  const g = useRef<THREE.Group>(null), head = useRef<THREE.Group>(null), t = useRef(0);
  useFrame((_, raw) => {
    t.current += Math.min(raw, 0.05);
    if (g.current) g.current.rotation.y = rotY + Math.sin(t.current * 0.5) * 0.12;
    if (head.current) head.current.rotation.y = Math.sin(t.current * 0.8 + 1) * 0.35;
  });
  const shirt = mat(CREAM), apron = mat(SIGN), skin = mat(PAL.skin, { rough: 0.7 }), hair = mat(PAL.hair, { rough: 0.9 }), dark = mat("#2a2f36", { rough: 0.4 });
  return (
    <group ref={g} position={at} rotation={[0, rotY, 0]}>
      <Box size={[30, 62, 20]} at={[0, 33, 0]} mat={mat(PAL.navy)} cast={false} />
      <Box size={[42, 50, 26]} at={[0, 90, 0]} mat={shirt} cast={false} />
      <Box size={[34, 40, 3]} at={[0, 84, 13.5]} mat={apron} cast={false} />
      {[-27, 27].map((x) => <Box key={x} size={[12, 44, 13]} at={[x, 90, 2]} mat={shirt} cast={false} />)}
      <group ref={head} position={[0, 136, 0]}>
        <mesh material={skin} raycast={() => null}><sphereGeometry args={[19, 20, 14]} /></mesh>
        <mesh position={[0, 4, -2]} material={hair} raycast={() => null}><sphereGeometry args={[20.5, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.56]} /></mesh>
        <mesh position={[0, 15, 0]} material={apron} raycast={() => null}><cylinderGeometry args={[20, 21, 7, 16]} /></mesh>
        {[-7, 7].map((x) => <mesh key={x} position={[x, 1, 17.5]} material={dark} raycast={() => null}><sphereGeometry args={[2.3, 8, 6]} /></mesh>)}
      </group>
    </group>
  );
}

/** 모퉁이 옆 찻길을 가끔 지나가는 자동차 두 대 (센서가 닿지 않는 먼 길이다) */
export function Traffic() {
  const cars = useRef<(THREE.Group | null)[]>([]);
  const speedA = useRef(0), speedB = useRef(0);
  const st = useRef([{ z: -520, wait: 0, dir: 1, v: 470 }, { z: 0, wait: 7, dir: -1, v: 430 }]);
  useFrame((_, raw) => {
    const dt = Math.min(raw, 0.05);
    for (let k = 0; k < st.current.length; k++) {
      const c = st.current[k], g = cars.current[k];
      if (!g) continue;
      if (c.wait > 0) {
        c.wait -= dt;
        g.visible = false;
        if (c.wait <= 0) c.z = -c.dir * 1500;
        continue;
      }
      c.z += c.dir * c.v * dt;
      g.visible = true;
      g.position.z = c.z;
      (k ? speedB : speedA).current = c.v;
      if (c.z * c.dir > 1500) c.wait = 6 + ((k * 3.7 + Math.abs(c.z)) % 5);
    }
  });
  return (
    <>
      <group ref={(g) => { cars.current[0] = g; }} position={[556, -10, -520]} rotation={[0, -Math.PI / 2, 0]}><Car look={{ color: PAL.yellow }} speed={speedA} /></group>
      <group ref={(g) => { cars.current[1] = g; }} position={[724, -10, 1500]} rotation={[0, Math.PI / 2, 0]} visible={false}><Car look={{ color: "#4f9fd0", kind: "van" }} speed={speedB} /></group>
    </>
  );
}
