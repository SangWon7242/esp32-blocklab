import { useEffect } from "react";
import type { Device } from "@/track/sim/circuit";
import { useViewer } from "./store";

/** 부저 소리: 실행 중 · 소리 켬일 때 부저 핀의 음 높이로 소리를 낸다 (능동 부저는 2.3kHz) */
export function useBuzzerSound(on: boolean) {
  const sim = useViewer((s) => s.sim);
  const devices = useViewer((s) => s.devices);
  useEffect(() => {
    if (!on || !sim) return;
    const buzzers = devices.filter((d): d is Extract<Device, { kind: "buzzer" }> => d.kind === "buzzer");
    if (!buzzers.length) return;
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    const ctx = new AC();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "square";
    gain.gain.value = 0;
    osc.connect(gain).connect(ctx.destination);
    osc.start();
    const id = window.setInterval(() => {
      let hz = 0;
      for (const d of buzzers) {
        const t = sim.outputs.tone[d.pin] ?? 0;
        if (t > 0) hz = t;
        else if (d.active && (sim.outputs.pins[d.pin] ?? 0) > 0.5) hz = 2300;
      }
      if (hz > 0) osc.frequency.setTargetAtTime(hz, ctx.currentTime, 0.005);
      gain.gain.setTargetAtTime(hz > 0 ? 0.05 : 0, ctx.currentTime, 0.01);
    }, 30);
    return () => { window.clearInterval(id); osc.stop(); void ctx.close(); };
  }, [on, sim, devices]);
}
