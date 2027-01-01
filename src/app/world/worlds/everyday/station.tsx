import { useRef } from "react";
import { carriageCentre, CARRIAGES, moveTrain, newTrain, type Train } from "@/track/world/arrivals";
import { SubwayModel } from "../../../track/wiring3d/subwayModel";
import { At, Cyl, Ground, Person, mat } from "../../kit";
import { Prop } from "../props";
import { Block, Light, Meter, Motion, Sign, gold, ink, ivory, orange, out, pair, seq, teal, wood } from "./kit";

const TRACK_Z = -118, BED_Y = -52;

/** 지하철 세 칸. 부저 소리를 들으면 들어와 서고, 조용해지면 떠난다 */
function Subway() {
  const train = useRef<Train>(newTrain()), run = useRef(-1);
  const mats = {
    body: mat("#eef0ea", { rough: 0.4, metal: 0.2 }), door: mat("#cfd9db", { rough: 0.4, metal: 0.25 }), glass: mat("#2f4a63", { rough: 0.2, metal: 0.25 }),
    dark: mat("#2a2f36", { rough: 0.7 }), band: mat(teal), lamp: mat("#fff6d8", { emissive: "#ffe9a8", glow: 0.8 }),
  };
  return (
    <Motion
      update={(g, s, dt) => {
        if (s.world && run.current !== s.world.run) {
          run.current = s.world.run;
          train.current = newTrain();
        }
        train.current = moveTrain(train.current, (out(s)?.hz ?? 0) > 0, dt);
        g.position.x = train.current.x;
      }}
    >
      {seq(CARRIAGES).map((i) => (
        <At key={i} at={[carriageCentre(i), BED_Y + 17, TRACK_Z]} rotY={Math.PI}>
          <SubwayModel head={!i} mats={mats} />
        </At>
      ))}
    </Motion>
  );
}

export function Station() {
  return (
    <>
      <Ground r={1700} y={BED_Y - 4} color="#7d776f" />
      {/* 승강장: 가장자리 흰 돌 · 노란 점자 블록 */}
      <Block p={[0, BED_Y / 2, 120]} d={[2200, -BED_Y, 340]} c="#d5d3c8" />
      {seq(19).map((i) => <Block key={i} p={[(i - 9) * 80, 0.2, 130]} d={[1.6, 0.8, 318]} c="#bdbbb0" />)}
      {seq(4).map((i) => <Block key={i} p={[0, 0.2, 40 + i * 70]} d={[1500, 0.8, 1.6]} c="#bdbbb0" />)}
      <Block p={[0, 0.6, -45]} d={[2200, 2, 10]} c={ivory} />
      <Block p={[0, 0.8, -26]} d={[2200, 2, 15]} c={gold} />
      {seq(17).map((i) => (
        <At key={i} at={[(i - 8) * 110.5, BED_Y - 1, TRACK_Z]} rotY={Math.PI / 2} s={1.32}>
          <Prop name="Track" />
        </At>
      ))}
      <Subway />
      {/* 건너편 벽 */}
      <Block p={[0, 90, -206]} d={[2200, 300, 12]} c="#c5dcdc" />
      <Block p={[0, 128, -199]} d={[2200, 14, 3]} c={teal} />
      {seq(5).map((i) => (
        <Sign key={i} p={[(i - 2) * 330, 74, -198]} text="해솔역" w={92} h={30} c={teal} />
      ))}
      {/* 천장에서 내려온 안내판 */}
      <Block p={[0, 246, -30]} d={[2200, 12, 60]} c={ivory} />
      {pair.map((k) => <Cyl key={k} at={[k * 96, 226, -20]} r={2} h={34} mat={mat(ink)} />)}
      <Sign p={[0, 194, -14]} text="2번 승강장    ·    안내 방송" w={250} h={32} />
      <Block p={[0, 194, -18]} d={[254, 36, 6]} c={ink} />
      {pair.map((k) => <Block key={k} p={[k * 285, 122, 10]} d={[24, 244, 24]} c="#eef0ea" />)}
      {/* 음판: 지금 울리는 음이 켜진다 */}
      <At at={[0, 0, 78]} s={0.62}>
        <Block p={[0, 49, 0]} d={[300, 81, 22]} c={ink} />
        {pair.map((k) => <Block key={k} p={[k * 118, 4, 0]} d={[34, 8, 46]} c={ink} />)}
        {[262, 294, 330, 349, 392, 440, 494, 523].map((hz, i) => (
          <At key={i} at={[i * 35 - 123, 51, 14]}>
            <Light p={[0, 0, 0]} d={[30, 57 - i * 3, 8]} color="#ffac2d" read={(s) => (out(s)?.hz === hz ? 1 : 0)} />
            <Sign p={[0, -26, 6]} text={String(hz)} w={31} h={13} />
          </At>
        ))}
        <Block p={[0, 103, 0]} d={[100, 28, 8]} c={ink} />
        <Meter p={[0, 103, 5]} w={92} h={22} read={(s) => (out(s)?.hz ?? 0) + " Hz"} />
      </At>
      {/* 기다리는 사람 · 의자 */}
      {([[132, 6, teal, orange, 0.68], [171, -4, orange, null, 0.6], [-128, 2, "#4d74b8", gold, 0.68]] as const).map(([x, z, shirt, bag, size]) => (
        <At key={x} at={[x, 1, z]} s={size} rotY={Math.PI}>
          <Person look={{ shirt, bag }} />
        </At>
      ))}
      <At at={[226, 0, 70]}>
        <Block p={[0, 24, 0]} d={[92, 6, 26]} c={wood} />
        {pair.map((k) => <Block key={k} p={[k * 34, 11, 0]} d={[7, 22, 22]} c={ink} />)}
      </At>
    </>
  );
}
