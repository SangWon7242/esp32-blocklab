import { CyclePath } from "../CyclePath";
import { BIKE_SCALE } from "@/track/world/roadScale";
import { Athletics, Greenhouse, Interior } from "../Venue";
import { useRef } from "react";
import { At, Cyl, Person, Slab, mat } from "../../kit";
import { unmeasured, useTick } from "../../api";
import {
  Block,
  Booth,
  Light,
  Meter,
  Motion,
  Park,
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
import { Bed, Plant, Sprout } from "../../../track/wiring3d/plants";
import { ridePath } from "@/track/world/arrivals";
import { RidingBike } from "./rider";
export function Hall({ n }: { n: string }) {
  const gate = n === "22",
    home = n === "25";
  return (
    <>
      {gate || home ? <Park /> : <Interior name="Parcel" />}
      <Slab at={[0, 10]} size={[252, 510]} color="#d4c8b7" />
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
          <Block p={[0, 160, -27]} d={[38, 19, 12]} c={ink}/>
          <Light p={[0, 147, -27]} d={[48, 9, 17]} shine />
          <At at={[-119, 0, -7]}>
            <Plant kind={home ? "tulip" : "olive"} />
          </At>
          {home ? (
            <At at={[110, 0, 10]} s={0.7}>
              <Person look={{ bag: teal }} />
            </At>
          ) : (
            <Meter p={[118, 40, -86]} w={99} h={21} read={(s) => "IO14   " + (s.sim?.outputs.serial.at(-1) ?? "—")} />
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
      {lab ? <Room wall="#9ac7b2" plant="monstera" /> : hot ? <Athletics/> : forest ? <Park/> : <Greenhouse/>}
      {hot ? (
        <>
          <Slab size={[1450, 200]} at={[0, 62]} color="#c16342" />
          {seq(4).map((i) => (
            <Slab key={i} at={[0, i * 53 - 19]} size={[1450, 2]} color={ivory} y={1} />
          ))}
          <At at={[-129, 0, 36]} s={0.82}>
            <Person look={{ cap: ivory, shirt: orange }} />
          </At>
        </>
      ) : lab ? (
        <At at={[-136, 0, 27]} s={0.65}>
          <Table w={120} />
          <At at={[0, 59.5, 0]}>
            <Block p={[0, 19, 0]} d={[44, 38, 16]} c={ivory} />
            <Block p={[0, 25, 8]} d={[38, 18, 2]} c={ink} />
            <Meter p={[0, 25, 9.2]} w={35} h={12} read={s => {
              const sensor = s.devices.find(d => d.kind === "dht");
              if (!sensor || !s.sim || unmeasured(s, sensor)) return "측정 전";
              return Math.round(s.sim.inputs.temp) + "℃ " + Math.round(s.sim.inputs.humidity) + "%";
            }} />
            {seq(5).map(i => <Block key={i} p={[(i-2)*6, 9, 8]} d={[3, 9, 2]} c={teal} />)}
          </At>
        </At>
      ) : (
        <>
          <Block p={[0, 0, 0]} d={[380, 9, 197]} c={wood} />
          {forest ? (
            <>
              <At at={[137, 5, -46]} s={1.1}><Plant kind="sunflower" /></At>
              <At at={[146, 5, 22]} s={0.8}><Plant kind="lavender" /></At>
              <At at={[-137, 5, -46]} s={1.15}><Plant kind="fern" /></At>
            </>
          ) : (
            // 온실의 텃밭: 뒤에는 토마토, 앞에는 상추
            pair.map((k) => (
              <At key={k} at={[k * 140, 4, -20]}>
                <Bed w={74} d={126} crops={[]} />
                {([[-18, -36, "tomato", 1.05], [18, -38, "tomato", 1.12], [-19, 6, "lettuce", 1.25], [2, 14, "lettuce", 1.1], [21, 4, "lettuce", 1.2], [-20, 42, "lettuce", 1.15], [1, 44, "lettuce", 1.3], [22, 40, "lettuce", 1.1]] as const).map(([x,z,kind,scale],i)=>
                 <At key={i} at={[x,20.6,z]} s={scale}>
                  <Motion update={(g,s,dt,t)=>{
                    const f=out(s)?.fan??0;
                    const target=f*(.13+.048*Math.sin(t*6+i+k)+.03*Math.sin(t*9+z));
                    g.rotation.x+=(target-g.rotation.x)*(dt?1-Math.exp(-dt*6):1);
                  }}><At at={[0,0,0]} rotY={x+z}><Sprout kind={kind}/></At></Motion>
                 </At>)}
              </At>
            ))
          )}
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
          <Block p={[0, 107, -25]} d={[148, 28, 12]} c={ink}/>
          <Block p={[0, 64, -13]} d={[159, 43, 21]} c={ink}/>
          <Light p={[0, 107, -12]} d={[105, 23, 18]} color="#ff4020" shine />
          <Meter p={[0, 64, -2]} w={153} h={37} read={(s) => (out(s)?.leds[0] ? "경고등 켜짐" : "경고등 꺼짐")} />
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
          {[-1,0,1].map(i=><Block key={i} p={[i*80,177,-30]} d={[8,12,8]} c={ink}/>)}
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
          <Booth indoor={!menu} text={menu ? "축제 게임 • 골라 보세요" : "과학관 • 오늘의 안내원"} c={menu ? orange : teal} />
          {menu ? (
            <>
              <Meter p={[0, 29, 49]} h={18} w={184} read={() => "14 이동  27 선택  25 실행  26 뒤로"} />
              {pair.map((k) => (
                <group key={k} position={[k * 99, 73, 0]}>
                  <Block p={[0,0,0]} d={[33,35,30]} c={ink}/>
                  <Cyl r={10} h={3} at={[0,0,16]} rot={[Math.PI/2,0,0]} mat={mat("#516076")}/>
                  <Cyl r={5} h={4} at={[0,0,17]} rot={[Math.PI/2,0,0]} mat={mat(teal)}/>
                </group>
              ))}
            </>
          ) : (
            <At at={[-82, 0, -79]} s={0.82}>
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
      <CyclePath loop/>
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
          travelled.current = (t * RIDE) / BIKE_SCALE;
          g.position.set(at.x, .58, at.z);
          g.rotation.y = at.turn;
        }}
      >
        <At at={[0, 0, 0]} s={BIKE_SCALE}>
          <RidingBike travelled={() => travelled.current} />
        </At>
      </Motion>
    </>
  );
}
