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
import { At, Ball, Box, Bush, Car, Cloud, Cyl, Glow, Ground, Label, PAL, Slab, Tree, ease, mat, useOwnMat } from "../kit";

const ink = "#243854",
  cream = "#fff2d6",
  coral = "#ef6546";
const colors = ["#ff3025", "#ffbe00", "#14ef88"];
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

function Beacon({ index, target, color }: { index: number; target: Lesson["target"]; color: string }) {
  const bulb = useOwnMat("#313e54", { emissive: color });
  const power = useRef(0),
    jet = useRef<Group>(null);
  const wave = target === "wave",
    bar = target === "bar",
    traffic = target === "traffic";
  const radius = traffic ? 14 : bar ? 9 : wave ? 13 : 34;
  useTick((s, dt) => {
    const v = signal(s);
    const [r = 0, g = 0, b = 0] = v?.rgb ?? [];
    if (target === "color") bulb.emissive.setRGB(r, g, b);
    power.current = target === "color" ? Math.max(r, g, b) : (v?.leds[index] ?? 0);
    bulb.emissiveIntensity = target === "color" ? 1.6 : power.current * 1.8;
    if (jet.current) jet.current.scale.y = ease(jet.current.scale.y, 0.1 + power.current, dt, 14);
  });
  return (
    <>
      {(wave || bar) && (
        <group ref={jet}>
          <Cyl at={[0, 48, 0]} r={radius * 0.8} h={96} mat={bulb} />
          <Ball at={[0, 96, 0]} r={radius} mat={bulb} />
        </group>
      )}
      {!wave && !bar && <Ball at={[0, 0, 0]} r={radius} mat={bulb} />}
      {target !== "color" && <Glow at={[0, wave || bar ? 10 : 0, radius]} size={radius * 5} color={color} power={power} />}
    </>
  );
}

function Street({ traffic }: { traffic: boolean }) {
  const car = useRef<Group>(null),
    speed = useRef(0),
    seen = useRef({ run: -1 });
  const sonar = useViewer((s) => s.devices.find((d) => d.kind === "ultrasonic"));
  useTick((s, dt, w) => {
    if (!car.current) return;
    const pos = car.current.position;
    if (newRun(w, seen.current)) pos.x = -210;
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
        <Box size={[12, 46, 78]} at={[100, 23, 84]} mat={mat(coral)} />
      )}
      <group ref={car} scale={0.275} position={[-210, 2, 84]}>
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
    if (cone.current) cone.current.scale.z = ease(cone.current.scale.z, v?.hz ? 1.7 : 0.6, dt, 22);
  });
  return (
    <>
      <Box size={[192, 96, 20]} at={[0, 85, 0]} mat={mat(ink)} />
      <Label at={[0, 86, 11]} w={174} h={78} text={text.replaceAll(" / ", "\n")} bg="#112138" fg="#70fada" glow={0.7} />
      {[-1, 1].map((side) => (
        <Box key={side} size={[12, 48, 15]} at={[side * 64, 24, 0]} mat={mat(ink)} />
      ))}
      {audio && (
        <group ref={cone}>
          {[-1, 1].map((side) => (
            <Ball key={side} at={[side * 58, 27, 12]} r={22} mat={mat(coral)} />
          ))}
        </group>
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
  return (
    <>
      <Cyl at={[0, 3, 0]} r={street ? 25 : 121} h={7} mat={mat(ink)} />
      {street && <Street traffic={traffic} />}
      {target === "angle" || target === "reverse" ? (
        <Machine fan={target === "reverse"} antenna={false} />
      ) : ["screen", "web", "digits", "pitch", "sound"].includes(target) ? (
        <Display target={target} />
      ) : (
        <>
          {!bars && <Cyl at={[0, 57, 0]} h={110} r={7} mat={mat(ink)} />}
          {traffic && <Box at={[0, 113, 0]} size={[44, 122, 26]} mat={mat(ink)} />}
          {target === "wave" && <Cyl at={[0, 7, 0]} r={110} h={4} mat={mat(PAL.water)} />}
          {range(Math.max(1, leds.length)).map((i) => (
            <At
              key={i}
              at={traffic ? [0, 150 - i * 37, 13] : bars ? [((i - (leds.length - 1) / 2) * 200) / leds.length, 10, 0] : [0, 110, 0]}
            >
              <Beacon index={i} target={target} color={traffic ? colors[i] : bars ? "#27e3fb" : (leds[i]?.color ?? "#ffd469")} />
            </At>
          ))}
        </>
      )}
      {buttons.map((d, i) => (
        <At key={d.part} at={[(i - (buttons.length - 1) / 2) * 62 + (street ? 102 : 0), 0, street ? 0 : 86]}>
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
          <Label text={d.kind === "touch" ? "터치" : "IO" + d.pin} w={32} h={14} at={[0, 31, 18]} />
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
  const y = room ? 46 : 73;
  return {
    id,
    title: lesson.title,
    about: lesson.goal,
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
            { id: "plaza", name: "광장", pos: [120, room ? 232 : 203, 440], look: [0, y, 0] },
            { id: "front", name: "정면", pos: [0, y + 56, 320], look: [0, y, 0] },
            { id: "above", name: "위에서", pos: [-130, 410, 160], look: [0, 20, 0] },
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
