import { useRef } from "react";
import { At, Ball, Box, Car, Cyl, Person, Slab, mat } from "../../kit";
import { setInput, unmeasured, useWorldApi } from "../../api";
import { Interactable } from "../../interact";
import { Block, Light, Meter, Motion, Park, RGB, Room, Sign, gold, ink, ivory, orange, out, pair, seq, teal, wood } from "./kit";

export function Baggage() {
  return (
    <>
      <Room wall="#94bace" window={false} />
      <Sign p={[0, 151, -116]} text="도착    ✈    수하물 찾는 곳    →" w={258} h={38} />
      <Block p={[0, 34, 0]} d={[358, 54, 99]} c={ink} />
      {seq(20).map((i) => (
        <Cyl key={i} at={[i * 17 - 161, 63, 0]} r={7} h={94} rot={[1.57, 0, 0]} mat={mat("#97a7b8")} />
      ))}
      {seq(5).map((i) => (
        <Light key={i} p={[(i - 2) * 66, 40, 51]} d={[54, 18, 5]} color="#4affe3" read={(s) => out(s)?.leds[i] ?? 0} />
      ))}
      <Motion
        update={(g, s, dt) => {
          const i = out(s)?.leds.findIndex((v) => !!v) ?? -1;
          g.visible = i >= 0;
          if (i < 0) return;
          const to = (i - 2) * 66;
          if (g.position.x > to + 40 || !dt) g.position.x = to;
          else g.position.x += (to - g.position.x) * Math.min(1, dt * 26);
        }}
      >
        <Block p={[0, 92, 0]} d={[54, 43, 34]} c={orange} />
        <Block p={[0, 115, 0]} d={[22, 6, 8]} c={ink} />
        {pair.map((k) => (
          <Block key={k} p={[k * 15, 92, 0]} d={[4, 45, 36]} c={ivory} />
        ))}
      </Motion>
    </>
  );
}

export function Stop({ school }: { school: boolean }) {
  const gait = useRef({ speed: 0 });
  const walker = useRef({ to: 0, red: false, run: -1 });
  return (
    <>
      <Park />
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
        <At at={[0, 2, 0]} s={0.51}>
          <Person gait={gait} look={{ cap: gold, bag: orange }} />
        </At>
      </Motion>
      {!school && (
        <At at={[-73, 0, -5]} s={0.57}>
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
      <Room wall="#94a6ae" floor="#64717f" window={false} />
      <Sign p={[0, 139, -117]} text="P   17   ·   주차 보조" w={210} h={42} />
      {[-1, 1].map((k) => (
        <Slab key={k} size={[353, 5]} at={[0, 43 + k * 61]} color={ivory} y={1} />
      ))}
      <Block p={[125, 48, 43]} d={[10, 97, 110]} c={ink} />
      {seq(5).map((i) => (
        <Block key={i} p={[119, 40, 5 + 19 * i]} d={[4, 70, 9]} c={gold} />
      ))}
      <Light p={[125, 108, 43]} d={[24, 22, 79]} color="#ff1d0b" shine />
      <Meter
        p={[0, 81, -42]}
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
          g.position.set(43 - gap, 2, 43);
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
          <At at={[0, 0, 0]} s={0.39}>
            <Car look={{ color: "#18b8bf" }} />
          </At>
        </Interactable>
      </Motion>
    </>
  );
}

export function Port() {
  return (
    <>
      <Park sea />
      <Block p={[116, -3, 0]} d={[232, 16, 320]} c="#8a8b84" />
      {pair.map((k) => (
        <At key={k} at={[130, 22, k * 92]}>
          <Block p={[0, 0, 0]} d={[109, 36, 54]} c={k > 0 ? teal : orange} />
          {seq(8).map((j) => (
            <Block key={j} p={[13 * j - 44, 0, 27]} d={[3, 33, 3]} c={ivory} />
          ))}
        </At>
      ))}
      <Block p={[-118, 4, 0]} d={[117, 20, 245]} c={ink} />
      <Block p={[-118, 16, 0]} d={[106, 10, 235]} c={ivory} />
      <Block p={[-118, 38, -76]} d={[90, 40, 51]} c={teal} />
      <Block p={[-118, 43, -49]} d={[78, 12, 6]} c={ink} />
      <Sign p={[-117, 10, 124]} text="해솔 18호" w={87} h={19} />
      <Slab at={[106, 0]} size={[49, 53]} color={gold} y={5.4} />
      <Meter
        p={[34, 17, 150]}
        w={64}
        h={22}
        read={(s) => {
          const a = out(s)?.angle;
          return a === undefined ? "—" : Math.round(a) + "°";
        }}
      />
    </>
  );
}
export function Ambulance() {
  return (
    <>
      <Park />
      <Slab at={[0, 50]} size={[890, 232]} color="#556373" />
      {seq(12).map((i) => (
        <Slab key={i} size={[33, 4]} at={[i * 65 - 350, 112]} color={ivory} y={1} />
      ))}
      <Block p={[0, 74, -147]} d={[390, 152, 63]} c="#d0e1db" />
      <Sign p={[0, 127, -113]} w={190} h={28} c="#bd403a" text="119    응급 출동" />
      <At at={[0, 0, 0]} s={0.66}>
        <Car look={{ color: ivory, kind: "truck" }} />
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
    </>
  );
}
export function Battery() {
  return (
    <>
      <Park />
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
      <Sign p={[70, 124, -85]} w={157} h={33} text="전기차 잔량 모형" c={teal} />
      <Block p={[70, 55, -88]} d={[8, 111, 6]} c={ink} />
    </>
  );
}
export function Bike({ night = false }: { night?: boolean }) {
  return (
    <>
      {!night && (
        <>
          <Park />
          <Slab at={[0, 30]} size={[730, 160]} color="#456477" />
        </>
      )}
      {pair.map((k) => (
        <At key={k} at={[k * 74, 40, 0]}>
          <mesh material={mat(ink)} castShadow>
            <torusGeometry args={[35.5, 3.5, 8, 32]} />
          </mesh>
          {seq(5).map((i) => (
            <Block key={i} p={[0, 0, 0]} d={[68, 1.6, 1.6]} angle={(i * Math.PI) / 5} c="#aebfc6" />
          ))}
          <Cyl at={[0, 0, 0]} r={5} h={13} rot={[1.57, 0, 0]} mat={mat(ink)} />
        </At>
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
          <RGB p={[-88, 103, 0]} d={[45, 21, 19]} />
        </>
      )}
    </>
  );
}
export function Chime() {
  return (
    <>
      <Room wall="#c5e1e1" window={false} />
      <Sign p={[0, 149, -112]} text="2번 승강장    ·    안내 방송" w={260} h={33} />
      <Block p={[0, 59, 0]} d={[300, 81, 22]} c={ink} />
      {[262, 294, 330, 349, 392, 440, 494, 523].map((hz, i) => (
        <At key={i} at={[i * 35 - 123, 61, 14]}>
          <Light p={[0, 0, 0]} d={[30, 57 - i * 3, 8]} color="#ffac2d" read={(s) => (out(s)?.hz === hz ? 1 : 0)} />
          <Sign p={[0, -26, 6]} text={String(hz)} w={31} h={13} />
        </At>
      ))}
      <Meter p={[0, 112, 0]} read={(s) => (out(s)?.hz ?? 0) + " Hz"} />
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
