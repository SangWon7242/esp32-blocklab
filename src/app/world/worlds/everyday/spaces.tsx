import { useRef } from "react";
import { At, Ball, Cyl, Person, Slab, mat } from "../../kit";
import { useTick } from "../../api";
import {
  Block,
  Booth,
  Light,
  Meter,
  Motion,
  Park,
  Plant,
  RGB,
  Room,
  Sign,
  Table,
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
import { ridePath } from "@/track/world/arrivals";
import { RidingBike } from "./rider";
export function Sleep() {
  return (
    <>
      <Room wall="#515a89" floor="#986348" />
      <Slab at={[0, 69]} size={[260, 126]} color="#bd836c" />
      <Block p={[-60, 44, -43]} d={[145, 88, 16]} c={wood} />
      <Block p={[-60, 20, 38]} d={[138, 37, 162]} c={ivory} />
      <Block p={[-60, 43, 61]} d={[141, 20, 122]} c="#69babc" />
      <Block p={[-60, 49, -18]} d={[87, 20, 34]} c="#fff6e1" />
      <At at={[83, 0, 4]}>
        <Table w={98} />
        <Cyl r={27} h={8} at={[0, 65, 0]} mat={mat(ink)} />
        <Light p={[0, 104, 0]} d={[76, 56, 60]} round shine />
        <Meter p={[0, 47, 49]} w={76} h={19} read={(s) => "PWM " + Math.round((out(s)?.leds[0] ?? 0) * 100) + "%"} />
      </At>
      {seq(8).map((i) => (
        <Ball
          key={i}
          at={[i * 26 - 25, 154 + 20 * Math.sin(i * 2), -115]}
          r={3 + (i % 3)}
          mat={mat(gold, { emissive: gold, glow: 0.5 })}
        />
      ))}
    </>
  );
}
export function Desk({ studio }: { studio: boolean }) {
  return (
    <>
      <Room wall={studio ? "#577b86" : "#c29a73"} />
      <Table />
      {seq(3).map((i) => (
        <At key={i} at={[52, 78 + 42 * i, -101]}>
          <Block p={[0, -21, 0]} d={[178, 6, 32]} c={ink} />
          {seq(9).map((j) => (
            <Block key={j} p={[j * 17 - 70, -4, 0]} d={[14, 24 + (j % 4) * 3, 20]} c={[teal, ivory, orange, gold][(i + j) % 4]} />
          ))}
        </At>
      ))}
      {pair.map((k) => (
        <Block key={k} p={[k * 24, 64, 17]} d={[49, 5, 47]} angle={k * 0.1} c={ivory} />
      ))}
      {studio ? (
        <>
          <Block p={[0, 204, -55]} d={[7, 80, 7]} c={ink} />
          <Light p={[0, 158, -55]} d={[180, 12, 38]} shine />
        </>
      ) : (
        <At at={[-81, 60, -9]}>
          <Cyl r={20} h={7} at={[0, 4, 0]} mat={mat(teal)} />
          <Block p={[0, 36, 0]} d={[6, 72, 6]} c={ink} />
          <Block p={[20, 76, 0]} d={[48, 6, 6]} c={ink} />
          <Cyl r={9} r2={25} h={21} at={[43, 68, 0]} mat={mat(teal)} />
          <Light p={[43, 54, 0]} d={[37, 6, 37]} shine />
        </At>
      )}
    </>
  );
}
export function Hall({ n }: { n: string }) {
  const gate = n === "22",
    call = n === "24",
    home = n === "25";
  if (call)
    return (
      <>
        <Room wall="#f7bd86" />
        <Table />
        <Sign text="카페   ·   07번 테이블" p={[30, 158, -118]} w={177} h={32} />
        <At at={[-144, 0, 29]} s={0.82}>
          <Person look={{ shirt: teal }} />
        </At>
        {pair.map((k) => (
          <At key={k} at={[k * 71, 61, 10]}>
            <Cyl r={24} h={3} at={[0, 1, 0]} mat={mat(ivory)} />
            <Cyl r={13} h={25} at={[0, 14, 0]} mat={mat(teal)} />
            <Cyl r={11} h={2} at={[0, 27, 0]} mat={mat("#6e4329")} />
          </At>
        ))}
        <Cyl at={[0, 88, 0]} r={4} h={55} mat={mat(ink)} />
        <Light p={[0, 123, 0]} round shine color="#ee5229" />
        <Meter p={[0, 94, 9]} w={64} h={21} read={(s) => (out(s)?.leds[0] ? "직원 호출" : "대기")} />
      </>
    );
  return (
    <>
      <Park />
      <Slab at={[0, 10]} size={[182, 510]} color="#d4c8b7" />
      <Block p={[0, 87, -100]} d={[426, 184, 22]} c={home ? "#b06349" : "#edcc91"} />
      <Block p={[0, 177, -63]} d={[454, 16, 106]} c={gate ? teal : ink} />
      <Block p={[0, 72, -85]} d={[113, 145, 13]} c={gate ? "#5590a2" : wood} />
      <Block p={[36, 56, -73]} d={[6, 33, 8]} c={gold} />
      <Sign text={gate ? "시립 도서관" : home ? "해솔마을   102" : "301호"} p={[0, 177, -9]} w={111} h={20} />
      {pair.map((k) => (
        <At key={k} at={[k * 124, 97, -85]}>
          <Block p={[0, 0, 0]} d={[77, 75, 7]} c={ivory} />
          <Block p={[0, 0, 5]} d={[68, 67, 7]} c="#507892" />
          <Block p={[0, 0, 10]} d={[6, 72, 5]} c={ivory} />
        </At>
      ))}
      {gate ? (
        <>
          <Block p={[-78, 39, 13]} d={[38, 78, 52]} c={teal} />
          <Light p={[-78, 81, 13]} d={[32, 9, 43]} color="#42fca0" />
          <Motion
            update={(g, s, dt) => {
              g.position.set(-63, 61, 14);
              g.rotation.z += ((out(s)?.leds[0] ? 1.55 : 0) - g.rotation.z) * Math.min(1, dt * 10);
            }}
          >
            <Block p={[64, 0, 0]} d={[129, 10, 9]} c={ivory} />
            {seq(4).map((i) => (
              <Block key={i} p={[18 + i * 29, 0, 0]} d={[13, 11, 10]} c={orange} />
            ))}
          </Motion>
          <At at={[105, 0, 69]} s={0.74}>
            <Person look={{ shirt: teal, bag: orange }} />
          </At>
          <Meter p={[-79, 48, 40]} w={50} h={21} read={(s) => (out(s)?.leds[0] ? "통과" : s.sim?.inputs.card ? "미인증" : "카드")} />
        </>
      ) : (
        <>
          <Light p={[0, 147, -27]} d={[72, 12, 19]} shine />
          <At at={[-119, 0, -7]}>
            <Plant />
          </At>
          {home ? (
            <At at={[110, 0, 10]} s={0.7}>
              <Person look={{ bag: teal }} />
            </At>
          ) : (
            <Meter p={[103, 38, -65]} read={(s) => "IO14   " + (s.sim?.outputs.serial.at(-1) ?? "—")} />
          )}
        </>
      )}
    </>
  );
}
export function Garden({ n }: { n: string }) {
  const hot = n === "15",
    lab = n === "26",
    forest = n === "29";
  return (
    <>
      {lab ? <Room wall="#9ac7b2" /> : <Park />}
      {hot ? (
        <>
          <Slab size={[720, 200]} at={[0, 62]} color="#c16342" />
          {seq(4).map((i) => (
            <Slab key={i} at={[0, i * 53 - 19]} size={[710, 3]} color={ivory} y={1} />
          ))}
          <At at={[-129, 0, 36]} s={0.82}>
            <Person look={{ cap: ivory, shirt: orange }} />
          </At>
        </>
      ) : lab ? (
        <At at={[-136, 0, 27]} s={0.65}>
          <Table w={120} />
        </At>
      ) : (
        <>
          <Block p={[0, 0, 0]} d={[380, 9, 197]} c={wood} />
          {pair.map((k) => (
            <At key={k} at={[k * 137, 5, -46]} s={1.2}>
              <Plant />
            </At>
          ))}
        </>
      )}
      {pair.map((k) => (
        <Block key={k} p={[k * 72, 70, -26]} d={[11, 140, 12]} c={forest ? wood : ink} />
      ))}
      <Block p={[0, 143, -26]} d={[232, 15, 83]} c={hot ? "#15607d" : teal} />
      <Sign
        text={hot ? "운동장   ·   더위 알림" : lab ? "교실   ·   웹 상황판" : forest ? "기온 관측소" : "제1 온실"}
        p={[0, 144, 17]}
        w={166}
        h={19}
      />
      {hot && (
        <>
          <Light p={[0, 107, -12]} d={[105, 23, 18]} color="#ff4020" shine />
          <Meter p={[0, 64, 0]} w={153} h={37} read={(s) => (out(s)?.leds[0] ? "경고등 켜짐" : "경고등 꺼짐")} />
        </>
      )}
      {forest && (
        <At at={[-110, 6, 44]} s={0.66}>
          <Person look={{ cap: gold, bag: ink }} />
        </At>
      )}
    </>
  );
}
export function Kitchen({ digits }: { digits: boolean }) {
  return (
    <>
      <Room wall={digits ? "#f2b986" : "#a2b6c9"} window={false} />
      <Block p={[0, 50, -38]} d={[267, 98, 80]} c={digits ? "#d9533e" : ink} />
      <Block p={[0, 52, 4]} d={[180, 73, 7]} c="#292c39" />
      {digits ? (
        <>
          <Block p={[0, 43, 10]} d={[154, 5, 20]} c={wood} />
          {[-1, 0, 1].map((i) => (
            <Ball key={i} at={[i * 46, 54, 11]} r={18} scale={[1.15, 0.8, 0.8]} mat={mat(gold)} />
          ))}
          <Light p={[109, 69, 6]} color="#ffb029" round read={(s) => (out(s)?.hz ? 1 : 0)} />
          <Sign p={[-176, 150, -104]} text="오늘의 빵" w={92} h={30} c={wood} />
        </>
      ) : (
        <>
          <Light p={[105, 20, 8]} round d={[11, 11, 10]} color="#40ff82" />
          <Meter p={[0, 53, 9]} read={(s) => (out(s)?.leds[0] ? "TV   ON" : "대기 모드")} />
          <Meter p={[0, 120, -32]} read={(s) => "키패드   " + (s.sim?.outputs.serial.at(-1) ?? "—")} />
          <Block p={[0, 10, 0]} d={[290, 19, 81]} c={wood} />
        </>
      )}
    </>
  );
}
export function Festival({ id }: { id: string }) {
  const show = id === "05",
    menu = id === "30";
  return (
    <>
      {show ? (
        <>
          <Park />
          <Block p={[0, 10, 0]} d={[315, 20, 152]} c={ink} />
          {pair.map((k) => (
            <At key={k} at={[k * 130, 20, -35]}>
              <Block p={[0, 82, 0]} d={[13, 166, 13]} c={ink} />
              <Block p={[0, 40, 36]} d={[46, 80, 35]} c={ink} />
              {[21, 58].map((y) => (
                <Cyl key={y} at={[0, y, 55]} rot={[1.57, 0, 0]} r={17} h={6} mat={mat("#516076")} />
              ))}
            </At>
          ))}
          <Block p={[0, 183, -35]} d={[282, 12, 18]} c={ink} />
          {[-1, 0, 1].map((i) => (
            <RGB key={i} p={[i * 80, 164, -30]} d={[64, 21, 20]} />
          ))}
          <At at={[0, 20, 0]} s={0.8}>
            <Motion
              update={(g, s, _dt, t) => {
                g.rotation.z = s.running ? Math.sin(t * 3) * 0.08 : 0;
              }}
            >
              <Person look={{ cap: gold, shirt: ivory }} />
            </Motion>
          </At>
          <RGB p={[0, 12, 77]} d={[274, 9, 5]} />
        </>
      ) : (
        <>
          <Booth text={menu ? "축제 게임 • 골라 보세요" : "과학관 • 오늘의 안내원"} c={menu ? orange : teal} />
          {menu ? (
            <>
              <Meter p={[0, 29, 49]} h={18} w={184} read={() => "14 이동   27 선택   26 복귀"} />
              {pair.map((k) => (
                <Block key={k} p={[k * 99, 73, 0]} d={[33, 33, 33]} angle={0.15 * k} c={ink} />
              ))}
            </>
          ) : (
            <At at={[-83, 54, 0]} s={0.64}>
              <Person look={{ shirt: gold }} />
            </At>
          )}
        </>
      )}
    </>
  );
}
const RIDE = 46;
export function LampPath() {
  const travelled = useRef(0);
  useTick((s) => {
    if (s.world) s.world.facts.night = s.running ? 1 - (s.sim?.inputs.light ?? 1) : 0;
  });
  return (
    <>
      <Park />
      <Slab at={[0, 60]} size={[840, 140]} color={ink} />
      {seq(16).map((i) => (
        <Slab key={i} size={[20, 3]} at={[i * 50 - 380, 61]} color={ivory} y={1} />
      ))}
      {[-1, 0, 1].map((i) => (
        <At key={i} at={[i * 130, 0, -27]}>
          <Cyl at={[0, 69, 0]} r={5} h={138} mat={mat(ink)} />
          <Block p={[0, 137, 25]} d={[12, 10, 62]} c={ink} />
          <Light p={[0, 129, 53]} d={[43, 10, 29]} shine />
        </At>
      ))}
      <Motion
        update={(g, _s, _dt, t) => {
          const at = ridePath(t * RIDE);
          travelled.current = (t * RIDE) / 0.45;
          g.position.set(at.x, 1, at.z);
          g.rotation.y = at.turn;
        }}
      >
        <At at={[0, 0, 0]} s={0.45}>
          <RidingBike travelled={() => travelled.current} />
        </At>
      </Motion>
    </>
  );
}
