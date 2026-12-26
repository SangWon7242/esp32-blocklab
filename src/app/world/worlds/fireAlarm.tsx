import * as THREE from "three";
import { useMemo, useRef, useState } from "react";
import type { Device } from "@/track/sim/circuit";
import type { Board, Inputs } from "@/track/sim/engine";
import { outputById } from "@/track/projects/modules";
import { num } from "@/track/world/mission";
import { buzzing, deviceKind, pinLevel, servoAngle, simOut } from "../../track/wiring3d/diorama/common";
import type { ViewerState, WorldRuntime } from "../../track/wiring3d/store";
import { isReal, newRun, setFact, setInput, UNMEASURED, unmeasured, useTick, type WorldDef } from "../api";
import { Label } from "../kit";
import { Fire, Powder, Smoke } from "./fireAlarm/fx";
import { ROOM_Z, SITES, clamp01, newState, type FireState, type SiteId } from "./fireAlarm/layout";
import { coolDown, ignite, newAuto, newHeat, noticeAlert, noticeWords, putOut, resetAuto, resetIncident, stepAlarm, stepAuto, stepCrew, stepFire, stepScene, tellFacts, touchAuto, warm } from "./fireAlarm/logic";
import { missions } from "./fireAlarm/missions";
import { Firefighter, People } from "./fireAlarm/people";
import { Beacon, ExitDoor, Extinguisher, Fan, MoveHere, Notice, Sensor, Siren, Spot, Sprinkler, warnColor } from "./fireAlarm/rig";
import { Town } from "./fireAlarm/town";
import { FireEngine, Passing } from "./fireAlarm/traffic";

/*
 * 화재 경보: 집 부엌이나 학교 과학실에 불이 나면 불꽃 센서가 알아채고, 프로젝트의 출력 부품이 알린다.
 *   부저 = 경보기 · LED/RGB = 경광등 · 릴레이 = 스프링클러 펌프 · 팬 = 배기 팬 · OLED = 안내판 · 서보 = 비상구 문
 * 장면은 조건을 다시 따지지 않는다. 불(바깥 세상)을 가상 센서에 알리고, 출력의 지금 상태만 읽어 움직인다.
 * 실제 보드 모드에서는 거꾸로, 실물 불꽃 센서가 본 대로 불을 그린다.
 *
 * 완성 예시 · 내 코드에서는 불이 저절로도 난다 (실제 화재처럼 예고 없이 — 학생이 눌러 붙여도 된다). 불만 저절로 난다:
 * 센서 값 · 알림 · 펌프 · 문은 코드가 낸 대로다. 알림을 듣고 온 소방관이 불을 끈다 (알림이 없으면 불이 다 번진 뒤에야 온다).
 *
 * 시간: 돌고 있는 동안(s.running)에만 불이 나고 · 번지고 · 알림 시간을 세고 · 사람이 대피하고 · 소방차가 온다 (셈은 fireAlarm/logic.ts · crowd.ts).
 * 새 판(newRun)이 시작되면 불 · 시간 · 횟수 · 사람 · 소방차를 처음으로 돌린다. 불꽃 · 연기의 일렁임 같은 그림은 멈춰도 움직인다.
 */

/** 서보의 닫힌 · 열린 각도: 프로젝트 부품(modules.ts)이 내리는 명령에서 읽는다 */
const DOOR = (() => {
  const m = outputById("servo");
  let got = 0;
  const probe = { servo: (_pin: number, angle: number) => { got = angle; } } as unknown as Board;
  m?.sim.off(probe, { pin: 0 }, "");
  const shut = got;
  got = 180;
  m?.sim.on(probe, { pin: 0 }, "");
  return { shut, open: got === shut ? shut + 180 : got };
})();

const ease = (cur: number, goal: number, dt: number, rate = 6) => cur + (goal - cur) * Math.min(1, dt * rate);

type Of<K extends Device["kind"]> = Extract<Device, { kind: K }> | undefined;
/** 지금 프로젝트의 장치들. 장치 목록 · 챕터가 바뀔 때만 다시 찾는다 (매 화면 목록을 훑지 않는다) */
type Parts = {
  list: Device[] | null;
  chapter: string | null | undefined;
  kinds: string;
  buzzer: Of<"buzzer">; led: Of<"led">; rgb: Of<"rgb">; servo: Of<"servo">; relay: Of<"relay">; fan: Of<"fan">; oled: Of<"oled">;
  /** 안내판에 뜨면 알림인 말 (프로젝트가 정한 말) */
  word: string;
  /** 마지막으로 읽은 OLED 줄들 (같은 배열이면 글자도 같다 — 시뮬레이션은 글자가 바뀔 때만 새 배열을 둔다) */
  lines: string[] | null | undefined;
  /** 안내판이 지금 알리는 중인지 (글자가 바뀔 때만 다시 따진다) */
  notice: boolean;
};
const newParts = (): Parts => ({ list: null, chapter: undefined, kinds: "", buzzer: undefined, led: undefined, rgb: undefined, servo: undefined, relay: undefined, fan: undefined, oled: undefined, word: "", lines: undefined, notice: false });

/** 장치 목록이 바뀌었으면 다시 찾는다. 있는 부품의 종류가 달라졌으면 true (그때만 장면을 다시 그린다) */
function findParts(s: ViewerState, p: Parts): boolean {
  if (s.chapterId !== p.chapter) { p.chapter = s.chapterId; p.word = noticeWords(s.chapterId)[0]; p.lines = undefined; }
  if (s.devices === p.list) return false;
  p.list = s.devices;
  p.buzzer = deviceKind(s, "buzzer"); p.led = deviceKind(s, "led"); p.rgb = deviceKind(s, "rgb"); p.servo = deviceKind(s, "servo");
  p.relay = deviceKind(s, "relay"); p.fan = deviceKind(s, "fan"); p.oled = deviceKind(s, "oled");
  p.lines = undefined;
  const kinds = s.devices.map((d) => d.kind).join(",");
  if (kinds === p.kinds) return false;
  p.kinds = kinds;
  return true;
}

/** 시뮬레이션 출력을 읽어 st.o 에 옮기고, 「알림이 켜져 있는지」 를 돌려준다 */
function readOutputs(s: ViewerState, st: FireState, p: Parts): boolean {
  const o = st.o;
  o.buzz = p.buzzer ? buzzing(s) : false;
  o.led = p.led ? pinLevel(s, p.led.pin) : 0;
  if (p.led) o.ledColor = p.led.color;
  o.rgb[0] = pinLevel(s, p.rgb?.r); o.rgb[1] = pinLevel(s, p.rgb?.g); o.rgb[2] = pinLevel(s, p.rgb?.b);
  o.door = p.servo ? clamp01(((simOut(s)?.servo[p.servo.pin] ?? DOOR.shut) - DOOR.shut) / (DOOR.open - DOOR.shut)) : 0;
  o.pump = p.relay ? pinLevel(s, p.relay.pin) > 0.5 : false;
  o.fan = p.fan ? Math.abs(pinLevel(s, p.fan.inP) - pinLevel(s, p.fan.inM)) > 0.5 : false;
  const lines = p.oled ? simOut(s)?.oled ?? null : null;
  if (lines !== p.lines) {
    p.lines = lines;
    o.oled = lines ? lines.join("\n").trim() : "";
    p.notice = noticeAlert(o.oled, p.word);
  }
  // 사람들이 알아채는 알림: 소리와 불빛이 먼저. 그것이 없는 프로젝트면 안내판의 알림 말, 그것도 없으면 움직이는 장치
  if (p.buzzer || p.led || p.rgb) return o.buzz || o.led > 0.5 || warnColor(o.rgb);
  if (p.oled) return p.notice;
  return o.pump || o.fan || o.door > 0.5;
}

function Scene() {
  const st = useMemo(newState, []);
  const [site, setSite] = useState<SiteId>("house");
  const [kinds, setKinds] = useState("");
  const parts = useRef(newParts()), seen = useRef({ run: -1 }), heat = useRef(newHeat()), hasDoor = useRef(false), late = useRef<THREE.Group>(null), warp = useRef(0);
  const has = useMemo(() => new Set(kinds.split(",")), [kinds]);
  /** 이번 화면의 dt (가상 센서에 알리는 함수가 읽는다 — 매 화면 함수를 새로 만들지 않게) */
  const clock = useRef(0);
  /** 저절로 나는 불의 차례 */
  const auto = useRef(newAuto());

  // 불은 장치가 도는 동안에만 붙이고 끈다 (멈춘 동안에는 번지지도 꺼지지도 않고, 새로 실행하면 처음으로 돌아간다)
  // 학생이 만지면 저절로 나는 불은 한동안 쉰다
  const light = () => { if (st.live) { touchAuto(auto.current); ignite(st); } };
  const spray = () => { if (st.live) { touchAuto(auto.current); putOut(st); } };
  const move = (to: SiteId) => { if (st.burning || st.fire > 0) return; touchAuto(auto.current); st.site = to; st.smoke = 0; setSite(to); };
  /** 불꽃 센서에게: 불이 타는 동안 불꽃이 보인다. 둘레 공기도 데워진다 (실제 보드 모드에서는 불리지 않는다) */
  const feed = useMemo(() => (i: Inputs) => {
    i.flame = st.burning;
    warm(heat.current, i, st.burning ? 8 + st.fire * 18 : 0, clock.current, st.live);
  }, [st]);

  const runStep = useMemo(() => (f: (dt: number) => void) => f(clock.current), []);

  const advance = (s: ViewerState, dt: number, w: WorldRuntime) => {
    // 있는 부품이 바뀌면 그때만 다시 그린다
    const p = parts.current;
    if (findParts(s, p)) setKinds(p.kinds);
    hasDoor.current = Boolean(p.servo);
    const real = isReal(s), live = s.running;
    st.live = live;
    // 새 판: 지난 판의 불 · 시간 · 횟수 · 사람 · 소방차를 처음으로
    if (newRun(w, seen.current)) { resetIncident(st); resetAuto(auto.current); coolDown(heat.current); }
    const alarm = readOutputs(s, st, p);

    // 개발 서버에서만: 화면 찍기 스크립트가 불을 붙이고 끌 수 있게
    if (import.meta.env.DEV) {
      const f = w.facts;
      if (f.debugSite === "house" || f.debugSite === "school") { move(f.debugSite); delete f.debugSite; }
      if (f.debugIgnite) { light(); delete f.debugIgnite; }
      if (f.debugOut) { spray(); delete f.debugOut; }
    }

    // 돌고 있는 동안에만 사건이 나아간다. 멈췄거나 실제 보드의 값이 끊기면 불 · 알림 시간 · 연기 · 소방차가 그 자리에 선다
    // (실물 센서의 마지막 값으로 불을 더 키우지 않는다. 멈춘 출력을 「알림이 꺼졌다」 로 읽지도 않는다)
    clock.current = dt;
    if (live) {
      // 저절로 나는 불은 가상 모드에서만 (실제 보드에서는 실물 센서가 본 것만 불이다)
      if (!real && stepAuto(auto.current, st, dt)) ignite(st);
      stepFire(st, dt, real ? s.sim?.inputs.flame === true : null);
      stepAlarm(st, alarm, dt);
      stepScene(st, dt);
      stepCrew(st, dt, real);
    }
    setInput(s, feed);

    if (late.current) {
      const k2 = ease(late.current.scale.x, st.tooLate ? 1 : 0, dt, 5);
      late.current.scale.setScalar(Math.max(0.001, k2));
      late.current.visible = k2 > 0.02;
    }

    setFact(s, "seen", real ? s.sim?.inputs.flame === true : st.burning);
    setFact(s, "sprinkling", st.o.pump);
    // 안내판만으로 알리는 프로젝트면: 어떤 말이 떠야 알림인지 (미션의 실패 글에 적는다)
    setFact(s, "noticeWord", p.oled && !p.buzzer && !p.led && !p.rgb ? p.word : "");
    // 불이 저절로도 나는지 (미션의 기다리는 글이 「곧 불이 나요」 로 바뀐다)
    setFact(s, "selfFire", !real);
    // 사람들이 움직인 뒤에(st.steps 안의 People 이 대피한 수를 고친다) 미션이 보는 사실을 알린다
    st.steps.forEach(runStep);
    tellFacts(st, w.facts);
  };
  useTick((s, dt, w) => {
    // 개발 서버에서만: 빨리 감기 (화면 찍기 스크립트가 느린 그리기를 기다리지 않게). facts.debugWarp = 초
    if (import.meta.env.DEV && typeof w.facts.debugWarp === "number") { warp.current += w.facts.debugWarp; delete w.facts.debugWarp; }
    if (warp.current <= 0) { advance(s, dt, w); return; }
    for (let k = 0; k < 60 && warp.current > 0; k++) {
      warp.current -= 0.05;
      if (s.sim && s.running) s.sim.step(0.05);
      advance(s, 0.05, w);
    }
  });

  const other: SiteId = site === "house" ? "school" : "house";
  return (
    <>
      <Town />
      <group position={[SITES[site].x, 0, ROOM_Z]}>
        {has.has("flame") && <Sensor st={st} />}
        {has.has("buzzer") && <Siren st={st} />}
        {has.has("led") && <Beacon st={st} kind="led" />}
        {has.has("rgb") && <Beacon st={st} kind="rgb" />}
        {has.has("relay") && <Sprinkler st={st} />}
        {has.has("fan") && <Fan st={st} />}
        {has.has("oled") && <Notice st={st} />}
        {has.has("servo") && <ExitDoor st={st} />}
        <Fire st={st} />
        <Smoke st={st} />
        <Powder st={st} />
        <Spot st={st} place={SITES[site].room} onIgnite={light} onPutOut={spray} />
        <Extinguisher st={st} onPutOut={spray} />
        <group ref={late} position={[30, 316, 178]} scale={0.001} visible={false}>
          <Label text={"너무 늦게 알았어요\n경보가 울리지 않았어요"} w={250} h={84} at={[0, 0, 0]} bg="#fff4e6" fg="#b4410f" />
        </group>
      </group>
      <group position={[SITES[other].x, 0, ROOM_Z]}>
        <MoveHere st={st} room={SITES[other].to} onMove={() => move(other)} />
      </group>
      <People st={st} hasDoor={hasDoor} />
      <Firefighter st={st} />
      <FireEngine st={st} />
      <Passing />
    </>
  );
}

/* ── 화면 구석에 적는 값 ── */

function readings(s: ViewerState): [string, string][] {
  const f = s.world?.facts ?? {};
  const rows: [string, string][] = [
    // 실제 보드에서 코드가 아직 불꽃 센서를 읽지 않았으면 「조용해요」 가 아니라 「측정 전」 이다
    ["불꽃 센서", unmeasured(s, deviceKind(s, "flame")) ? UNMEASURED : f.seen === true ? "불꽃이 보여요" : "조용해요"],
    ["불 크기", `${Math.round(num(f, "fire") * 100)} %`],
    // 멈춘 동안에는 출력이 쉬므로 「꺼짐」 으로 적는다 (사실 alarm 은 멈춘 순간의 값을 쥐고 있다)
    ["알림", f.alarm === true && s.running ? "켜짐" : "꺼짐"],
  ];
  const o = simOut(s);
  const relay = deviceKind(s, "relay"), servo = deviceKind(s, "servo"), fan = deviceKind(s, "fan"), oled = deviceKind(s, "oled"), dht = deviceKind(s, "dht");
  if (relay) rows.push(["펌프", pinLevel(s, relay.pin) > 0.5 ? "물 뿌리는 중" : "멈춤"]);
  else if (servo) rows.push(["비상문", `${Math.round(servoAngle(s, DOOR.shut))}도`]);
  else if (fan) rows.push(["배기 팬", Math.abs(pinLevel(s, fan.inP) - pinLevel(s, fan.inM)) > 0.5 ? "도는 중" : "멈춤"]);
  else if (oled) rows.push(["안내판", o?.oled?.join(" ") || "꺼짐"]);
  else if (dht) rows.push(["온도", unmeasured(s, dht) ? UNMEASURED : `${Math.round(s.sim?.inputs.temp ?? 0)} ℃`]);
  rows.push(["모이는 곳", `${num(f, "gathered")} / ${num(f, "people")}명`]);
  return rows;
}

const def: WorldDef = {
  id: "fire-alarm",
  title: "화재 경보",
  about: "집이나 학교에 불이 나면 불꽃 센서가 알아채고 모두에게 알려요.",
  look: { sky: ["#7fbdf0", "#e6f3fb"], sun: [-0.4, 1, 0.8], fog: [3000, 8000] },
  shots: [
    { id: "wide", name: "동네 전체", pos: [-170, 1000, 1600], look: [-170, 150, 0] },
    { id: "house", name: "집 부엌", pos: [-190, 400, 720], look: [-320, 130, -170] },
    { id: "school", name: "학교 과학실", pos: [290, 420, 760], look: [320, 130, -170] },
    { id: "road", name: "길에서", pos: [690, 200, 950], look: [0, 110, 120] },
  ],
  bounds: { min: [-1100, -500], max: [1200, 900] },
  radius: 1500,
  Scene,
  missions,
  drives: ["flame"],
  readings,
};
export default def;
