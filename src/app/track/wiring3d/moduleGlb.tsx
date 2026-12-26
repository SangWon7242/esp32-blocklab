import { useEffect, useMemo, type ReactNode } from "react";
import { useGLTF } from "@react-three/drei";
import * as THREE from "three";
import { noOutline } from "./materials";

/*
 * 모듈 실물 모델 — 선생님이 다시 모델링한 HC-SR04 초음파 센서 · SG90 서보 · 조도 센서 모듈 · RGB LED 모듈 (public/blocklab/models/, mm, Z 위).
 * 모델은 한 번 받아 두고 화면마다 메시를 복제한다. 자리 · 세우기 · 움직임(서보 팔)은 부르는 쪽(parts.tsx)이 정한다.
 */
const BASE = `${import.meta.env.BASE_URL ?? "/"}blocklab/models/`;
export const SONAR_URL = `${BASE}hc_sr04.glb`;
export const SERVO_URL = `${BASE}sg90_servo.glb`;

/** HC-SR04 (mm): 기판 45 × 20, 핀 쪽 가장자리 y = -10, 눈(캔) 가운데 y = 0.5, 캔 윗면 z = 13.6 */
export const SONAR_MM = { w: 45, pinEdge: -10, eyeY: 0.5, canTop: 13.6 } as const;
/** SG90 (mm): 몸통 길이 32.2, 축 가운데 x = 5.2, 축 윗면 z = 29.9, 선이 나오는 높이 z = 4 */
export const SERVO_MM = { len: 32.2, shaftX: 5.2, shaftTop: 29.9, wireZ: 4 } as const;

/** 조도 센서 모듈 (SolidCraft ldr_light_sensor_module.sc 에서 내보냄) */
export const LDR_URL = `${BASE}ldr_light_sensor_module.glb`;
/**
 * 조도 센서 모듈(LM393 · 4핀, mm): 기판 32 × 14 × 1.6, 기판 가운데가 원점. 핀(ㄱ자 헤더)은 −x 끝, 포토레지스터는 +x 끝에서 바깥으로.
 * 포토레지스터 머리 가운데 x = 20.45, 윗면 z = 6.75.
 * 부품 자리는 실물과 같다: 핀을 왼쪽으로 놓으면 위(+y)부터 AO DO GND VCC — DO LED · LM393 은 AO 쪽, PWR LED · 가변저항은 VCC 쪽.
 * 앞 · 뒤 실크 글자(핀 이름 AO DO GND VCC, DO-LED, PWR-LED 등)와 뒷면 납땜 자국이 있다. 핀 · 다리 끝은 뒷면 아래로 0.8mm 까지
 */
export const LDR_MM = { len: 32, pcbTop: 1.6, headX: 20.45, headTop: 6.75 } as const;

/** RGB LED 모듈 (SolidCraft rgb_led_module.sc 에서 내보냄) */
export const RGBMOD_URL = `${BASE}rgb_led_module.glb`;
/**
 * RGB LED 모듈(공통 음극 · 4핀, mm): 기판 18.5 × 20 × 1.6, 기판 가운데가 원점. 핀(ㄱ자 헤더)은 +y 끝, 핀 간격 2.54 (x = −3.81 R · −1.27 G · 1.27 B · 3.81 −).
 * 가운데 5mm LED (가운데 y = 0.5): 받침 반지름 2.9 · z 3.6~4.6, 몸통 반지름 2.5 · z 4.6~9.2, 둥근 머리 반지름 2.5.
 * 칩 저항 셋(R1 · R2 · R3)이 기판에 있고, 실크 글자는 핀 이름(R G B -)과 "RGB" — 핀을 아래(앞)로 두면 바로 읽힌다(왼→오 − B G R).
 */
export const RGBMOD_MM = { w: 18.5, pcbTop: 1.6, ledY: 0.5, flange: { r: 2.9, z0: 3.6, z1: 4.6 }, body: { r: 2.5, z1: 9.2 } } as const;

/** 모델의 메시를 이름 조건으로 골라 복제(외곽선 끔). swap: 메시 이름 → 바꿔 끼울 재질 (켜지는 불처럼 화면이 색을 바꾸는 것) */
function useGlbMeshes(url: string, keep: (name: string) => boolean, swap?: Record<string, THREE.Material>) {
  const gltf = useGLTF(url);
  const meshes = useMemo(() => {
    const root = gltf.scene.children[0] ?? gltf.scene;
    const out: THREE.Object3D[] = [];
    for (const child of root.children) {
      if (!keep(child.name)) continue;
      const c = child.clone(true);
      const own = swap?.[child.name];
      c.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh) return;
        m.castShadow = true;
        m.receiveShadow = true;
        if (own) m.material = own;
        (Array.isArray(m.material) ? m.material : [m.material]).forEach((mat) => {
          noOutline(mat);
          // 글자 · 배선 무늬 텍스처: 비스듬히 봐도 또렷하게
          const map = (mat as THREE.MeshStandardMaterial).map;
          if (map && map.anisotropy < 8) { map.anisotropy = 8; map.needsUpdate = true; }
        });
      });
      out.push(c);
    }
    return out;
    // keep 은 부르는 쪽 상수
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gltf, swap]);
  useEffect(() => () => { /* 지오메트리 · 재질은 모델과 함께 쓴다(복제는 얕다) */ }, [meshes]);
  return meshes;
}

/**
 * 초음파 센서 판 · 눈 · 수정 · 글자(핀 · 헤더는 빼고 — 선이 꽂히는 핀은 parts.tsx 의 ModuleBase 가 그린다).
 * 세운 판 안의 좌표(parts.tsx Ultrasonic 의 안쪽 그룹: 판이 바닥에 누운 꼴, 눈은 −y 쪽)에 둔다.
 * pinEdgeZ: 핀 쪽 가장자리 z, grow: 판이 그 가장자리에서 z 가 커지는 쪽(1)인지 작아지는 쪽(-1)인지, cx: 가운데 x, s: 배율
 */
export function SonarGlbBody({ cx, pinEdgeZ, grow, s }: { cx: number; pinEdgeZ: number; grow: 1 | -1; s: number }) {
  const meshes = useGlbMeshes(SONAR_URL, (n) => !/^SR04_(Pin|Header)/.test(n));
  // 모델 z(위) → 안쪽 −y(눈 쪽), 모델 y → 가장자리에서 grow 쪽. grow = -1 은 거울(음수 배율) — three 가 면 방향을 맞춰 그린다
  const c = pinEdgeZ - grow * SONAR_MM.pinEdge * s;
  return (
    <group position={[cx, 0, c]} rotation={[grow > 0 ? Math.PI / 2 : -Math.PI / 2, 0, 0]} scale={[s, s, grow > 0 ? s : -s]}>
      {meshes.map((m) => <primitive key={m.uuid} object={m} />)}
    </group>
  );
}

/**
 * 조도 센서 모듈 기판 · 부품 · 포토레지스터(헤더 · 핀은 빼고 — 선이 꽂히는 핀은 parts.tsx 의 ModuleBase 가 그린다).
 * 기판 가운데 (x, z), 바닥에 눕힌다. face: 핀이 향하는 쪽 (−1: −z 쪽 = 그림 위, 1: +z 쪽 = 그림 아래), s: 배율
 */
export function LdrGlbBody({ x, z, face, s }: { x: number; z: number; face: 1 | -1; s: number }) {
  // three 는 이름의 빈칸을 _ 로 바꾼다
  const meshes = useGlbMeshes(LDR_URL, (n) => !/^(Pin[ _]|Header[ _]housing)/.test(n));
  // 모델 z(위) → y, 모델 −x(핀 쪽) → face 쪽 z
  return (
    <group position={[x, 0, z]} rotation={[0, face < 0 ? -Math.PI / 2 : Math.PI / 2, 0]}>
      <group rotation={[-Math.PI / 2, 0, 0]} scale={s}>
        {meshes.map((m) => <primitive key={m.uuid} object={m} />)}
      </group>
    </group>
  );
}

/** 숫자 화면 TM1637 (SolidCraft tm1637_display_module.sc 에서 내보냄) */
export const TM1637_URL = `${BASE}tm1637_display_module.glb`;
/**
 * 숫자 화면 TM1637 모듈(mm): 기판 42 × 24 × 1.6, 기판 가운데가 원점(기판 밑면 z = 0). 4핀 ㄱ자 헤더는 +x 끝에서 옆으로 누워
 * 끝이 x = 26.4, 높이 z ≈ 2.87 — 위(+y)부터 CLK DIO VCC GND (간격 2.54). 숫자 창 윗면 z = 8.8, 뒷면 부품(TM1637 칩)이 z = −2.45 까지.
 * 「Segments」 몸체(획 28개 + 가운데 점)는 tm1637Segments.ts 의 획으로 따로 그려 켠다.
 */
export const TM1637_MM = { w: 42, back: 2.45, pinZ: 2.87, faceZ: 8.8 } as const;

/**
 * 숫자 화면 TM1637 기판 · 숫자 창 · 칩 · 헤더 · 핀(Segments 는 빼고). 기판 가운데 (x, z), 뒷면 부품이 바닥에 닿게 올려 눕힌다. s: 배율.
 * children 은 모델 좌표(mm, Z 위) 그대로 같은 그룹에 둔다 (켜지는 획).
 */
export function Tm1637GlbBody({ x, z, s, children }: { x: number; z: number; s: number; children?: ReactNode }) {
  const meshes = useGlbMeshes(TM1637_URL, (n) => n !== "Segments");
  // 모델 z(위) → y, 모델 +y(CLK 쪽) → −z(그림 위), 모델 +x(핀) → +x
  return (
    <group position={[x, TM1637_MM.back * s, z]} rotation={[-Math.PI / 2, 0, 0]} scale={s}>
      {meshes.map((m) => <primitive key={m.uuid} object={m} />)}
      {children}
    </group>
  );
}

/**
 * RGB LED 모듈 기판 · 칩 저항 · LED 다리 · 실크 글자(헤더 · 핀과 LED 몸통은 빼고 — 선이 꽂히는 핀은 parts.tsx 의 ModuleBase 가,
 * 시뮬레이션 색으로 빛나는 LED 몸통은 parts.tsx 의 RgbModule 이 그린다).
 * 기판 가운데 (x, z), 바닥에 눕힌다. face: 핀이 향하는 쪽 (−1: −z 쪽 = 그림 위, 1: +z 쪽 = 그림 아래), s: 배율
 */
export function RgbModGlbBody({ x, z, face, s }: { x: number; z: number; face: 1 | -1; s: number }) {
  const meshes = useGlbMeshes(RGBMOD_URL, (n) => !/^(RGB_Pin|RGB_BackPad|RGB_Header|LED_Flange|LED_Body|LED_Dome)/.test(n));
  // 모델 z(위) → y, 모델 +y(핀 쪽) → −z. 핀이 +z 쪽(그림 아래)이면 반 바퀴 돌린다
  return (
    <group position={[x, 0, z]} rotation={[0, face > 0 ? Math.PI : 0, 0]}>
      <group rotation={[-Math.PI / 2, 0, 0]} scale={s}>
        {meshes.map((m) => <primitive key={m.uuid} object={m} />)}
      </group>
    </group>
  );
}

/** 서보 몸통 · 축 · 글자(선 · 커넥터는 빼고 — 선은 parts.tsx 가 플러그까지 그린다). 바닥 가운데 (x, z), 배율 s */
export function ServoGlbBody({ x, z, s }: { x: number; z: number; s: number }) {
  const meshes = useGlbMeshes(SERVO_URL, (n) => !/^(Wire_|Servo_Connector)/.test(n));
  return (
    <group position={[x, 0, z]} rotation={[-Math.PI / 2, 0, 0]} scale={s}>
      {meshes.map((m) => <primitive key={m.uuid} object={m} />)}
    </group>
  );
}

/* ───────────── Blender 스크립트로 만든 모듈 모델 (scripts/models/*.py) ───────────── */

/*
 * 약속: mm · Z 위 · 기판 가운데가 원점 · 기판 밑면 z = 0 · 핀 쪽 가장자리가 −y. 글자 · 배선 무늬는 모델 안의 작은 텍스처 한 장.
 * 모델의 핀 헤더(*_Header · *_Pin*)는 실물 간격(2.54mm)이라 화면에서는 빼고, 선이 닿는 그림 핀 자리에 parts.tsx 의 ModuleBase 가 그린다.
 * 핀 이름은 수업마다 순서가 달라 모델에 찍지 않았다 — 기판의 빈 띠(핀 쪽 가장자리에서 그림 8 ~ 18)에 parts.tsx 가 쓴다.
 */

/** 눕힌 모듈 모델 하나: 기판 w × h (mm) · 기판 윗면 높이. px: 1mm 를 그림 몇 칸으로 그릴지(없으면 그림 판 폭에 맞춘다) */
export type FlatModel = { url: string; w: number; h: number; pcbTop: number; px?: number };

/** 모듈 종류(Part3D kind) → 모델. 기판 비율은 배선 그림(scripts/wiring/parts.mjs)의 판과 같다 */
export const MODULE_GLB = {
  /** 릴레이: 그림 110 × 80. 핀 쪽부터 핀 이름 자리 · 릴레이 통 · 단자 이름 자리 · 나사 단자 3칸(첫 칸 · 셋째 칸이 그림의 두 단자) */
  relay: { url: `${BASE}relay_module.glb`, w: 48, h: 34.9, pcbTop: 1.6 },
  /** RC522 카드 리더기: 실물 비율 40 × 60 그대로 80 × 120 으로(그림 판은 130 × 110 — 핀 쪽 가장자리를 맞추고 먼 쪽이 10 나온다). 먼 쪽이 안테나(카드 대는 곳) */
  rfid: { url: `${BASE}rfid_rc522.glb`, w: 40, h: 60, pcbTop: 1.6, px: 2 },
  /** 0.96인치 OLED: 그림 108 × 112 (실물 27.3 × 27.8 과 거의 같다) */
  oled: { url: `${BASE}oled_ssd1306.glb`, w: 27.3, h: 28.3, pcbTop: 1.6 },
  /** 토양 수분 센서: 그림 76 × 110. 먼 쪽 두 갈래 금빛 탐침 */
  soil: { url: `${BASE}soil_moisture_sensor.glb`, w: 26, h: 37.63, pcbTop: 1.6 },
  /** 수위 센서: 그림 76 × 110. 먼 쪽 은빛 줄무늬 */
  water: { url: `${BASE}water_level_sensor.glb`, w: 26, h: 37.63, pcbTop: 1.6 },
  /** 자이로 센서 GY-521(MPU6050): 그림 168 × 126. 핀 여덟 개, 먼 쪽 두 모서리에 구멍. 모델의 +y 가 X 화살표, −x 가 Y 화살표 */
  mpu6050: { url: `${BASE}mpu6050_gy521.glb`, w: 20.8, h: 15.6, pcbTop: 1.6 },
  /** PIR(HC-SR501): 그림 76 × 70. 돔 가운데 (0, 1.5), 꼭대기 z = 16.4 */
  pir: { url: `${BASE}pir_hc_sr501.glb`, w: 42, h: 38.7, pcbTop: 1.6 },
  /** DHT11: 그림 76 × 70. 하늘색 창살 상자 */
  dht: { url: `${BASE}dht11_module.glb`, w: 29, h: 26.7, pcbTop: 1.6 },
  /** 소리 센서: 그림 76 × 70 */
  sound: { url: `${BASE}sound_sensor_module.glb`, w: 24.5, h: 22.5, pcbTop: 1.6 },
  /** 불꽃 센서: 그림 76 × 70 */
  flame: { url: `${BASE}flame_sensor_module.glb`, w: 24.5, h: 22.5, pcbTop: 1.6 },
  /** 장애물 감지 센서: 그림 64 × 150 */
  irobstacle: { url: `${BASE}ir_obstacle_sensor.glb`, w: 14, h: 32.8, pcbTop: 1.6 },
  /** 팬 모듈: 그림 110 × 92. 날개(Fan_Propeller)는 제 Z 축으로 돈다 */
  fan: { url: `${BASE}fan_motor_module.glb`, w: 55, h: 46, pcbTop: 1.6 },
} as const satisfies Record<string, FlatModel>;

/** 릴레이(mm): 핀 이름 줄 가운데 y · 단자 이름 줄 가운데 y · 단자의 선 구멍 가운데 높이. 신호 불은 메시 Relay_LED_IN */
export const RELAY_MM = { namesY: -12, termNamesY: 7.7, slotZ: 4.9 } as const;
/** OLED(mm): 빛나는 화면(128 × 64 점) 가운데 y · 크기 · 윗면 높이 — 화면 글자를 이 자리에 그린다 */
export const OLED_MM = { screenY: -0.77, screenW: 21.74, screenH: 10.86, screenTop: 3.07 } as const;
/** 소리 센서(mm): 마이크 가운데 · 윗면 높이. 감지 불은 메시 Sound_LED_OUT */
export const SOUND_MM = { micY: 5.9, micTop: 8.4 } as const;
/** 불꽃 센서(mm): 눕힌 수광 LED 의 끝 y · 축 높이. 감지 불은 메시 Flame_LED_OUT */
export const FLAME_MM = { tipY: 16.05, eyeZ: 4.5 } as const;
/** 장애물 감지 센서(mm): 눕힌 적외선 LED 둘의 끝 y · 축 높이. 감지 불은 메시 Obstacle_LED_OUT */
export const OBSTACLE_MM = { tipY: 19.7, eyeZ: 4.5 } as const;

const HEADER = /_(Header|Pin\d*)$/;

/**
 * 눕힌 모듈 모델: 기판 가운데 (x, z)에, 핀 쪽(모델 −y)이 face 쪽을 보게 놓는다 (1: +z = 그림 아래, −1: −z = 그림 위). s: 배율.
 * skip: 빼고 그릴 메시 이름(기본: 핀 헤더), swap: 메시 이름 → 바꿔 끼울 재질(부르는 쪽이 useMemo 로 고정),
 * nodes: 그린 메시를 이름으로 꺼내 쓸 곳(돌리는 날개처럼 화면이 움직이는 것)
 */
export function FlatGlbBody({ url, x, z, face, s, skip = HEADER, swap, nodes }: {
  url: string; x: number; z: number; face: 1 | -1; s: number; skip?: RegExp; swap?: Record<string, THREE.Material>; nodes?: { current: Record<string, THREE.Object3D> };
}) {
  const meshes = useGlbMeshes(url, (n) => !skip.test(n), swap);
  useEffect(() => {
    if (nodes) nodes.current = Object.fromEntries(meshes.map((m) => [m.name, m]));
  }, [meshes, nodes]);
  // 모델 z(위) → y, 모델 −y(핀 쪽) → +z. 핀이 −z 쪽(그림 위)이면 반 바퀴 돌린다
  return (
    <group position={[x, 0, z]} rotation={[0, face > 0 ? 0 : Math.PI, 0]}>
      <group rotation={[-Math.PI / 2, 0, 0]} scale={s}>
        {meshes.map((m) => <primitive key={m.uuid} object={m} />)}
      </group>
    </group>
  );
}
