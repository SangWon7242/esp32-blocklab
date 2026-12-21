import { DB_FLOOR, DB_TOP, soundShape } from "./sound";

/*
 * 노트북 마이크 열기 (피지컬 AI P8). 소리는 이 기기 안에서 숫자 다섯 개(소리 모양)로만 바꾸고, 녹음하거나 보내지 않는다.
 * 허브 수업 화면에 넣으려면 그 페이지의 Permissions-Policy 가 microphone=(self) 를 허락해야 한다 (카메라 camera=(self) 와 같이).
 */

export type MicErrorCode = "unsupported" | "denied" | "missing" | "busy";

export const MIC_ERROR_MESSAGES: Record<MicErrorCode, string> = {
  unsupported: "이 브라우저에서는 마이크를 쓸 수 없어요. 컴퓨터의 Chrome 이나 Edge 에서 열어 주세요. 안 되면 「견본 소리」로 해 봐요",
  denied: "마이크를 쓰도록 허락하지 않았어요. 주소창 앞의 사이트 정보 아이콘을 눌러 마이크를 「허용」으로 바꿔 주세요. 안 되면 「견본 소리」로 해 봐요",
  missing: "마이크를 찾지 못했어요. 노트북 마이크나 이어폰 마이크가 있는지 확인해 주세요. 없으면 「견본 소리」로 해 봐요",
  busy: "마이크를 열 수 없어요. 다른 프로그램(화상 수업 등)이 쓰고 있으면 닫아 주세요",
};

/** getUserMedia 오류 → 학생 문구 코드 (권한 정책으로 막힌 페이지도 NotAllowedError 로 온다) */
export function micErrorCode(e: unknown): MicErrorCode {
  const name = e instanceof Error ? e.name : "";
  if (name === "NotAllowedError" || name === "SecurityError") return "denied";
  if (name === "NotFoundError" || name === "OverconstrainedError") return "missing";
  if (name === "NotReadableError" || name === "AbortError") return "busy";
  if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) return "unsupported";
  return "busy";
}

export type Mic = {
  /** 지금 소리 모양 [소리 크기, 낮은 소리, 가운데, 높은 소리, 아주 높은 소리] */
  read(): number[];
  close(): void;
};

/** 2048 샘플(48kHz 에서 약 43ms)만 보이므로, 패널은 25ms 마다 읽어야 짧은 손뼉을 놓치지 않는다 (src/teach/listen.ts READ_MS) */
const FFT = 2048;

/** 마이크를 열고 AnalyserNode 를 단다. 소리를 바꾸지 않게(손뼉이 작아지지 않게) 메아리 · 잡음 줄이기 · 자동 크기를 끈다 */
export async function openMic(): Promise<Mic> {
  if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) throw Object.assign(new Error("unsupported"), { name: "TypeError" });
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false }, video: false });
  const ctx = new AudioContext();
  try {
    await ctx.resume();
  } catch {
    /* 사용자 손짓 안에서 불렀으니 대개 바로 열린다 */
  }
  const source = ctx.createMediaStreamSource(stream);
  const analyser = ctx.createAnalyser();
  analyser.fftSize = FFT;
  analyser.minDecibels = DB_FLOOR;
  analyser.maxDecibels = DB_TOP;
  analyser.smoothingTimeConstant = 0;
  source.connect(analyser);
  const time = new Float32Array(analyser.fftSize);
  const freq = new Float32Array(analyser.frequencyBinCount);
  return {
    read() {
      analyser.getFloatTimeDomainData(time);
      analyser.getFloatFrequencyData(freq);
      return soundShape(time, freq, ctx.sampleRate, analyser.fftSize);
    },
    close() {
      source.disconnect();
      stream.getTracks().forEach((t) => t.stop());
      void ctx.close().catch(() => undefined);
    },
  };
}
