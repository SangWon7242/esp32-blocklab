import { TRANSIT } from "@/track/world/roadScale";
import { isField, fields, fieldMission } from "@/track/world/field";
import { Workbench, productShot, focusFirst } from "./Workbench";
import { isArcade, status } from "./FieldStage";
import { applications, everyday, type EverydayId } from "@/track/world/everyday";
import { Garden, Hall, Festival, LampPath } from "./everyday/spaces";
import { Library, LivingRoom, Sleep, Workshop } from "./everyday/homes";
import { Bakery, Cafe } from "./everyday/shops";
import { Baggage } from "./everyday/airport";
import { Port } from "./everyday/harbor";
import { Station } from "./everyday/station";
import { Air, Ambulance, Stop, Parking, Bike, Battery } from "./everyday/transport";
import { Motion } from "./everyday/kit";
import { everydayReadings } from "./everyday/readings";
import { Flight } from "./Flight";
import { Camp } from "./camp";
import { flightMissions, RINGS, STARS } from "@/track/world/flight";
import { DrivingRange } from "./DrivingRange";
import { drivingMissions } from "@/track/world/drive";
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { useThree } from "@react-three/fiber";
import { DoubleSide, type Group } from "three";
import { lessons, type LessonId } from "@/track/world/lessons";
import { challenge, response } from "@/track/world/response";
import { Diorama, dioramaRoom } from "../../track/wiring3d/diorama";
import { siteLayout } from "../../track/wiring3d/layout";
import { useViewer, type ViewerState } from "../../track/wiring3d/store";
import { newRun, setInput, useTick, useWorldApi, type WorldDef } from "../api";
import { Interactable } from "../interact";
import { At, Ball, Box, Bus, Car, Cyl, Glow, Label, PAL, Slab, ease, mat, useOwnMat } from "../kit";

const ink = "#243854",
  cream = "#fff2d6",
  coral = "#ef6546";

const range = (n: number) => Array.from({ length: n }, (_, i) => i);

// 현장 모형의 포인터 조작은 가상 센서 전용이다.
function Site({ children }: { children: (key: string) => ReactNode }) {
  const real = useViewer((s) => s.world?.real);
  const setEvents = useThree((s) => s.setEvents);
  useLayoutEffect(() => {
    if (!real) return;
    setEvents({ enabled: false });
    return () => setEvents({ enabled: true });
  }, [real, setEvents]);
  return children(real ? "board" : "virtual");
}

function signal(s: ViewerState) {
  return s.running && s.sim ? response(s.devices, s.sim.outputs) : undefined;
}

const signalColors = ["#ff3025", "#ffbe00", "#16c455"];

function SignalLens({ index }: { index: number }) {
  const color = signalColors[index];
  const bulb = useOwnMat(color, { emissive: color, rough: 0.35 });
  const power = useRef(0);
  useTick((s) => {
    const v = (power.current = signal(s)?.leds[index] ?? 0);
    // 꺼져도 유리에 제 색이 어둡게 남는다
    bulb.color.set(color).multiplyScalar(0.22 + 0.78 * v);
    bulb.emissiveIntensity = v * 1.8;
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
      <Glow at={[0, 0, 8]} size={30} color={color} power={power} />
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

/** 03강은 버스가 보도를 오른쪽에 두고 지나가고(-x 로), 체험 수업은 승용차가 +x 로 지나간다. 둘 다 정지선 앞에서 신호를 기다린다 */
function Crossing({ school }: { school: boolean }) {
  const car = useRef<Group>(null),
    speed = useRef(0),
    seen = useRef({ run: -1 });
  const way = school ? TRANSIT.car : TRANSIT.bus;
  useTick((s, dt, w) => {
    if (!car.current) return;
    const pos = car.current.position;
    if (newRun(w, seen.current)) pos.x = way.start;
    speed.current = 0;
    if (!s.running) return;
    const lights = signal(s)?.leds;
    const go = lights?.[2] && !lights[0] && !lights[1] && !w.facts.crossing;
    // 나아가는 쪽을 + 로 잰 자리
    const now = pos.x * way.dir,
      line = way.stop * way.dir,
      next = now + dt * way.speed;
    const at = !go && now <= line ? Math.min(line, next) : next;
    pos.x = (at > 415 ? -415 : at) * way.dir;
    speed.current = at === line ? 0 : way.speed / way.size;
  });
  return (
    <>
      <Stop school={school} />
      <Slab size={[1400, 115]} at={[0, 84]} color={PAL.asphalt} />
      {range(7).map((i) => (
        <Slab key={i} size={[64, 7]} at={[0, 44 + i * 14]} color={cream} y={1.2} />
      ))}
      <Slab size={[5, 103]} at={[school ? -48 : 48, 84]} color={cream} y={1.1} />
      <group ref={car} scale={way.size} position={[way.start, 0.6, 84]} rotation={[0, school ? 0 : Math.PI, 0]}>
        {school ? <Car speed={speed} look={{ color: "#ff9422" }} /> : <Bus speed={speed} line="03   해안로" />}
      </group>
      {/* 버스는 건널목 건너편의 신호를 본다 */}
      <At at={[school ? 44 : -40, 0, 18]} rotY={school ? -0.2 : 0.2}>
        <TrafficSignal />
      </At>
    </>
  );
}
function Machine({ fan = false }: { fan?: boolean }) {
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
        ) : (
          <>
            <Cyl at={[0, 0, 0]} rot={[Math.PI / 2, 0, 0]} h={24} r={49} r2={16} mat={mat(cream)} />
            <Cyl at={[0, 0, 27]} rot={[Math.PI / 2, 0, 0]} h={54} r={3} mat={mat(ink)} />
            <Ball at={[0, 0, 54]} r={8} mat={mat(coral)} />
          </>
        )}
        <Ball r={16} at={[0, 0, 3]} mat={mat(ink)} />
      </group>
    </>
  );
}

function Display() {
  const [text, update] = useState("—");
  const last = useRef("—");
  useTick((s) => {
    const v = signal(s);
    const value = v?.digits ?? v?.screen ?? v?.web ?? "—";
    if (value !== last.current) update((last.current = value));
  });
  return (
    <>
      <Box size={[192, 96, 20]} at={[0, 85, 0]} mat={mat(ink)} />
      <Label at={[0, 86, 11]} w={174} h={78} text={text.replaceAll(" / ", "\n")} bg="#112138" fg="#70fada" glow={0.7} />
      {[-1, 1].map((side) => (
        <Box key={side} size={[12, 48, 15]} at={[side * 64, 24, 0]} mat={mat(ink)} />
      ))}
    </>
  );
}
function Place({ id }: { id: EverydayId }) {
  const n = id.slice(0, 2);
  const panel = (x = 0, y = 0, z = 0, k = 1) => (
    <At at={[x, y, z]} s={k}>
      <Display />
    </At>
  );
  switch (id) {
    case "02-breathing-led":
      return <Sleep />;
    case "03-traffic-light":
    case "90-first-signal":
      return <Crossing school={n === "90"} />;
    case "04-flowing-light":
      return <Baggage />;
    case "05-rgb-led":
      return <Festival id={n} />;
    case "06-seven-segment":
      return <Bakery />;
    case "07-fan":
      return (
        <>
          <Garden n={n} />
          <At at={[0, 4.5, 4]} s={0.65}>
            <Machine fan />
          </At>
          <Air />
        </>
      );
    case "11-button-touch":
      return <Library />;
    case "13-clap-dial":
      return <Workshop />;
    case "12-melody-buzzer":
      return <Station />;
    case "14-light-sensor":
      return <LampPath />;
    case "15-temp-humidity":
      return <Garden n={n} />;
    case "17-ultrasonic":
      return <Parking />;
    case "18-servo":
      return <Port />;
    case "20-keypad-ir":
      return <LivingRoom />;
    case "21-oled":
      return (
        <>
          <Festival id={n} />
          {panel(34, 55.5, 10, 0.70)}
        </>
      );
    case "22-rfid":
    case "25-web-led":
    case "60-pull-resistor":
      return <Hall n={n} />;
    case "24-interrupt":
      return <Cafe />;
    case "23-button-king":
      return <Bike />;
    case "26-web-sensors":
    case "29-sensor-diary":
      return (
        <>
          <Garden n={n} />
          {panel(0, n === "26" ? 0 : 4.5, 0, 0.9)}
        </>
      );
    case "27-led-bar":
      return <Battery />;
    case "28-two-buzzers":
      return <Ambulance />;
    case "30-button-menu":
      return (
        <>
          <Festival id={n} />
          {panel(0, 55.5, 0, 0.75)}
        </>
      );
  }
}

function Installation({ id }: { id: EverydayId }) {
  const api = useWorldApi();
  const devices = useViewer((s) => s.devices);
  const buttons = devices.filter((d) => d.kind === "button" || d.kind === "touch");
  const street = id === "90-first-signal";
  const knob = devices.find((d) => d.kind === "pot");
  const names: Record<number, string> =
    id === "30-button-menu"
      ? { 14: "이동", 27: "선택", 25: "실행", 26: "뒤로", 33: "초기화" }
      : id === "06-seven-segment"
        ? { 14: "+10초", 27: "시작" }
        : {};
  return (
    <>
      <Place id={id} />
      {knob && (
        <At at={id === "27-led-bar" ? [-20, 0, 116] : id === "18-servo" ? [150, 5, 127] : [104, 0, 116]} s={id === "27-led-bar" ? 0.72 : 0.56}>
          <Cyl r={25} h={29} at={[0, 15, 0]} mat={mat(ink)} />
          <Interactable
            virtual
            hint="좌우로 끌어 손잡이 돌리기"
            onDrag={({ dx }) =>
              setInput(api.getState(), (i) => {
                i.knob[knob.part] = Math.max(0, Math.min(1, (i.knob[knob.part] ?? 0.5) + dx / 160));
              })
            }
          >
            <Motion
              update={(g, s) => {
                g.rotation.y = (0.5 - (s.sim?.inputs.knob[knob.part] ?? 0.5)) * 4.7;
              }}
            >
              <mesh position={[0, 35, 0]} material={mat("#ffffff", { opacity: 0 })}>
                <sphereGeometry args={[26, 12, 8]} />
              </mesh>
              <Cyl r={20} h={13} at={[0, 35, 0]} mat={mat("#e5652f")} />
              <Box at={[0, 42, -10]} size={[4, 3, 18]} mat={mat(cream)} />
            </Motion>
          </Interactable>
          <Label at={[0, 17, 25]} w={39} h={16} text="손잡이" />
        </At>
      )}
      {buttons.map((d, i) => (
        <At
          key={d.part}
          at={id === "23-button-king" ? [55, 0, 65] : street ? [72 + i * 26, 0, -16] : [(i - (buttons.length - 1) / 2) * 50, 0, 114]}
          s={id === "23-button-king" ? 0.47 : street ? 0.62 : 0.72}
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
              <sphereGeometry args={[street || id === "23-button-king" ? 21 : 26, 12, 8]} />
            </mesh>
          </Interactable>
          <Label text={d.kind === "touch" ? "터치" : (names[d.pin] ?? "IO" + d.pin)} w={25} h={11} at={[0, 21, 10]} />
        </At>
      ))}
    </>
  );
}

export function lessonWorld(id: LessonId): WorldDef {
  const lesson = lessons[id],
    room = dioramaRoom(id);
  const layout = room && siteLayout(room);
  const field = isField(id) ? id : undefined;
  const arcade = field && isArcade(field);
  const context = everyday(id) ? applications[id] : undefined;
  const dusk =
    arcade ||

    field === "08-access-control" ||
    field === "37-mood-light" ||
    lesson.theme === "stage" ||
    id === "02-breathing-led" ||
    id === "14-light-sensor";
  const camp = id === "37-mood-light",
    station = id === "12-melody-buzzer",
    school = id === "90-first-signal";
  const flight = id === "16-tilt-pir";
  const space = id === "41-bomb-game";
  const driving = id === "19-joystick";
  const game = flight || driving;
  // 키 큰 현장(가로등 · 온실 이름표)은 조금 더 위를 보고, 건널목은 차와 신호등에 가까이 간다
  const tall = id === "34-street-lamp" || id === "44-smart-plant";
  const crossing = lesson.target === "traffic" && !room;
  const y = id === "34-street-lamp" ? 92 : tall ? 74 : room ? 46 : crossing ? 52 : 73;
  return {
    id,
    title: field ? fields[field].title : (context?.[0] ?? lesson.title),
    about: field ? fields[field].task : (context?.[1] ?? lesson.goal),
    look: {
      sky: space ? ["#070b22", "#1d2350"] : camp ? ["#1c2452", "#8f6a92"] : dusk ? ["#453675", "#ffb692"] : ["#60b8f7", "#ffe9cd"],
      sun: [-3, 6, 4],
      fog: space ? [2000, 6000] : game ? [1500, 3600] : [560, 1550],
    },
    radius: game ? 700 : field ? 485 : 1200,
    game,
    sidePanel: !!field,
    pullBack: game ? 2.4 : undefined,
    bounds: { min: [-400, -235], max: [400, 390] },
    shots: flight
      ? [
          { id: "side", name: "옆에서", pos: [60, 165, 600], look: [60, 112, 0] },
          { id: "chase", name: "뒤에서", pos: [-430, 220, 250], look: [40, 100, 0] },
        ]
      : driving
        ? [
            { id: "drive", name: "주행장", pos: [0, 540, 420], look: [0, 0, 6] },
            { id: "map", name: "위에서", pos: [0, 640, 10], look: [0, 0, 0] },
            { id: "stand", name: "관람석", pos: [0, 250, 475], look: [0, 10, 0] },
          ]
        : [
            ...(field && focusFirst(field) ? [productShot(field)] : []),
            {
              id: "plaza",
              name: field || context ? "현장" : "광장",
              pos: id === "23-button-king" ? [38, 102, 231] : arcade
                ? [0, 184, 478]
                : field
                  ? [58, 230, 523]
                  : tall
                    ? [135, 250, 500]
                    : room
                      ? [120, 232, 440]
                      : crossing
                        ? school ? [66, 168, 410] : [6, 172, 440]
                        : station
                          ? [6, 190, 500]
                          : [78, 196, 483],
              look: id === "23-button-king" ? [0, 25, 0] : [station ? -62 : crossing && !school ? -42 : 0, arcade ? 123 : field ? 100 : station ? 88 : y, 0],
            },
            ...(id==="23-button-king"?[{id:"tail",name:"후미등",pos:[-143,61,42] as [number,number,number],look:[-25,34,0] as [number,number,number]}]:[]),
            ...(field && !focusFirst(field) ? [productShot(field)] : []),
            { id: "front", name: "정면", pos: arcade ? [0, 190, 318] : [0, y + 56, 320], look: [0, arcade ? 162 : y, 0] },
            { id: "above", name: "위에서", pos: [-130, 410, 160], look: [0, 20, 0] },
          ],
    missions: [],
    deviceMissions: (devices) =>
      field
        ? [fieldMission(field, devices)]
        : flight
          ? [...flightMissions, challenge(lesson, devices)]
          : driving
            ? [...drivingMissions, challenge(lesson, devices)]
            : context
              ? [
                  {
                    ...challenge(lesson, devices),
                    title: context[0],
                    goal: context[1],
                    explain: context[2],
                    hints: [context[2], lesson.goal],
                  },
                ]
              : [challenge(lesson, devices)],
    readings(s) {
      const v = signal(s);
      if (!v) return [];
      if (field) return [["실시간 출력", status(field, s)]];
      if (everyday(id)) return everydayReadings(id, s, v);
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
          {field && room && !camp && <Workbench id={field} w={room.w} d={room.d} />}
          {flight ? (
            <Flight />
          ) : driving ? (
            <>
              <DrivingRange />
              <At at={[0, 0, 28]} s={0.56}>
                <Machine />
              </At>
            </>
          ) : layout ? (
            <Site>{(key) => (camp ? <Camp key={key} /> : <Diorama key={key} L={layout} />)}</Site>
          ) : (
            everyday(id) && <Installation id={id} />
          )}
        </>
      );
    },
  };
}
