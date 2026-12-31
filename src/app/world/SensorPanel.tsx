import { GyroPad } from "./GyroPad";
import { JoystickPad } from "./JoystickPad";
import { useEffect, useRef, useState } from "react";
import type { StoreApi } from "zustand";
import { ChevronDown, ChevronUp } from "lucide-react";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import type { Device } from "@/track/sim/circuit";
import { CARDS, type Inputs } from "@/track/sim/engine";
import type { ViewerState } from "../track/wiring3d/store";

/*
 * 가상 센서 칸: 장면이 맡지 않는 입력 장치(손잡이 · 버튼 · 온습도 …)를 손으로 바꾼다.
 * 실제 보드 모드에서는 바꿀 수 없고, 실물 센서가 잰 값을 그대로 보여 준다.
 */

type Kind = Device["kind"];
/** 이 칸이 다룰 수 있는 종류 */
const HANDLED: Kind[] = ["joystick", "keypad", "irrx", "button", "touch", "pot", "photo", "ultrasonic", "pir", "sound", "flame", "obstacle", "tilt", "gyro", "dht", "soil", "water", "rfid"];
const NAME: Partial<Record<Kind, string>> = {
  joystick: "조이스틱", keypad: "키패드", irrx: "리모컨", button: "버튼", touch: "터치", pot: "손잡이", photo: "주변 밝기", ultrasonic: "앞 물체까지 거리", pir: "사람 움직임", sound: "소리", flame: "불꽃",
  obstacle: "앞에 물건", tilt: "기울이기", gyro: "기울기", dht: "온도 · 습도", soil: "흙의 촉촉함", water: "물통의 물", rfid: "카드",
};

export const sensorPanelDevices = (devices: readonly Device[], drives: readonly Kind[] = []) =>
  devices.filter((d) => HANDLED.includes(d.kind) && !drives.includes(d.kind));

type Props = {
  store: StoreApi<ViewerState>; devices: Device[]; real: boolean;
  /** 실제 보드 모드: 이번 실행에서 실물 값이 온 장치 (`종류-부품 번호`). 여기에 없는 것은 「측정 전」 으로 적는다 — 처음 값을 잰 값처럼 보이지 않게 */
  measured?: ReadonlySet<string>;
  /** 게임 월드: 조이스틱 · 기울기를 큰 조작기로 낸다 */
  game?: boolean;
  compact?: boolean;
};

export function SensorPanel({ store, devices, real, measured, game, compact }: Props) {
  const [open, setOpen] = useState(!compact);
  const [, tick] = useState(0);
  /** 잠깐 켠 것을 끄는 예약 (장치마다 하나) */
  const timers = useRef(new Map<string, number>());
  useEffect(() => {
    const pending = timers.current;
    return () => { for (const id of pending.values()) window.clearTimeout(id); pending.clear(); };
  }, [real]);
  // 값은 시뮬레이션 안에 있다: 초당 다섯 번 다시 읽어 그린다 (실제 보드 모드에서는 실물 값이 여기로 온다)
  useEffect(() => { const id = window.setInterval(() => tick((n) => n + 1), 200); return () => window.clearInterval(id); }, []);
  const inputs = store.getState().sim?.inputs;
  const state = store.getState();
  const phone = !real && state.running ? state.sim?.outputs.phone : null;
  const chapter = real ? "" : state.chapterId?.slice(0,2);
  const cards = chapter === "51" ? ["red","green","blue","none"] : chapter === "56" ? ["can","paper","plastic","none"] : [];
  const body = chapter && ["52","53","54","55"].includes(chapter);
  if (!inputs || (!devices.length && !phone && !cards.length && !body && chapter !== "58")) return null;
  const set = (fn: (i: Inputs) => void) => { if (!real) { fn(inputs); tick((n) => n + 1); } };
  // 잠깐 켰다 끄기 (박수 · 카드): 끄는 예약은 모드를 바꾸거나 칸을 닫을 때 치운다 — 늦게 온 「끄기」 가 실물 값을 덮어쓰지 않게
  // 이어서 또 누르면 앞의 예약을 거두고 마지막에 누른 때부터 다시 센다 (앞의 「끄기」 가 뒤의 것을 일찍 끄지 않게)
  const pulse = (key: string, on: (i: Inputs) => void, off: (i: Inputs) => void, ms = 600) => {
    if (real) return;
    set(on);
    const prev = timers.current.get(key);
    if (prev !== undefined) window.clearTimeout(prev);
    timers.current.set(key, window.setTimeout(() => { timers.current.delete(key); off(inputs); }, ms));
  };
  const keys = (labels: string[], press: (value:string,index:number)=>void) => (
    <div className="flex flex-wrap gap-1">{labels.map((label,index)=>
      <button type="button" key={index} disabled={real} className="rounded border border-black/20 bg-white px-2 py-1 active:bg-sky-100"
        onClick={()=>press(label,index)}>{label}</button>)}</div>
  );
  const row = "flex items-center justify-between gap-3 py-1";
  const slider = (value: number, max: number, onChange: (v: number) => void, label: string, min = 0) => (
    <Slider value={[value]} min={min} max={max} step={max > 10 ? 1 : 0.01} disabled={real} onValueChange={([v]) => onChange(v)} aria-label={label} className="w-28" />
  );
  return (
    <section className={`pointer-events-auto w-[min(17rem,100%)] shrink-0 rounded-lg border border-black/10 bg-white/92 px-3.5 py-2.5 text-sm text-[#1d2733] shadow-sm backdrop-blur-sm ${game?"max-sm:fixed max-sm:bottom-14 max-sm:right-2 max-sm:w-44":""}`} aria-label="가상 센서" data-testid="world-sensors">
      <button type="button" className="flex w-full items-center justify-between gap-2 text-left font-semibold" onClick={() => setOpen((v) => !v)} aria-expanded={open}>
        {real ? "실물 센서가 잰 값" : "가상 센서"}
        {open ? <ChevronUp className="size-4" /> : <ChevronDown className="size-4" />}
      </button>
      {open && (
        <div className="mt-1.5 border-t border-black/10 pt-1.5">
          {phone && <div className="mb-2 space-y-1">
            <strong>가상 폰 · {phone.title}</strong>
            {phone.lines.map((line,i)=><p key={i}>{line}</p>)}
            {phone.buttons.map(({label,path})=><button key={path} type="button" className="mr-1 rounded border px-2 py-1" onClick={()=>set(i=>{i.web.push(path);})}>{label}</button>)}
            {keys(["새로고침"],()=>set(i=>{i.web.push("/");}))}
          </div>}
          {cards.length>0 && keys(chapter==="51"?["빨강","초록","파랑","내리기"]:["캔","종이","플라스틱","내리기"], (_,index)=>set(i=>{
            i.aiCard=cards[index];
          }))}
          {body && (["left","right"] as const).map(side=><div key={side} className={row}>{side==="left"?"왼손":"오른손"}
            {slider(inputs.body[side],100,v=>set(i=>{i.body[side]=v;}),side==="left"?"왼손":"오른손")}</div>)}
          {chapter==="58" && keys(["박수","휘파람","조용"],v=>set(i=>{i.aiLabel=v;}))}
          {devices.map((d) => {
            const label = d.kind==="button" && devices.filter(b=>b.kind==="button").length>1 ? "버튼 IO"+d.pin : NAME[d.kind] ?? d.kind, key = `${d.kind}-${d.part}`;
            if (real && measured && !measured.has(key)) return <div key={key} className={row}><span>{label}</span><span className="text-[#5c6875]">측정 전</span></div>;
            switch (d.kind) {
              case "button": case "touch":
                return (
                  <div key={key} className={row}><span>{label}</span>
                    <button type="button" disabled={real} data-testid={`world-sensor-${d.kind}`} aria-pressed={inputs.pressed[d.part] === true}
                      onPointerDown={(event) => {
                        if (!event.isPrimary || event.button !== 0) return;
                        event.currentTarget.setPointerCapture(event.pointerId);
                        set((i) => { i.pressed[d.part] = true; });
                      }}
                      onLostPointerCapture={() => set((i) => { i.pressed[d.part] = false; })}
                      onBlur={() => set((i) => { i.pressed[d.part] = false; })}
                      onKeyDown={(e) => { if (e.key === " " || e.key === "Enter") set((i) => { i.pressed[d.part] = true; }); }} onKeyUp={() => set((i) => { i.pressed[d.part] = false; })}
                      className="h-8 touch-none rounded-md border border-black/15 px-3 outline-none select-none focus-visible:ring-2 focus-visible:ring-[#1d2733]/50 disabled:opacity-60 aria-pressed:bg-[#1d2733] aria-pressed:text-white">
                      {inputs.pressed[d.part] ? "누르는 중" : real ? "안 눌림" : "누르고 있기"}
                    </button>
                  </div>
                );
              case "joystick": if (game) return <JoystickPad key={key} part={d.part} real={real}/>; return <div key={key}>{(["x","y"] as const).map(axis=>
                <div className={row} key={axis}>{label} {axis.toUpperCase()}
                  {slider(inputs.joy[d.part]?.[axis]??0,1,v=>set(i=>{(i.joy[d.part]??={x:0,y:0,pressed:false})[axis]=v;}),label+axis,-1)}
                </div>)}</div>;
              case "keypad": return <div key={key}>{label}{keys("123A456B789C*0#D".split(""),v=>set(i=>{i.keys.push(v);}))}</div>;
              case "irrx": return <div key={key}>{label}{keys(["OK","1","2","3"],v=>set(i=>{i.ir.push(v);}))}</div>;
              case "pot": return <div key={key} className={row}><span>{label} <span className="font-mono text-xs tabular-nums">{Math.round((inputs.knob[d.part] ?? 0.5) * 100)}%</span></span>{slider(inputs.knob[d.part] ?? 0.5, 1, (v) => set((i) => { i.knob[d.part] = v; }), label)}</div>;
              case "photo": return <div key={key} className={row}><span>{label} <span className="font-mono text-xs tabular-nums">{Math.round(inputs.light * 100)}%</span></span>{slider(inputs.light, 1, (v) => set((i) => { i.light = v; }), label)}</div>;
              case "ultrasonic": return <div key={key} className={row}><span>{label} <span className="font-mono text-xs tabular-nums">{Math.round(inputs.distance[d.part] ?? 40)}cm</span></span>{slider(inputs.distance[d.part] ?? 40, 200, (v) => set((i) => { i.distance[d.part] = v; }), label, 2)}</div>;
              case "soil": return <div key={key} className={row}><span>{label} <span className="font-mono text-xs tabular-nums">{Math.round(inputs.soil * 100)}%</span></span>{slider(inputs.soil, 1, (v) => set((i) => { i.soil = v; }), label)}</div>;
              case "water": return <div key={key} className={row}><span>{label} <span className="font-mono text-xs tabular-nums">{Math.round(inputs.water * 100)}%</span></span>{slider(inputs.water, 1, (v) => set((i) => { i.water = v; }), label)}</div>;
              case "dht":
                return (
                  <div key={key}>
                    <div className={row}><span>온도 <span className="font-mono text-xs tabular-nums">{Math.round(inputs.temp)}℃</span></span>{slider(inputs.temp, 45, (v) => set((i) => { i.temp = v; }), "온도")}</div>
                    <div className={row}><span>습도 <span className="font-mono text-xs tabular-nums">{Math.round(inputs.humidity)}%</span></span>{slider(inputs.humidity, 100, (v) => set((i) => { i.humidity = v; }), "습도")}</div>
                  </div>
                );
              case "pir": return <div key={key} className={row}><span>{label}</span><Switch checked={inputs.motion} disabled={real} onCheckedChange={(v) => set((i) => { i.motion = v; })} aria-label={label} /></div>;
              case "flame": return <div key={key} className={row}><span>{label}</span><Switch checked={inputs.flame} disabled={real} onCheckedChange={(v) => set((i) => { i.flame = v; })} aria-label={label} /></div>;
              case "obstacle": return <div key={key} className={row}><span>{label}</span><Switch checked={inputs.obstacle[d.part] === true} disabled={real} onCheckedChange={(v) => set((i) => { i.obstacle[d.part] = v; })} aria-label={label} /></div>;
              case "gyro": if (game) return <GyroPad key={key} part={d.part} real={real} />; return <div key={key}>{([["pitch", "앞뒤"], ["roll", "옆"]] as const).map(([axis, name]) => {
                const t = inputs.gyro[d.part] ?? { pitch: 0, roll: 0 };
                return <div className={row} key={axis}><span>{name} {label} <span className="font-mono text-xs tabular-nums">{Math.round(t[axis])}도</span></span>
                  {slider(t[axis], 90, (v) => set((i) => { i.gyro[d.part] = { ...(i.gyro[d.part] ?? { pitch: 0, roll: 0 }), [axis]: v }; }), `${name} ${label}`, -90)}</div>;
              })}</div>;
              case "tilt": return <div key={key}><div className={row}><span>{label}</span><Switch checked={inputs.tilted[d.part] === true} disabled={real} onCheckedChange={(v) => set((i) => { i.tilted[d.part] = v; })} aria-label={label} /></div></div>;
              case "sound":
                return <div key={key} className={row}><span>{label}</span><button type="button" disabled={real} onClick={() => pulse(key, (i) => { i.sound = 1; }, (i) => { i.sound = 0; }, 300)} className="h-8 rounded-md border border-black/15 px-3 outline-none focus-visible:ring-2 focus-visible:ring-[#1d2733]/50 disabled:opacity-60">박수 치기</button></div>;
              case "rfid":
                return (
                  <div key={key} className={row}><span>{label}</span>
                    <span className="flex gap-1">
                      <button type="button" disabled={real} onClick={() => pulse(key, (i) => { i.card = CARDS.known; }, (i) => { i.card = null; }, 1200)} className="h-8 rounded-md border border-black/15 px-2 outline-none focus-visible:ring-2 focus-visible:ring-[#1d2733]/50 disabled:opacity-60">등록된 카드</button>
                      <button type="button" disabled={real} onClick={() => pulse(key, (i) => { i.card = CARDS.unknown; }, (i) => { i.card = null; }, 1200)} className="h-8 rounded-md border border-black/15 px-2 outline-none focus-visible:ring-2 focus-visible:ring-[#1d2733]/50 disabled:opacity-60">모르는 카드</button>
                    </span>
                  </div>
                );
              default: return null;
            }
          })}
        </div>
      )}
    </section>
  );
}
