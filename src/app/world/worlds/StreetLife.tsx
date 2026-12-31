import { CROSSING } from "@/track/world/roadScale";
import { useRef } from "react";
import { advanceCrossing, crossingStart } from "@/track/world/venueMotion";
import { Car, Person, Slab } from "../kit";
import { Motion, out, Meter } from "./everyday/kit";
import { PointLight, type Group } from "three";

export function CrossingTraffic() {
  const walker = useRef<Group>(null),
    gait = useRef({ speed: 0 }),
    wheels = useRef(0);
  const state = useRef(crossingStart());
  return (
    <>
      <group ref={walker} position={[7, 6, 105]}>
        <Person scale={0.46} gait={gait} look={{ shirt: "#168076", cap: "#ffc652", bag: "#2f4678" }} />
      </group>
      <Motion
        update={(g, s, dt, t) => {
          if (!t || t === dt) state.current = crossingStart();
          const c = state.current,
            v = out(s);
          const m = advanceCrossing(c, !!v?.rgb[1] && !v.rgb[0], v?.angle ?? 0, dt);
          wheels.current = dt ? m.speed / CROSSING.scale : 0;
          g.position.set(c.car, 4.7, 12);
          gait.current.speed = m.walking ? 130 : 0;
          if (walker.current) {
            walker.current.position.z = c.z;
            walker.current.rotation.y = c.destination > 0 && c.z !== c.destination ? 0 : Math.PI;
          }
        }}
      >
        <group scale={CROSSING.scale}>
          <Car speed={wheels} look={{ color: "#3087b8" }} />
        </group>
      </Motion>
      <Meter
        p={[-158, 95, -76]}
        w={100}
        h={20}
        read={(s) => {
          const v = out(s);
          if (state.current.z !== state.current.destination) return "건너는 중";
          if (!v?.rgb[1] || v.rgb[0]) return "신호 대기";
          return (v.angle ?? 0) < 75 ? "차단기 대기" : "통행 가능";
        }}
      />
    </>
  );
}

export function RiverTraffic() {
  const speed = useRef(0);
  return (
    <>
      <Motion
        update={(g, _s, dt, t) => {
          g.position.set(((t * 116 + 320) % 1100) - 550, 4.7, 117);
          speed.current = dt ? 116 / 0.32 : 0;
        }}
      >
        <group scale={0.32}>
          <Car speed={speed} lights={0.75} look={{ color: "#e1953e" }} />
        </group>
      </Motion>
      {[-187, -40, 187].map((x) => (
        <Motion
          key={x}
          update={(g, s) => {
            const power = out(s)?.leds[0] ?? 0;
            g.visible = power > 0.01;
            g.scale.set(0.6 + power * 0.4, 1, 1);
            const lamp = g.children[0];
            if (lamp instanceof PointLight) lamp.intensity = 8500 * power;
            g.position.set(x, 0, 0);
          }}
        >
          <pointLight position={[0, 58, 1]} intensity={8500} distance={115} color="#ffcc83" />
          {[0, 1, 2, 3, 4].map((i) => (
            <Slab key={i} size={[34 - i * 4, 4]} at={[Math.sin(i * 7) * 4, -250 - i * 17]} color="#ffdda3" y={-3.4} />
          ))}
        </Motion>
      ))}
    </>
  );
}
