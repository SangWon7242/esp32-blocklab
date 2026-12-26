import { Flight } from "./Flight";
import { flightMissions, RINGS, STARS } from "@/track/world/flight";
import { DrivingRange } from "./DrivingRange";
import { drivingMissions } from "@/track/world/drive";
import { useLayoutEffect, useRef, useState } from "react";
import { useThree } from "@react-three/fiber";
import { Color, DoubleSide, type Group } from "three";
import { lessons, type Lesson, type LessonId } from "@/track/world/lessons";
import { challenge, response } from "@/track/world/response";
import { Diorama, dioramaRoom } from "../../track/wiring3d/diorama";
import { siteLayout } from "../../track/wiring3d/layout";
import { useViewer, type ViewerState } from "../../track/wiring3d/store";
import { newRun, setInput, useTick, useWorldApi, type WorldDef } from "../api";
import { Interactable } from "../interact";
import { At, Ball, Box, Bush, Car, Cloud, Cyl, Glow, Ground, Label, PAL, Slab, Tree, ease, mat, useOwnMat } from "../kit";

const ink = "#243854",
  cream = "#fff2d6",
  coral = "#ef6546";
const colors = ["#ff3025", "#ffbe00", "#16c455"];
const range = (n: number) => Array.from({ length: n }, (_, i) => i);

function District({ theme }: Pick<Lesson, "theme">) {
  const coast = theme === "water" || theme === "road";
  const urban = theme === "town" || theme === "road";
  return (
    <>
      <Ground r={1800} color={coast ? "#53bcd4" : theme === "stage" ? "#596396" : "#89b975"} y={-5} />
      <Slab size={[1100, 920]} at={[0, 190]} color={coast ? PAL.sand : PAL.grass} y={-2} />
      <Slab size={[420, 360]} at={[0, 0]} color={theme === "stage" ? "#546188" : "#ebdbbc"} y={-0.5} />
      <Slab size={[106, 400]} at={[0, 380]} color={PAL.path} />
      {[-1, 1].map((side) => (
        <group key={side}>
          <Cloud at={[side * 400, 260, -540]} s={0.65} />
          {range(4).map((i) => (
            <At key={i} at={[side * (240 + (i % 2) * 54), 0, i * 130 - 186]}>
              <Tree at={[0, 0, 0]} kind={urban ? "round" : "pine"} s={0.45 + (i % 2) * 0.25} />
              <Bush at={[-side * 35, 0, 16]} s={0.48} />
            </At>
          ))}
          {urban &&
            range(3).map((i) => (
              <At key={i} at={[side * (164 + i * 145), -8, -340 - (i % 2) * 75]}>
                <Box size={[136, 152 + i * 42, 110]} at={[0, 76 + i * 21, 0]} mat={mat([cream, "#78aebd", "#ffb679"][i])} />
                <Box size={[146, 12, 120]} at={[0, 154 + i * 42, 0]} mat={mat(i === 1 ? ink : coral)} />
                {range(3).map((j) => (
                  <Box key={j} size={[100, 20, 4]} at={[0, 60 + i * 40 + j * 32, 56]} mat={mat("#457194")} />
                ))}
              </At>
            ))}
          {theme === "stage" && (
            <At at={[side * 132, 0, -68]}>
              <Box size={[24, 180, 22]} at={[0, 90, 0]} mat={mat(ink)} />
              {range(5).map((i) => (
                <Ball key={i} at={[0, 30 + i * 30, 12]} r={8} mat={mat(cream, { emissive: "#ff9840", glow: 1 })} />
              ))}
            </At>
          )}
        </group>
      ))}
      {theme === "stage" && <Box at={[0, 184, -68]} size={[288, 10, 24]} mat={mat(ink)} />}
      {range(10).map((i) => (
        <At key={i} at={[i * 58 - 261, 0, -231]}>
          <Cyl r={5} h={52} at={[0, 25, 0]} mat={mat(PAL.woodDark)} />
          <Box size={[58, 8, 6]} at={[0, 38, 0]} mat={mat(PAL.wood)} />
        </At>
      ))}
    </>
  );
}

// 현장 모형의 포인터 조작은 가상 센서 전용이다.
function Site({ layout }: { layout: ReturnType<typeof siteLayout> }) {
  const real = useViewer((s) => s.world?.real);
  const setEvents = useThree((s) => s.setEvents);
  useLayoutEffect(() => {
    if (!real) return;
    setEvents({ enabled: false });
    return () => setEvents({ enabled: true });
  }, [real, setEvents]);
  return <Diorama key={real ? "board" : "virtual"} L={layout} />;
}

function signal(s: ViewerState) {
  return s.running && s.sim ? response(s.devices, s.sim.outputs) : undefined;
}

/** 꺼지면 뿌연 유리, 켜지면 제 색 */
const FROST = new Color("#c9d1da");

function useBulb(index: number, target: Lesson["target"], color: string, onPower?: (power: number, dt: number) => void) {
  const bulb = useOwnMat("#c9d1da", { emissive: color, rough: 0.35 });
  const power = useRef(0);
  useTick((s, dt) => {
    const v = signal(s);
    const [r = 0, g = 0, b = 0] = v?.rgb ?? [];
    const rgb = target === "color";
    if (rgb) bulb.emissive.setRGB(r, g, b);
    power.current = rgb ? Math.max(r, g, b) : (v?.leds[index] ?? 0);
    bulb.color.copy(FROST).lerp(bulb.emissive, power.current);
    bulb.emissiveIntensity = rgb ? 1.6 : power.current * 1.8;
    onPower?.(power.current, dt);
  });
  return { bulb, power };
}

/** 공원등: 받침 · 기둥 · 둥근 유리 갓 (키 128) */
function GardenLamp({ target, color }: { target: Lesson["target"]; color: string }) {
  const { bulb, power } = useBulb(0, target, color);
  const iron = mat(ink, { rough: 0.5, metal: 0.4 });
  return (
    <>
      <Cyl at={[0, 9, 0]} r={11} r2={6} h={12} mat={iron} />
      <Cyl at={[0, 52, 0]} r={3.4} r2={2.8} h={84} mat={iron} />
      <Cyl at={[0, 95, 0]} r={4} r2={10} h={6} mat={iron} />
      <Ball at={[0, 111, 0]} r={16} mat={bulb} />
      <Cyl at={[0, 127, 0]} r={8} r2={2} h={5} mat={iron} />
      {target !== "color" && <Glow at={[0, 111, 16]} size={92} color={color} power={power} />}
    </>
  );
}

/** 분수 · 막대 불빛 하나 */
function Jet({ index, target }: { index: number; target: Lesson["target"] }) {
  const jet = useRef<Group>(null);
  const { bulb, power } = useBulb(index, target, "#27e3fb", (v, dt) => {
    if (jet.current) jet.current.scale.y = ease(jet.current.scale.y, 0.1 + v, dt, 14);
  });
  const r = target === "bar" ? 9 : 13;
  return (
    <>
      <group ref={jet}>
        <Cyl at={[0, 48, 0]} r={r * 0.8} h={96} mat={bulb} />
        <Ball at={[0, 96, 0]} r={r} mat={bulb} />
      </group>
      <Glow at={[0, 10, r]} size={r * 5} color="#27e3fb" power={power} />
    </>
  );
}

function SignalLens({ index }: { index: number }) {
  const { bulb, power } = useBulb(index, "traffic", colors[index], (v) => {
    // 신호등은 꺼져도 유리에 제 색이 어둡게 남는다
    bulb.color.set(colors[index]).multiplyScalar(0.22 + 0.78 * v);
  });
  return (
    <>
      <Cyl at={[0, 0, 5]} rot={[Math.PI / 2, 0, 0]} r={4.6} h={1.6} mat={bulb} seg={24} />
      {/* 햇빛 가리개 */}
      <mesh
        position={[0, 0, 8]}
        rotation={[Math.PI / 2, 0, 0]}
        material={mat("#1d2836", { side: DoubleSide })}
        raycast={() => null}
      >
        <cylinderGeometry args={[5.4, 5.4, 6, 20, 1, true, Math.PI / 2, Math.PI]} />
      </mesh>
      <Glow at={[0, 0, 8]} size={30} color={colors[index]} power={power} />
    </>
  );
}

/** 길가 신호등. 옆을 지나는 차(길이 104 · 높이 38)에 맞춘 크기: 키 122, 머리 15 × 43 */
function TrafficSignal() {
  const iron = mat("#5b6673", { rough: 0.5, metal: 0.4 });
  return (
    <>
      <Cyl at={[0, 3, 0]} r={6} r2={4.5} h={6} mat={iron} />
      <Cyl at={[0, 61, 0]} r={2.2} h={118} mat={iron} seg={12} />
      <group position={[0, 97, 4]}>
        <Box size={[15, 43, 9]} at={[0, 0, 0]} mat={mat("#1d2836")} />
        {range(3).map((i) => (
          <At key={i} at={[0, 13.4 - i * 13.4, 0]}>
            <SignalLens index={i} />
          </At>
        ))}
      </group>
    </>
  );
}

/** 차가 출발하는 자리 */
const START = -150;

function Street({ traffic }: { traffic: boolean }) {
  const car = useRef<Group>(null),
    speed = useRef(0),
    seen = useRef({ run: -1 });
  const sonar = useViewer((s) => s.devices.find((d) => d.kind === "ultrasonic"));
  useTick((s, dt, w) => {
    if (!car.current) return;
    const pos = car.current.position;
    if (newRun(w, seen.current)) pos.x = START;
    speed.current = 0;
    if (!s.running || !s.sim) return;
    if (sonar) pos.x = 48 - (s.sim.inputs.distance[sonar.part] ?? 40);
    else if (traffic) {
      const go = signal(s)?.leds[2];
      const next = pos.x + 105 * dt;
      pos.x = !go && pos.x <= -80 ? Math.min(next, -80) : next;
      if (pos.x > 510) pos.x = -510;
      speed.current = pos.x === -80 ? 0 : 105 / 0.275;
    }
  });
  return (
    <>
      <Slab size={[1060, 115]} at={[0, 84]} color={PAL.asphalt} />
      {range(14).map((i) => (
        <Slab key={i} size={[32, 3]} at={[(i - 6.5) * 74, 39]} color={cream} y={1} />
      ))}
      {traffic ? (
        range(7).map((i) => <Slab key={i} size={[55, 8]} at={[0, 44 + i * 14]} color={cream} y={1.2} />)
      ) : (
        <>
          <Box size={[10, 34, 78]} at={[106, 17, 84]} mat={mat(cream)} />
          <Box size={[10.6, 8, 78.6]} at={[106, 24, 84]} mat={mat(coral)} />
        </>
      )}
      <group ref={car} scale={0.275} position={[START, 0.6, 84]}>
        <Car speed={speed} look={{ color: "#ff9b32" }} />
      </group>
    </>
  );
}

function Machine({ fan, antenna }: { fan: boolean; antenna: boolean }) {
  const arm = useRef<Group>(null),
    seen = useRef({ run: -1 });
  useTick((s, dt, w) => {
    const v = signal(s);
    if (!arm.current) return;
    const rot = arm.current.rotation;
    if (newRun(w, seen.current)) rot.z = 0;
    if (fan) rot.z -= (v?.fan ?? 0) * dt * 9;
    else if (v?.angle !== undefined) rot.y = ease(rot.y, ((v.angle - 90) * Math.PI) / 180, dt, 9);
  });
  return (
    <>
      <Cyl r={13} r2={22} at={[0, 60, -18]} h={120} mat={mat(cream)} />
      <group ref={arm} position={[0, 113, 0]}>
        {fan ? (
          range(5).map((i) => (
            <group key={i} rotation={[0, 0, (i * 2 * Math.PI) / 5]}>
              <Box at={[0, 42, 0]} size={[23, 68, 5]} mat={mat(i === 0 ? coral : "#3795ae")} rot={[0, 0.4, 0.17]} />
            </group>
          ))
        ) : antenna ? (
          <>
            <Cyl at={[0, 0, 0]} rot={[Math.PI / 2, 0, 0]} h={24} r={49} r2={16} mat={mat(cream)} />
            <Cyl at={[0, 0, 27]} rot={[Math.PI / 2, 0, 0]} h={54} r={3} mat={mat(ink)} />
            <Ball at={[0, 0, 54]} r={8} mat={mat(coral)} />
          </>
        ) : (
          <>
            <Box at={[0, 0, 38]} size={[18, 17, 152]} mat={mat("#f6b53d")} />
            <Box at={[0, -26, 106]} size={[2, 54, 2]} mat={mat(ink)} />
            <Box at={[0, -56, 106]} size={[35, 27, 32]} mat={mat(coral)} />
          </>
        )}
        <Ball r={16} at={[0, 0, 3]} mat={mat(ink)} />
      </group>
    </>
  );
}

function Display({ target }: Pick<Lesson, "target">) {
  const [text, update] = useState("—");
  const cone = useRef<Group>(null),
    last = useRef("—");
  const audio = target === "pitch" || target === "sound";
  useTick((s, dt) => {
    const v = signal(s);
    const value = audio ? (v?.hz ?? 0) + " Hz" : (v?.digits ?? v?.screen ?? v?.web ?? "—");
    if (value !== last.current) update((last.current = value));
    if (cone.current)
      cone.current.position.z = ease(cone.current.position.z, v?.hz ? 2.6 + Math.sin(performance.now() / 28) * 1.4 : 0, dt, 22);
  });
  return (
    <>
      <Box size={[192, 96, 20]} at={[0, 85, 0]} mat={mat(ink)} />
      <Label at={[0, 86, 11]} w={174} h={78} text={text.replaceAll(" / ", "\n")} bg="#112138" fg="#70fada" glow={0.7} />
      {[-1, 1].map((side) => (
        <Box key={side} size={[12, 48, 15]} at={[side * 64, 24, 0]} mat={mat(ink)} />
      ))}
      {audio && (
        <>
          {/* 스피커 통 두 개. 소리가 나면 울림판이 앞으로 떤다 */}
          {[-1, 1].map((side) => (
            <At key={side} at={[side * 30, 0, 8]}>
              <Box size={[40, 32, 24]} at={[0, 21, 0]} mat={mat("#33445c")} />
              <Cyl r={13} h={1.6} at={[0, 21, 12]} rot={[Math.PI / 2, 0, 0]} mat={mat("#1b2737")} seg={28} />
            </At>
          ))}
          <group ref={cone}>
            {[-1, 1].map((side) => (
              <At key={side} at={[side * 30, 21, 20.4]}>
                <Cyl r={10.5} r2={5} h={2.4} at={[0, 0, 0]} rot={[-Math.PI / 2, 0, 0]} mat={mat(coral)} seg={28} />
                <Ball r={4} at={[0, 0, 0]} mat={mat(ink)} />
              </At>
            ))}
          </group>
        </>
      )}
    </>
  );
}

function Installation({ id }: { id: LessonId }) {
  const { target } = lessons[id];
  const api = useWorldApi();
  const devices = useViewer((s) => s.devices);
  const buttons = devices.filter((d) => d.kind === "button" || d.kind === "touch");
  const leds = devices.filter((d) => d.kind === "led");
  const traffic = target === "traffic",
    bars = target === "bar" || target === "wave";
  const street = traffic || id === "17-ultrasonic";
  const stage = lessons[id].theme === "stage";
  return (
    <>
      {!street && (
        <>
          <Cyl at={[0, 2.6, 0]} r={121} h={6} mat={mat(stage ? ink : "#b7a688")} seg={56} />
          <Cyl at={[0, 3.2, 0]} r={113} h={6} mat={mat(stage ? "#2c4468" : "#dccfb4")} seg={56} />
        </>
      )}
      {street && <Street traffic={traffic} />}
      {target === "angle" || target === "reverse" ? (
        <Machine fan={target === "reverse"} antenna={false} />
      ) : ["screen", "web", "digits", "pitch", "sound"].includes(target) ? (
        <Display target={target} />
      ) : (
        <>
          {target === "wave" && <Cyl at={[0, 6, 0]} r={106} h={4} mat={mat(PAL.water)} seg={56} />}
          {traffic ? (
            <At at={[42, 0, 18]} rotY={-0.3}>
              <TrafficSignal />
            </At>
          ) : bars ? (
            range(Math.max(1, leds.length)).map((i) => (
              <At key={i} at={[((i - (leds.length - 1) / 2) * 200) / leds.length, 10, 0]}>
                <Jet index={i} target={target} />
              </At>
            ))
          ) : (
            // 길에서는 벽 옆에 선 작은 경고등
            <At at={street ? [106, 0, 32] : [0, 3, 0]} s={street ? 0.56 : 1}>
              <GardenLamp target={target} color={leds[0]?.color ?? "#ffd469"} />
            </At>
          )}
        </>
      )}
      {buttons.map((d, i) => (
        <At
          key={d.part}
          at={
            street
              ? [44 + i * 26, 0, 154]
              : [(i - (buttons.length - 1) / 2) * Math.min(54, 150 / Math.max(1, buttons.length - 1)), 6, 84]
          }
          s={street ? 0.62 : 1}
        >
          <Cyl at={[0, 17, 0]} r={9} r2={7.5} h={34} mat={mat(cream)} />
          <Cyl at={[0, 35, 0]} r={12.5} h={4} mat={mat(ink)} />
          <Interactable
            hint={d.kind === "touch" ? "터치하기" : "버튼 누르기"}
            virtual
            onHold={(down) =>
              setInput(api.getState(), (input) => {
                input.pressed[d.part] = down;
              })
            }
          >
            <Cyl at={[0, 40, 0]} r={9.5} h={7} mat={mat(i ? PAL.blue : coral)} />
            {/* 작은 단추도 손가락으로 누르기 쉽게 둘레까지 받는다 */}
            <mesh position={[0, 34, 0]} material={mat("#ffffff", { opacity: 0 })}>
              <sphereGeometry args={[21, 12, 8]} />
            </mesh>
          </Interactable>
          <Label text={d.kind === "touch" ? "터치" : "IO" + d.pin} w={22} h={10} at={[0, 21, 10]} />
        </At>
      ))}
    </>
  );
}

export function lessonWorld(id: LessonId): WorldDef {
  const lesson = lessons[id],
    room = dioramaRoom(id);
  const layout = room && siteLayout(room);
  const dusk = lesson.theme === "stage" || id === "02-breathing-led" || id === "14-light-sensor";
  const flight = id === "16-tilt-pir";
  const driving = id === "19-joystick";
  const game = flight || driving;
  // 키 큰 현장(가로등 · 온실 이름표)은 조금 더 위를 보고, 길은 차와 신호등에 가까이 간다
  const tall = id === "34-street-lamp" || id === "44-smart-plant";
  const street = !room && (lesson.target === "traffic" || id === "17-ultrasonic");
  const y = id === "34-street-lamp" ? 92 : tall ? 74 : room ? 46 : 73;
  return {
    id,
    title: lesson.title,
    about: lesson.goal,
    look: {
      sky: dusk ? ["#453675", "#ffb692"] : ["#60b8f7", "#ffe9cd"],
      sun: [-3, 6, 4],
      fog: game ? [1500, 3600] : [560, 1550],
    },
    radius: game ? 700 : 1200,
    game,
    pullBack: game ? 2.4 : undefined,
    bounds: { min: [-400, -235], max: [400, 390] },
    shots: flight
      ? [
          {
            id: "side",
            name: "옆에서",
            pos: [60, 165, 600],
            look: [60, 112, 0],
          },
          {
            id: "chase",
            name: "뒤에서",
            pos: [-430, 220, 250],
            look: [40, 100, 0],
          },
        ]
      : driving
        ? [
            {
              id: "drive",
              name: "주행장",
              pos: [0, 540, 420],
              look: [0, 0, 6],
            },
            { id: "map", name: "위에서", pos: [0, 640, 10], look: [0, 0, 0] },
            {
              id: "stand",
              name: "관람석",
              pos: [0, 250, 475],
              look: [0, 10, 0],
            },
          ]
        : street
          ? [
              {
                id: "plaza",
                name: "광장",
                pos: [75, 150, 370],
                look: [-8, 46, 40],
              },
              {
                id: "front",
                name: "정면",
                pos: [0, 90, 330],
                look: [0, 46, 40],
              },
              {
                id: "above",
                name: "위에서",
                pos: [-130, 330, 230],
                look: [0, 10, 50],
              },
            ]
          : [
              {
                id: "plaza",
                name: "광장",
                pos: tall ? [135, 250, 500] : [120, room ? 232 : 203, 440],
                look: [0, y, 0],
              },
              {
                id: "front",
                name: "정면",
                pos: [0, y + 56, 320],
                look: [0, y, 0],
              },
              {
                id: "above",
                name: "위에서",
                pos: [-130, 410, 160],
                look: [0, 20, 0],
              },
            ],
    missions: [],
    deviceMissions: (devices) =>
      flight
        ? [...flightMissions, challenge(lesson, devices)]
        : driving
          ? [...drivingMissions, challenge(lesson, devices)]
          : [challenge(lesson, devices)],
    readings(s) {
      const v = signal(s);
      if (!v) return [];
      if (flight)
        return [
          ["링", `${s.world?.facts.rings ?? 0} / ${RINGS}`],
          ["별", `${s.world?.facts.stars ?? 0} / ${STARS}`],
          ["기회", String(s.world?.facts.lives ?? 3)],
        ];
      if (driving)
        return [
          ["주행 기록", Number(s.world?.facts.lapTime ?? 0).toFixed(1) + "초"],
          ["최고 기록", s.world?.facts.best ? Number(s.world.facts.best).toFixed(1) + "초" : "—"],
          ["서보 명령", v.angle === undefined ? "—" : Math.round(v.angle) + "°"],
        ];
      if (v.angle !== undefined) return [["서보 명령", Math.round(v.angle) + "°"]];
      if (v.hz) return [["부저", v.hz + " Hz"]];
      if (s.devices.some((d) => d.kind === "fan")) return [["모터", v.fan ? (v.fan > 0 ? "정방향" : "역방향") : "정지"]];
      if (v.leds.length === 1 && v.leds[0] !== undefined) return [["LED", Math.round(v.leds[0] * 100) + "%"]];
      return [];
    },
    Scene: function LessonScene() {
      return (
        <>
          {!game && <District theme={lesson.theme} />}
          {flight ? (
            <Flight />
          ) : driving ? (
            <>
              <DrivingRange />
              <At at={[0, 0, 28]} s={0.56}>
                <Machine fan={false} antenna />
              </At>
            </>
          ) : layout ? (
            <Site layout={layout} />
          ) : (
            <Installation id={id} />
          )}
        </>
      );
    },
  };
}
