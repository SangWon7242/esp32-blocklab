import { CrossingTraffic, RiverTraffic } from "./StreetLife";
import { StreetSides } from "../../track/wiring3d/diorama/street";
import { Interior, interiors, Rail, RoofGarden, Venue } from "./Venue";
import { Apron } from "./apron";
import { LessonModel } from "../../track/wiring3d/diorama/LessonModel";
import { surface, M } from "../../track/wiring3d/diorama/realism/textures";
import { follow } from "../../track/wiring3d/diorama/realism/mechanics";
import { useTick } from "../api";
import { fields, type FieldId } from "@/track/world/field";
import { At, Ball, Box, Cyl, mat, Ground, Slab, Cloud, Tree } from "../kit";
import {
  Block,
  Sign,
  Light,
  Meter,
  Motion,
  RGB,
  out,
  pair,
  seq,
  ink,
  ivory,
  teal,
  orange,
  gold,
  wood,
  Park,
} from "./everyday/kit";
import { Plant } from "../../track/wiring3d/plants";
import { SpaceStation } from "./everyday/spacestation";
import { RobotDock } from "./everyday/robotdock";
import type { ViewerState } from "../../track/wiring3d/store";

const mint = "#55dcc5",
  purple = "#7655bc",
  rose = "#fa6379";
export const isArcade = (id: FieldId) =>
  ["36-memory-game", "41-bomb-game", "42-runner-game", "47-reaction-timer", "48-rhythm-game"].includes(id);
export function status(id: FieldId, s: ViewerState) {
  const v = out(s);
  if (!v || !s.sim) return "—";
  const rows = s.sim.outputs.oled ?? [];
  const text = rows.filter(Boolean);
  const turn = v.angle === undefined ? "—" : Math.round(v.angle) + "°";
  const fan = v.fan ? "송풍 " + Math.round(Math.abs(v.fan) * 100) + "%" : "팬 정지";
  const lit = v.leds.filter(Boolean).length;
  const hz = v.hz ? v.hz + " Hz" : "무음";
  switch (id) {
    case "08-access-control":
      return turn + " · " + (v.leds[0] ? "점등" : "소등");
    case "09-oled-access":
      return text.join(" ");
    case "31-safe-fan":
      return fan;
    case "32-smart-cane":
      return hz + " · " + (lit ? "점등" : "소등");
    case "33-room-climate":
      return (text.at(-1) ?? "—") + " · " + fan;
    case "34-street-lamp":
      return text.join(" ");
    case "35-random-hammer":
      return (text[0] ?? "—") + " · " + turn;
    case "36-memory-game":
      return text.join(" ") || "·";
    case "37-mood-light":
    case "51-color-card-light":
      return "RGB " + v.rgb.map((c) => Math.round((c ?? 0) * 255)).join(" ");
    case "39-sensor-board":
      return text.slice(-2).join(" ");
    case "40-crosswalk":
      return turn + " · " + (v.rgb[1] ? "통행" : "대기");
    case "41-bomb-game":
      return rows[4] ? "회피 " + (rows[0].split("  ")[1] ?? "0") : text.join(" ");
    case "42-runner-game":
      return rows[0] || text.slice(0, 2).join(" ");
    case "43-chick":
      return v.screen?.includes("SMILE") ? "웃음 · 친구와 놀아요" : v.screen?.includes("BAD") ? "불편 · 온습도 확인" : v.screen?.includes("BLANK") ? "편안히 쉬는 중" : "시작 대기";
    case "44-smart-plant":
      return v.pump ? "급수 중" : (text.at(-1) ?? "—");
    case "45-secret-safe":
      return text[0] ?? "—";
    case "46-parking-spots":
      return v.digits ? "빈자리 " + v.digits.trim() + " / 2" : "센서 준비 중";
    case "47-reaction-timer":
      return v.digits?.trim() === "----" ? "반칙" : v.digits?.trim() ? v.digits.trim() + " ms" : "출발 대기";
    case "48-rhythm-game":
      return text.slice(0, 2).join(" ");
    case "50-climate-keeper":
      return text[0] ?? "첫 측정 대기";
    case "52-arm-signal":
      return fields[id].observe(v, s.sim.outputs, null) ?? "대기";
    case "53-air-instrument":
      return hz;
    case "54-hand-vote":
      return v.digits ? "찬성 " + v.digits.replace(":", " · 반대 ") : "—";
    case "55-mirror-arm":
      return "서보 " + turn;
    case "56-sorting-gate":
      return (fields[id].observe(v, s.sim.outputs, null) ?? "대기") + " · " + turn;
    case "57-comfort-ai":
      return fan + (v.rgb.every(Boolean) ? " · 점등" : "");
    case "58-clap-whistle":
      return lit + " / 8 · " + hz;
    case "61-parcel-box":
      return (v.angle === 0 && v.web === "OPEN" ? "재잠금" : (v.web ?? "—")) + " · " + turn;
  }
}

// OLED의 실제 칸을 그대로 투영한다. 게임 상태나 충돌을 별도로 시뮬레이션하지 않는다.
function StageWall({ studio = false }: { studio?: boolean }) {
  return (
    <At at={[0, 0, -286]}>
      <Block p={[0, 160, 0]} d={[1240, 336, 12]} c={studio ? "#282441" : "#d7d1be"} />
      <Block p={[0, 14, 7]} d={[1240, 32, 5]} c={studio ? "#423961" : "#887862"} />
      {pair.map(side => (
        <At key={side} at={[side * 331, 131, 9]}>
          <Block p={[0, 0, 0]} d={[182, 144, 7]} c={studio ? "#15182e" : ivory} />
          {seq(studio ? 9 : 3).map(i => (
            <Block key={i} p={[(i - (studio ? 4 : 1)) * (studio ? 19 : 57), 0, 5]}
              d={[studio ? 13 : 51, 128, 6]} c={studio ? "#463e70" : "#9bc7da"} />
          ))}
        </At>
      ))}
    </At>
  );
}

function Arena({ id }: { id: FieldId }) {
  const runner = id === "42-runner-game";
  const count = runner ? 16 : id === "36-memory-game" ? 3 : id === "47-reaction-timer" ? 5 : 8;
  const width = 244 / count;
  return (
    <>
      <Ground r={1700} y={-6} color="#232348" />
      <StageWall studio />
      {pair.map(side => <Block key={side} p={[side * 126, 58, -111]} d={[11, 125, 12]} c={ink} />)}
      {runner && seq(11).map(i => (
        <Block key={i} p={[(i-5)*75, 0, -245]} d={[70, 110 + (i*83)%204, 67]} c={i%2 ? "#364c6c" : "#495582"} />
      ))}
      {id === "47-reaction-timer" && seq(6).map(i => (
        <Slab key={i} size={[2, 470]} at={[(i-2.5)*60, 70]} y={-.5} color={ivory} />
      ))}
      {seq(17).map((i) => (
        <Slab key={i} size={[34, 900]} at={[(i - 8) * 35, 0]} y={-2} color={i % 2 ? "#453966" : "#393761"} />
      ))}
      <Block p={[0, 187, -111]} d={[282, 139, 14]} c={purple} />
      <Block p={[0, 187, -103]} d={[270, 128, 5]} c="#14243d" />
      <Meter p={[0, 236, -99]} read={(s) => status(id, s)} w={190} h={23} />
      <LessonModel name={runner ? "Sprint" : id === "36-memory-game" ? "Memory" : id === "47-reaction-timer" ? "Reflex" : "Pulse"} />
      {pair.map(side => (
        <At key={side} at={[side * 160, 0, -43]}>
          {seq(4).map(j => (
            <Light key={j} p={[0, 37 + j * 48, 0]} d={[14, 5, 3]} color={j % 2 ? mint : gold}
              read={s => {
                const v = out(s);
                if (!v) return 0;
                if (runner) return Number(v.screen?.includes("@") && s.sim?.outputs.oled?.[4-j]?.includes("#"));
                if (id === "47-reaction-timer") return Number(!!v.digits?.trim() && v.digits !== "----");
                if (id === "36-memory-game") return Number(s.sim?.outputs.oled?.includes("ABC"[j % 3]));
                return v.leds[side < 0 ? j : 7-j] ?? 0;
              }} />
          ))}
        </At>
      ))}
      <Motion update={(g, s) => {
        const v = out(s);
        g.visible = !!v && (v.screen?.includes("END") || v.screen?.includes("GAME OVER") || v.digits === "----");
      }}>
        <Block p={[0, 259, -91]} d={[296, 8, 4]} c="#fa4747" />
        <Sign p={[0, 199, -73]} text="다시 도전" w={108} h={25} c="#9c283b" />
      </Motion>
      <Light p={[0, 249, -93]} d={[264, 6, 3]} color={mint}
        read={s => {
          const v = out(s);
          return Number(v?.screen?.includes("OK") || (id === "48-rhythm-game" && !!v?.hz)
            || (id === "47-reaction-timer" && !!v?.digits?.trim() && v.digits !== "----"));
        }} />
      {seq(count).map((i) => (
        <At key={i} at={[(i - (count - 1) / 2) * width, 136, -96]}>
          {runner ? (
            <>
              <Block p={[0, 34, 0]} d={[width - 1, 86, 3]} c={i % 2 ? "#203d5c" : "#234664"} />
              <Motion update={(g, s) => { g.visible = !!s.running && s.sim?.outputs.oled?.[4]?.[i] === "#"; }}>
                <Block p={[0, 0, 4]} d={[13, 13, 7]} c={orange} />
                <Block p={[0, 3, 8]} d={[9, 2, 1]} c={gold} />
              </Motion>
            </>
          ) : (
            <>
              <Light
                p={[0, 29, 0]}
                d={[width - 5, 48, 7]}
                color={i % 2 ? mint : gold}
                read={(s) => {
                  if (id === "36-memory-game") return Number(s.running && s.sim?.outputs.oled?.includes("ABC"[i]));
                  if (id === "47-reaction-timer") return s.running ? (s.sim?.outputs.pins[[13, 16, 17, 23, 32][i]] ?? 0) : 0;
                  return out(s)?.leds[7 - i] ?? 0;
                }}
              />
              <Sign
                p={[0, 29, 5]}
                w={width * 0.56}
                h={22}
                text={count === 3 ? "ABC"[i] : count === 8 ? (i === 7 ? "지금" : "›") : String(i + 1)}
              />
            </>
          )}
        </At>
      ))}
      {runner && (
        <Motion
          update={(g, s) => {
            const rows = s.sim?.outputs.oled ?? [],
              j = rows.findIndex((line) => line.includes("@"));
            g.visible = s.running && j >= 0;
            if (j < 0) return;
            const i = rows[j].indexOf("@");
            g.position.set((i - (count - 1) / 2) * width, 136 + (4 - j) * 17, -87);
          }}
        >
          <Ball at={[0, 1, 0]} r={7} mat={mat(mint, { emissive: mint, glow: 0.55 })} />
          <Block p={[0, 2, 6]} d={[10, 4, 3]} c={ink} />
          <Block p={[0, -6, 0]} d={[12, 4, 6]} c={ivory} />
        </Motion>
      )}
    </>
  );
}
function Wind({ id }: { id: FieldId }) {
  return (
    <>
      {pair.map((k) => (
        <At key={k} at={[k * (id === "31-safe-fan" ? 151 : 130), 0, 88]}>
          <Cyl at={[0, 73, 0]} h={146} r={2} mat={mat(ink)} />
          <Ball at={[0, 147, 0]} r={5} mat={mat(gold)} />
          <Motion
            update={(g, s, dt, t) => {
              const power = Math.abs(out(s)?.fan ?? 0);
              let x = 0,
                y = 138;
              g.children.forEach((link, i) => {
                const angle = k * power * (1.35 + 0.19 * Math.sin(9 * t - i * 0.72));
                link.rotation.z = follow(link.rotation.z, angle, dt || 0.05, 0.13 + i * 0.026);
                const dx = 5.5 * Math.sin(link.rotation.z),
                  dy = -5.5 * Math.cos(link.rotation.z);
                link.position.set(x + dx, y + dy, 0);
                x += 2 * dx;
                y += 2 * dy;
              });
            }}
          >
            {seq(6).map((i) => (
              <group key={i}>
                <Block p={[0, 0, 0]} d={[10, 11.5, 2]} c={i % 2 ? ivory : id === "31-safe-fan" ? orange : teal} />
              </group>
            ))}
          </Motion>
        </At>
      ))}
    </>
  );
}
function Studio({ id }: { id: FieldId }) {
  const audio = id === "53-air-instrument" || id === "58-clap-whistle";
  return (
    <>
      <Ground r={1600} y={-6} color="#323355" />
      <StageWall studio />
      <Block p={[0, -4, 0]} d={[580, 7, 386]} c="#594b78" />
      {pair.map((k) => (
        <At key={k} at={[k * 160, 0, -20]}>
          <Block p={[0, 80, 0]} d={[48, 160, 32]} c={ink} />
          {audio ? (
            seq(8).map((i) => (
              <Light
                key={i}
                p={[0, 15 + i * 18, 18]}
                d={[34, 12, 5]}
                color={i < 5 ? mint : rose}
                read={(s) =>
                  id === "58-clap-whistle"
                    ? (out(s)?.leds[i] ?? 0)
                    : Number((out(s)?.hz ?? 0) >= [262, 294, 330, 349, 392, 440, 494, 523][i])
                }
              />
            ))
          ) : (
            <RGB p={[0, 87, 20]} d={[23, 116, 6]} />
          )}
        </At>
      ))}
    </>
  );
}
/** 분류 작업대 양옆의 원료 선반과 운반 통로. 가운데는 조작할 수 있게 비워 둔다. */
function SortingDepot() {
  return (
    <>
      <Ground r={1600} y={-2} color="#818f96" />
      <Block p={[0,121,-252]} d={[1060,248,9]} c="#b4c3c5" />
      {[45,178,222].map(y=><Block key={y} p={[0,y,-244]} d={[1040,6,7]} c={ink}/>)}
      {seq(14).map(i=><Block key={i} p={[(i-6.5)*72,200,-245]} d={[66,34,6]} c="#d5eff2"/>)}
      <Box at={[0, -5, 0]} size={[680, 9, 510]} mat={surface("concrete", { repeat: [4, 3] })} />
      {pair.map(side => (
        <At key={side} at={[side * 199, 0, -73]}>
          <Slab size={[4, 465]} at={[side * 56, 68]} color="#eab04c" y={-.3} />
          {pair.map(x => pair.map(z => (
            <Box key={x + ":" + z} at={[x * 36, 63, z * 27]} size={[5, 127, 5]} mat={M.iron()} />
          )))}
          {[0, 1, 2].map(i => (
            <At key={i} at={[0, 4 + 40 * i, 0]}>
              <Block p={[0, 0, 0]} d={[78, 5, 57]} c="#e79538" />
              <Block p={[0, 17, 0]} d={[59, 29, 43]} c={i === 1 ? "#487779" : "#bc9166"} />
              <Block p={[0, 17, 0]} d={[6, 30, 44]} c="#d9c5a2" />
              <Block p={[-17, 18, 22]} d={[14, 8, 1]} c={ivory} />
            </At>
          ))}
        </At>
      ))}
      {pair.map(side => (
        <Box key={side} at={[side * 139, 81, -124]} size={[7, 163, 8]} mat={M.iron()} />
      ))}
    </>
  );
}

function Harbour({ id }: { id: FieldId }) {
  if (id === "55-mirror-arm") return <RobotDock />;
  const sorting = id === "56-sorting-gate";
  return (
    <>
      {id === "46-parking-spots" ? (
        <>
          <Park sea />
          <Block p={[0, -5, 0]} d={[480, 9, 360]} c="#757f88" />
          <LessonModel name="Harbor" />
        </>
      ) : sorting ? <SortingDepot /> : (
        <>
          <Interior name="Parcel" />
          <Block p={[0,-5,0]} d={[540,9,366]} c="#d8d0bc"/>
        </>
      )}
      {sorting ? (
        <At at={[0, 160, -124]}>
          <Box at={[0, 0, 0]} size={[279, 16, 15]} mat={M.iron()} />
          {[11, 21].map((y) => (
            <Cyl key={y} at={[0, y, 0]} r={1.6} h={267} rot={[0, 0, Math.PI / 2]} mat={M.chrome()} />
          ))}
          {[-1, 0, 1].map((k, i) => (
            <Sign
              key={i}
              p={[k * 95, 0, 9]}
              w={66}
              h={18}
              text={["캔", "종이", "플라스틱"][i]}
              c={["#c03949", "#236abc", "#148660"][i]}
            />
          ))}
          <Motion
            update={(g, s, dt) => {
              const angle = out(s)?.angle;
              g.visible = angle !== undefined;
              g.position.x = follow(g.position.x, (((angle ?? 90) - 90) * 95) / 90, dt, 0.14);
            }}
          >
            <Block p={[0, 16, 0]} d={[31, 17, 20]} c={gold} />
            <Cyl at={[0, 17, 11]} r={5} h={4} rot={[Math.PI / 2, 0, 0]} mat={mat(ink)} />
          </Motion>
        </At>
      ) : null}
    </>
  );
}
/** 공항 유도등 한 쌍: 빨강 · 노랑 · 초록 LED */
function SignalPosts() {
  return pair.map((k) => (
    <At key={k} at={[k * 172, -4, -54]}>
      <Cyl at={[0, 62, 0]} h={124} r={3} mat={mat(ink)} />
      <Block p={[0, 138, 0]} d={[24, 7, 23]} c={ink} />
      {[13, 14, 16].map((pin, i) => (
        <Light key={pin} p={[0, 125 - 16 * i, 3]} d={[15, 14, 15]} color={[rose, gold, mint][i]} read={(s) => (s.running ? (s.sim?.outputs.pins[pin] ?? 0) : 0)} />
      ))}
    </At>
  ));
}
function Avenue({ id }: { id: FieldId }) {
  if (id === "52-arm-signal") return <><Apron /><SignalPosts /></>;
  if (id === "08-access-control" || id === "09-oled-access" || id === "45-secret-safe") {
    return <>
      <Interior name={interiors[id]} />
      {id !== "45-secret-safe" && pair.map(k => <At key={k} at={[k*155,0,22]}>
        <Block p={[0,39,0]} d={[12,78,12]} c={ink}/>
        <Light p={[0,81,0]} d={[14,6,14]} color={mint} read={s=>Number((out(s)?.angle ?? 0)>0)}/>
      </At>)}
    </>;
  }
  const cane=id==="32-smart-cane", river=id==="34-street-lamp";
  return <>
    <Ground r={1800} y={-5} color={river?"#458fa6":cane?"#ada798":"#86b489"}/>
    {cane ? <>
      <LessonModel name="Library"/>
      <Slab size={[1800,322]} at={[0,0]} color="#d8d1c5" y={-.5}/>
      <Slab size={[1800,132]} at={[0,228]} color="#536680" y={-.5}/>
      {seq(25).map(i=><Slab key={i} size={[38,3]} at={[(i-12)*70,228]} color={ivory} y={.2}/>)}
    </> : river ? <>
      <Venue name="Skyline"/>
      <Slab size={[1200,505]} at={[0,94]} color="#849f76" y={-1}/>
      <Rail z={-143} width={1200}/>
      {seq(9).map(i=><Slab key={i} size={[52,3]} at={[i*112-480,-190-(i*79)%210]} color="#85cad3" y={-4}/>)}
    </> : <>
      {seq(9).map(i=><Tree key={i} at={[(i-4)*92,-4,-248-(i%3)*56]} s={.48+(i%3)*.12}/>)}
      <Rail z={-157}/>
    </>}
    {!cane && (river ? <RiverTraffic/> : <CrossingTraffic/>)}
    {!cane && <StreetSides river={river}/>}
    {!cane && pair.map(k=><At key={k} at={[k*187,0,river?-57:-98]}>
      <Cyl at={[0,62,0]} h={124} r={3} mat={mat(ink)}/>
      <Block p={[0,138,0]} d={[24,7,23]} c={ink}/>
      {river ? <Light shine p={[0,125,0]} d={[19,19,19]}/> : <RGB p={[0,125,0]} d={[19,19,19]}/>}
    </At>)}
  </>;
}

export function FieldStage({ id }: { id: FieldId }) {
  useTick((s, dt, w) => {
    if (id !== "34-street-lamp" && id !== "32-smart-cane" && id !== "57-comfort-ai") return;
    const night = s.world?.real ? (id === "34-street-lamp" ? (out(s)?.leds[0] ?? 0) : 0) : 1 - (s.sim?.inputs.light ?? 1);
    const prev = Number(w.facts.night ?? 0);
    w.facts.night = prev + (0.74 * night - prev) * (1 - Math.exp(-dt * 4));
  });
  if (id === "41-bomb-game") return <SpaceStation read={(s) => status(id, s)} />;
  if (isArcade(id)) return <Arena id={id} />;
  const n = id.slice(0, 2),
    wind = ["31", "33", "50", "57"].includes(n);
  return (
    <>
      {["08", "09", "32", "34", "40", "45", "52"].includes(n) ? (
        <Avenue id={id} />
      ) : ["51", "53", "58"].includes(n) ? (
        <Studio id={id} />
      ) : ["46", "55", "56", "61"].includes(n) ? (
        <Harbour id={id} />
      ) : (
        <>
          {wind && n !== "31" ? (
            <>
              <Ground r={1400} y={-2} color="#aba99a" />
              <StageWall />
              <LessonModel name={n === "33" ? "Gym" : n === "50" ? "Classroom" : "Reading"} />
              <Box at={[0, 75, -158]} size={[251, 150, 5]} mat={M.iron()} />
              <Motion update={(g, s, dt) => {
                const daylight = s.sim?.inputs.light ?? .8;
                g.scale.y = follow(g.scale.y, .12 + .88 * daylight, dt, .3);
              }}>
                <Block p={[0, 73, -153]} d={[245, 146, 6]} c="#bfdfec" />
              </Motion>
            </>
          ) : id==="39-sensor-board" || id==="31-safe-fan" || id==="54-hand-vote" ? (
            <Interior name={interiors[id]}/>
          ) : n==="44" ? <RoofGarden/> : <Park />}
          <Box
            at={[0, -5, 0]}
            size={[495, 9, 342]}
            mat={n === "35" ? mat(purple) : surface("floorboards", { repeat: [3, 2] })}
          />
          {n === "43" ? null : wind ? (
            <Wind id={id} />
          ) : (
            pair.map((k) => (
              <At key={k} at={[k * 166, 0, 5]}>
                {n === "44" ? (
                  <>
                    <Cyl at={[0, 55, 0]} r={23} h={110} mat={mat("#406b82")} />
                    <Motion
                      update={(g, s) => {
                        const a = s.world?.real ? 0 : k === 1 ? s.sim?.inputs.water : s.sim?.inputs.soil;
                        g.scale.y = Math.max(0.001, a ?? 0);
                      }}
                    >
                      <Block p={[0, 48, 22]} d={[19, 96, 6]} c={k === 1 ? "#41cbfb" : mint} />
                    </Motion>
                    <Sign p={[0, 116, 8]} text={k === 1 ? "물통" : "흙 수분"} w={52} h={16} />
                  </>
                ) : n === "39" ? (
                  <>
                    <Block p={[0, 64, 0]} d={[60, 128, 30]} c={wood} />
                    {seq(3).map((j) => (
                      <At key={j} at={[0, 8 + j * 38, 16]}>
                        {seq(6).map((i) => (
                          <Block
                            key={i}
                            p={[i * 8 - 20, 11 + (i % 3) * 2, 0]}
                            d={[7, 22 + (i % 3) * 4, 14]}
                            c={[teal, ivory, orange, gold][(i + j) % 4]}
                          />
                        ))}
                        <Block p={[0, -2, 0]} d={[58, 4, 19]} c={ink} />
                      </At>
                    ))}
                    <Light
                      p={[0, 134, 0]}
                      d={[50, 8, 18]}
                      color={mint}
                      read={(s) => Number(out(s)?.screen?.includes("PIR: 1"))}
                    />
                  </>
                ) : n === "54" ? (
                  <Motion
                    update={(g, s, dt) => {
                      const count = Number(out(s)?.digits?.split(":")[k === 1 ? 1 : 0] ?? 0);
                      g.scale.y = follow(g.scale.y, 0.05 + Math.min(count || 0, 10), dt, 0.12);
                    }}
                  >
                    <Block p={[0, 6, 0]} d={[24, 12, 27]} c={k === 1 ? rose : teal} />
                  </Motion>
                ) : n === "35" ? (
                  <Motion
                    update={(g, s, dt) => {
                      g.rotation.y = follow(g.rotation.y, ((out(s)?.angle ?? 0) * Math.PI) / 180, dt, 0.1);
                    }}
                  >
                    <Cyl at={[0, 62, 0]} h={124} r={3} mat={mat(ink)} />
                    <Block p={[20, 111, 0]} d={[42, 26, 4]} c={gold} />
                  </Motion>
                ) : (
                  <Plant kind={k === 1 ? "olive" : "lavender"} />
                )}
              </At>
            ))
          )}
        </>
      )}
      {["32","34","35","40","43","44","46","52","55"].includes(n) && <Cloud at={[-240, 260, -560]} s={0.65} />}
      <At at={[0, 211, -151]}>
        <Block p={[0, 0, 0]} d={[252, 58, 9]} c={ink} />
        {pair.map((k) => (
          <Block key={k} p={[k * 121, -105, -4]} d={[7, 218, 10]} c={ink} />
        ))}
        <Sign p={[0, 13, 5]} text={fields[id].title} w={225} h={22} c={n === "35" ? purple : teal} />
        <Meter p={[0, -12, 5]} read={(s) => status(id, s)} w={200} h={22} />
      </At>
    </>
  );
}
