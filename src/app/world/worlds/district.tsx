import { applications, everyday, type EverydayId } from "@/track/world/everyday";
import { Garden, Desk, Sleep, Kitchen, Hall, Festival, LampPath } from "./everyday/spaces";
import { Port, Chime, Baggage, Air, Ambulance, Stop, Parking, Bike, Battery } from "./everyday/transport";
import { Light, Motion } from "./everyday/kit";
import { everydayReadings } from "./everyday/readings";
import { Flight } from "./Flight";
import { flightMissions, RINGS, STARS } from "@/track/world/flight";
import { DrivingRange } from "./DrivingRange";
import { drivingMissions } from "@/track/world/drive";
import { useLayoutEffect, useRef, useState } from "react";
import { useThree } from "@react-three/fiber";
import type { Group } from "three";
import { lessons, type Lesson, type LessonId } from "@/track/world/lessons";
import { challenge, response } from "@/track/world/response";
import { Diorama, dioramaRoom } from "../../track/wiring3d/diorama";
import { siteLayout } from "../../track/wiring3d/layout";
import { useViewer, type ViewerState } from "../../track/wiring3d/store";
import { newRun, setInput, useTick, useWorldApi, type WorldDef } from "../api";
import { Interactable } from "../interact";
import { At, Ball, Box, Bush, Car, Cloud, Cyl, Ground, Label, PAL, Slab, Tree, ease, mat } from "../kit";

const ink = "#243854",
  cream = "#fff2d6",
  coral = "#ef6546";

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

function Crossing({ school }: { school: boolean }) {
  const car = useRef<Group>(null),
    speed = useRef(0),
    seen = useRef({ run: -1 });
  useTick((s, dt, w) => {
    if (!car.current) return;
    const pos = car.current.position;
    if (newRun(w, seen.current)) pos.x = -202;
    speed.current = 0;
    if (!s.running) return;
    const lights = signal(s)?.leds;
    const go = lights?.[2] && !lights[0] && !lights[1] && !w.facts.crossing;
    const next = pos.x + dt * 92;
    pos.x = !go && pos.x <= -84 ? Math.min(-84, next) : next;
    if (pos.x > 415) pos.x = -415;
    speed.current = pos.x === -84 ? 0 : 92 / 0.275;
  });
  return (
    <>
      <Stop school={school} />
      <Slab size={[940, 115]} at={[0, 84]} color={PAL.asphalt} />
      {range(7).map((i) => (
        <Slab key={i} size={[55, 8]} at={[0, 44 + i * 14]} color={cream} y={1.2} />
      ))}
      <Slab size={[5, 103]} at={[-31, 84]} color={cream} y={1.1} />
      <group ref={car} scale={0.275} position={[-202, 2, 84]}>
        <Car speed={speed} look={{ color: school ? "#ff9422" : "#14a4ab", kind: school ? "car" : "van" }} />
      </group>
      <At at={[48, 0, -37]}>
        <Cyl at={[0, 50, 0]} r={6} h={100} mat={mat(ink)} />
        <Box at={[0, 117, 0]} size={[44, 117, 24]} mat={mat(ink)} />
        {["#ff3025", "#ffbe00", "#14ef88"].map((color, i) => (
          <Light key={i} p={[0, 152 - i * 35, 13]} d={[28, 28, 28]} round color={color} read={(s) => signal(s)?.leds[i] ?? 0} />
        ))}
      </At>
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
      return (
        <>
          <Kitchen digits />
          {panel(0, 65, 4, 0.7)}
        </>
      );
    case "07-fan":
      return (
        <>
          <Garden n={n} />
          <At at={[0, 6, 4]} s={0.65}>
            <Machine fan antenna={false} />
          </At>
          <Air />
        </>
      );
    case "11-button-touch":
    case "13-clap-dial":
      return <Desk studio={n === "13"} />;
    case "12-melody-buzzer":
      return <Chime />;
    case "14-light-sensor":
      return (
        <>
          <LampPath />
          <Motion
            update={(g, _s, _dt, t) => {
              g.position.x = ((t * 43 + 390) % 780) - 390;
            }}
          >
            <At at={[0, 1, 70]} s={0.45}>
              <Bike night />
            </At>
          </Motion>
        </>
      );
    case "15-temp-humidity":
      return <Garden n={n} />;
    case "17-ultrasonic":
      return <Parking />;
    case "18-servo":
      return (
        <>
          <Port />
          <Machine fan={false} antenna={false} />
        </>
      );
    case "20-keypad-ir":
      return <Kitchen digits={false} />;
    case "21-oled":
      return (
        <>
          <Festival id={n} />
          {panel(34, 55, 10, 0.76)}
        </>
      );
    case "22-rfid":
    case "24-interrupt":
    case "25-web-led":
    case "60-pull-resistor":
      return <Hall n={n} />;
    case "23-button-king":
      return <Bike />;
    case "26-web-sensors":
    case "29-sensor-diary":
      return (
        <>
          <Garden n={n} />
          {panel(0, 7, 0, 0.9)}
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
          {panel(0, 55, 0, 0.75)}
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
        <At at={[88, 0, 112]}>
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
              <Cyl r={20} h={13} at={[0, 35, 0]} mat={mat("#e5652f")} />
              <Box at={[0, 42, -10]} size={[4, 3, 18]} mat={mat(cream)} />
            </Motion>
          </Interactable>
          <Label at={[0, 17, 25]} w={39} h={16} text="손잡이" />
        </At>
      )}
      {buttons.map((d, i) => (
        <At key={d.part} at={[(i - (buttons.length - 1) / 2) * 62 + (street ? 115 : 0), 0, street ? 0 : 114]} s={0.75}>
          <Cyl at={[0, 24, 0]} r={18} h={48} mat={mat(cream)} />
          <Interactable
            hint={d.kind === "touch" ? "터치하기" : "버튼 누르기"}
            virtual
            onHold={(down) =>
              setInput(api.getState(), (input) => {
                input.pressed[d.part] = down;
              })
            }
          >
            <Cyl at={[0, 52, 0]} r={15} h={10} mat={mat(i ? PAL.blue : coral)} />
          </Interactable>
          <Label text={d.kind === "touch" ? "터치" : (names[d.pin] ?? "IO" + d.pin)} w={32} h={14} at={[0, 31, 18]} />
        </At>
      ))}
    </>
  );
}

export function lessonWorld(id: LessonId): WorldDef {
  const lesson = lessons[id],
    room = dioramaRoom(id);
  const layout = room && siteLayout(room);
  const context = everyday(id) ? applications[id] : undefined;
  const dusk = lesson.theme === "stage" || id === "02-breathing-led" || id === "14-light-sensor";
  const flight = id === "16-tilt-pir";
  const driving = id === "19-joystick";
  const game = flight || driving;
  const y = room ? 46 : 73;
  return {
    id,
    title: context?.[0] ?? lesson.title,
    about: context?.[1] ?? lesson.goal,
    look: { sky: dusk ? ["#453675", "#ffb692"] : ["#60b8f7", "#ffe9cd"], sun: [-3, 6, 4], fog: game ? [1500, 3600] : [560, 1550] },
    radius: game ? 700 : 1200,
    game,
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
            {
              id: "plaza",
              name: context ? "현장" : "광장",
              pos: [room ? 120 : 78, room ? 232 : 196, room ? 440 : 483],
              look: [0, y, 0],
            },
            { id: "front", name: "정면", pos: [0, y + 56, 320], look: [0, y, 0] },
            { id: "above", name: "위에서", pos: [-130, 410, 160], look: [0, 20, 0] },
          ],
    missions: [],
    deviceMissions: (devices) =>
      flight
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
          {!game && layout && <District theme={lesson.theme} />}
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
            everyday(id) && <Installation id={id} />
          )}
        </>
      );
    },
  };
}
