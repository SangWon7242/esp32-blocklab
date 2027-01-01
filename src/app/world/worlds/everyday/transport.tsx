import { parkingCentre, PARKING_SCALE } from "@/track/world/roadScale";
import { CyclePath } from "../CyclePath";
import { BIKE, BIKE_SCALE } from "@/track/world/roadScale";
import { dispatch, rescueStart, emptyRegister, shiftExample } from "@/track/world/venueMotion";
import { useTick } from "../../api";
import { CatmullRomCurve3, Vector3 } from "three";
import { Garage, Transit } from "../Venue";
import { useRef, type RefObject } from "react";
import type { Group } from "three";
import { At, Ball, Box, Car, Cyl, Person, Slab, mat } from "../../kit";
import { setInput, unmeasured, useWorldApi } from "../../api";
import { Interactable } from "../../interact";
import {
  Block,
  Light,
  Meter,
  Motion,
  RGB,
  Room,
  Sign,
  gold,
  ink,
  ivory,
  orange,
  out,
  pair,
  seq,
  teal,
  wood,
} from "./kit";

export function Stop({ school }: { school: boolean }) {
  const gait = useRef({ speed: 0 });
  const walker = useRef({ to: 0, red: false, run: -1 });
  return (
    <>
      <Transit school={school} />
      <Slab at={[0, -32]} size={[820, 117]} color="#dac8ad" />
      <Block p={[-107, 67, -52]} d={[134, 133, 36]} c={school ? "#ed9854" : "#426982"} />
      <Block p={[-107, 136, -47]} d={[150, 11, 70]} c={school ? ink : teal} />
      <Sign p={[-107, 111, -32]} w={123} h={25} text={school ? "어린이 보호구역" : "해안로   ·   03"} />
      {pair.map((k) => (
        <Block key={k} p={[-107 + k * 29, 65, -31]} d={[46, 50, 8]} c="#a9dcdf" />
      ))}
      <Motion
        update={(g, s, dt) => {
          if (!school || !s.world) {
            g.visible = false;
            return;
          }
          const red = !!out(s)?.leds[0];
          if (walker.current.run !== s.world.run) walker.current = { to: 0, red: false, run: s.world.run };
          const w = walker.current;
          if (red && !w.red) w.to = w.to === 0 ? 164 : 0;
          w.red = red;
          const distance = w.to - g.position.z;
          g.position.z += Math.sign(distance) * Math.min(dt * 43, Math.abs(distance));
          g.rotation.y = w.to === 0 ? Math.PI : 0;
          s.world.facts.crossing = g.position.z > 0 && g.position.z < 164;
          gait.current.speed = s.running && distance !== 0 ? 85 : 0;
          g.visible = school;
        }}
      >
        <At at={[0, 2, 0]} s={0.43}>
          <Person gait={gait} look={{ cap: gold, bag: orange }} />
        </At>
      </Motion>
      {!school && (
        <At at={[-92, 0, -10]} s={0.42}>
          <Person look={{ bag: teal }} />
        </At>
      )}
    </>
  );
}

export function Parking() {
  const api = useWorldApi();
  return (
    <>
      <Room wall="#94a6ae" floor="#64717f" window={false} plant={false} />
      <Sign p={[0, 166, -117]} text="P   17   ·   주차 보조" w={210} h={42} />
      {[-1, 1].map((k) => (
        <Slab key={k} size={[353, 5]} at={[0, 43 + k * 61]} color={ivory} y={1} />
      ))}
      <Block p={[125, 48, 43]} d={[10, 97, 110]} c={ink} />
      {seq(5).map((i) => (
        <Block key={i} p={[119, 40, 5 + 19 * i]} d={[4, 70, 9]} c={gold} />
      ))}
      <Light p={[125, 108, 43]} d={[24, 22, 79]} color="#ff1d0b" shine />
      <Block p={[0, 97, -115]} d={[143, 53, 10]} c={ink}/>
      <Meter
        p={[0, 97, -109]}
        w={120}
        read={(s) => {
          const d = s.devices.find((x) => x.kind === "ultrasonic");
          if (d && unmeasured(s, d)) return "측정 전";
          return d ? "간격   " + Math.round(s.sim?.inputs.distance[d.part] ?? 40) + " cm" : "—";
        }}
      />
      <Motion
        update={(g, s) => {
          const sonar = s.devices.find((d) => d.kind === "ultrasonic");
          g.visible = !unmeasured(s, sonar);
          const gap = sonar ? (s.sim?.inputs.distance[sonar.part] ?? 40) : 40;
          g.position.set(parkingCentre(gap), 0.5, 43);
        }}
      >
        <Interactable
          virtual
          hint="차를 좌우로 끌어 간격 바꾸기"
          onDrag={({ dx }) =>
            setInput(api.getState(), (i) => {
              const d = api.getState().devices.find((x) => x.kind === "ultrasonic");
              if (d) i.distance[d.part] = Math.max(2, Math.min(200, (i.distance[d.part] ?? 40) - dx * 0.35));
            })
          }
        >
          <At at={[0, 0, 0]} s={PARKING_SCALE}>
            <Car look={{ color: "#18b8bf" }} />
          </At>
        </Interactable>
      </Motion>
    </>
  );
}

export function Ambulance() {
  const vehicle = useRef<Group>(null),
    speed = useRef(0),
    state = useRef(rescueStart()),
    run = useRef(-1);
  useTick((s, dt, w) => {
    if (run.current !== w.run || !s.running) {
      state.current = rescueStart();
      run.current = w.run;
    }
    const r = state.current;
    dispatch(r, out(s)?.hz ?? 0, s.running ? dt : 0);
    speed.current = r.speed / 0.66;
    if (vehicle.current) vehicle.current.position.x = r.x;
    w.facts.rescueX = r.x;
    w.facts.door = r.door;
  });
  return (
    <>
      <Garage rescue />
      <Slab at={[0, 0]} size={[1600, 176]} color="#556373" />
      {pair.map((side) => (
        <Slab key={side} size={[1600, 3]} at={[0, side * 80]} color={ivory} y={0.55} />
      ))}
      <Block p={[0, 74, -147]} d={[390, 152, 63]} c="#d0e1db" />
      <Sign p={[0, 127, -113]} w={190} h={28} c="#bd403a" text="119    응급 출동" />
      <group ref={vehicle}>
        <At at={[0, 0.55, 0]} s={0.66}>
          <Car speed={speed} look={{ color: ivory, kind: "truck" }} />
          {/* 옆면(위로 갈수록 안으로 기운다)에 붙인 빨간 띠와 십자 */}
          {pair.map((z) => (
            <group key={z}>
              {(
                [
                  [-78, 98, 196, 9],
                  [-78, 134, 46, 14],
                  [-78, 134, 14, 46],
                ] as const
              ).map(([x, y, w, h]) => (
                <Box
                  key={w}
                  size={[w, h, 1.6]}
                  at={[x, y, z * (78 - (11.7 * (y - 86)) / 90)]}
                  rot={[z * -0.129, 0, 0]}
                  mat={mat("#e9463c")}
                  cast={false}
                />
              ))}
            </group>
          ))}
        </At>
        {pair.map((k) => (
          <group key={k}>
            <Light
              p={[k * 18 - 32, 121, 0]}
              d={[34, 11, 48]}
              color={k > 0 ? "#209dff" : "#ff2121"}
              read={(s) => {
                const hz = out(s)?.hz ?? 0;
                return hz && (k > 0 ? hz < 850 : hz >= 850) ? 1 : 0;
              }}
            />
          </group>
        ))}
      </group>
    </>
  );
}

const cable = new CatmullRomCurve3(
  [
    [-49, 96, 13],
    [-36, 71, 36],
    [-33, 17, 61],
    [-13, 9, 68],
    [-8, 29, 66],
    [-7, 45, 56],
  ].map(([x, y, z]) => new Vector3(x, y, z)),
);

function Register() {
  const reg = useRef(emptyRegister()),
    count = useRef(0),
    run = useRef(-1);
  useTick((s, dt, w) => {
    if (run.current !== w.run || !s.running) {
      reg.current = emptyRegister();
      run.current = w.run;
      count.current = 0;
    }
    const leds = out(s)?.leds;
    if (!leds?.some((x) => x !== undefined)) return;
    count.current = shiftExample(reg.current, leds.map((x) => (x ? "1" : "0")).join(""), dt);
  });
  return (
    <group position={[70, 154, -85]}>
      <Block p={[0, 0, 0]} d={[175, 39, 5]} c={ink} />
      <Meter
        p={[0, 10, 4]}
        w={171}
        h={17}
        read={() => (count.current === 8 ? "원리 예시 · 동시 출력" : "원리 예시 · 전송 " + count.current + "/8")}
      />
      {seq(8).map((i) => (
        <group key={i} position={[(i - 3.5) * 19, 0, 5]}>
          <Light
            p={[0, -2, 0]}
            d={[14, 6, 2]}
            color="#ffb234"
            read={() => Number(reg.current.pending[i + count.current - 8] ?? 0)}
          />
          <Light p={[0, -12, 0]} d={[14, 6, 2]} color="#48eda9" read={() => Number(reg.current.latched[i])} />
        </group>
      ))}
    </group>
  );
}
export function Battery() {
  return (
    <>
      <Garage rescue={false} />
      <Register />
      <mesh material={mat("#202739")} castShadow>
        <tubeGeometry args={[cable, 36, 3, 8, false]} />
      </mesh>
      <Cyl at={[-7, 45, 54]} rot={[Math.PI / 2, 0, 0]} h={24} r={7} mat={mat(gold)} />
      <Cyl at={[-50, 96, 13]} rot={[0, 0, Math.PI / 2]} h={12} r={7} mat={mat(ink)} />
      <Slab size={[592, 292]} at={[0, 0]} color="#677d82" />
      <Block p={[-89, 77, 0]} d={[78, 155, 55]} c={ivory} />
      <Block p={[-89, 86, 29]} d={[65, 122, 5]} c={ink} />
      <Block p={[-89, 153, 0]} d={[43, 12, 30]} c={teal} />
      {seq(8).map((i) => (
        <Light
          key={i}
          p={[-89, 37 + i * 14, 33]}
          d={[49, 10, 5]}
          color={i < 2 ? "#ff9a26" : "#39f9a8"}
          read={(s) => out(s)?.leds[i] ?? 0}
        />
      ))}
      <At at={[65, 2, 11]} s={0.52}>
        <Car look={{ color: "#28c6c9" }} />
      </At>
      <Meter p={[-89, 14, 29]} w={69} h={19} read={(s) => (out(s)?.leds.filter(Boolean).length ?? 0) + " / 8"} />
      <Sign p={[70, 118, -85]} w={157} h={26} text="전기차 잔량 모형" c={teal} />
      <Block p={[70, 55, -88]} d={[8, 111, 6]} c={ink} />
    </>
  );
}
/** 자전거. night: 자전거만 (달리는 장면이 배경을 따로 깐다). wheels 를 주면 바퀴를 돌릴 수 있다 */
export function Bike({ night = false, wheels }: { night?: boolean; wheels?: RefObject<(Group | null)[]> }) {
  const press = useRef({ run: -1, held: 0, last: 0 });
  useTick((s, dt, w) => {
    if (night) return;
    if (!s.running || press.current.run !== w.run) press.current = { run: w.run, held: 0, last: 0 };
    const b = s.devices.find((d) => d.kind === "button"),
      v = press.current;
    if (!s.running || !b || unmeasured(s, b)) {
      w.facts.press = "";
      return;
    }
    if (s.sim?.inputs.pressed[b.part]) {
      v.held += dt;
    } else {
      if (v.held) {
        v.last = v.held;
        v.held = 0;
      }
    }
    w.facts.press = v.held || v.last ? (v.held ? "누르는 중 " : "직전 ") + (v.held || v.last).toFixed(2) + "초" : "";
  });
  return (
    <>
      {!night && <CyclePath />}
      <group position={[0, night ? 0 : 0.58, 0]} scale={night ? 1 : BIKE_SCALE}>
        {pair.map((k, n) => (
          <group
            key={k}
            position={[k * BIKE.axle, BIKE.radius, 0]}
            ref={(g) => {
              if (wheels) wheels.current[n] = g;
            }}
          >
            <mesh material={mat(ink)} castShadow>
              <torusGeometry args={[36.4, 2.6, 8, 48]} />
            </mesh>
            <mesh material={mat("#b6c8cb")}>
              <torusGeometry args={[33.5, 1.2, 8, 48]} />
            </mesh>
            {seq(9).map((i) => (
              <Block key={i} p={[0, 0, 0]} d={[66, 0.8, 0.8]} angle={(i * Math.PI) / 9} c="#aebfc6" />
            ))}
            <Cyl at={[0, 0, 0]} r={5} h={13} rot={[1.57, 0, 0]} mat={mat(ink)} />
          </group>
        ))}
        <Block p={[-37, 41, 0]} d={[80, 8, 8]} c={gold} />
        <Block p={[-46, 67, 0]} d={[83, 8, 8]} angle={0.74} c={gold} />
        <Block p={[-9, 69, 0]} d={[8, 80, 8]} angle={0.31} c={gold} />
        <Block p={[19, 94, 0]} d={[74, 9, 9]} c={gold} />
        <Block p={[27, 69, 0]} d={[82, 8, 8]} angle={0.79} c={gold} />
        <Block p={[61, 76, 0]} d={[10, 96, 10]} angle={0.33} c={ink} />
        <Block p={[-21, 110, 0]} d={[39, 10, 17]} c={wood} />
        <Block p={[46, 125, 0]} d={[26, 7, 42]} c={ink} />
        {!night && (
          <>
            <Block p={[-64, 92, 0]} d={[72, 8, 13]} c={ink} />
            <Block p={[-96, 97, 0]} d={[10, 16, 17]} c={ink} />
            <RGB p={[-101, 97, 0]} d={[5, 11, 13]} />
            <Block p={[-15, 20, 0]} d={[3, 43, 3]} angle={-0.36} c={ink} />
          </>
        )}
        <Cyl at={[3, 41, 0]} h={10} r={12} rot={[Math.PI / 2, 0, 0]} mat={mat(ink)} />
        {pair.map((k) => (
          <Block key={k} p={[-35, 40 + k * 9, 5]} d={[78, 1.7, 1.6]} angle={k * 0.055} c={ink} />
        ))}
      </group>
    </>
  );
}
export function Air() {
  return (
    <>
      {seq(8).map((i) => (
        <Motion
          key={i}
          update={(g, s, dt) => {
            const f = out(s)?.fan ?? 0;
            g.visible = !!f;
            g.position.z = ((g.position.z + dt * f * 172 + 330) % 220) - 110;
          }}
        >
          <Ball
            r={3}
            scale={[1, 1, 3]}
            at={[(i % 4) * 18 - 25, 75 + Math.floor(i / 4) * 31, i * 6 - 22]}
            mat={mat("#a3f7ff", { emissive: "#91d7ff", glow: 0.8 })}
          />
        </Motion>
      ))}
    </>
  );
}
