/*
 * 웹캠 열기와 카드 네모 픽셀 읽기. 영상은 이 기기 안에서만 쓰고 어디에도 보내거나 저장하지 않는다.
 */

/** 화면 비율 0~1 로 적은 카드 네모 (가운데) */
export type Box = { x: number; y: number; w: number; h: number };
export const CARD_BOX: Box = { x: 0.32, y: 0.2, w: 0.36, h: 0.6 };

export type CameraFactory = () => Promise<MediaStream>;

export const openCamera: CameraFactory = () =>
  navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: "user" }, audio: false });

export type CameraErrorCode = "unsupported" | "denied" | "missing" | "busy";

export const CAMERA_ERROR_MESSAGES: Record<CameraErrorCode, string> = {
  unsupported: "이 브라우저에서는 카메라를 쓸 수 없어요. 컴퓨터의 Chrome 이나 Edge 에서 열어 주세요",
  denied: "카메라를 쓰도록 허락하지 않았어요. 주소창 앞의 사이트 정보 아이콘을 눌러 카메라를 「허용」으로 바꿔 주세요",
  missing: "카메라를 찾지 못했어요. 노트북 카메라가 있는지, 웹캠이 꽂혀 있는지 확인해 주세요",
  busy: "카메라를 열 수 없어요. 다른 프로그램(화상 수업 등)이 카메라를 쓰고 있으면 닫아 주세요",
};

/** getUserMedia 오류 → 학생 문구 코드 */
export function cameraErrorCode(e: unknown): CameraErrorCode {
  const name = e instanceof Error ? e.name : "";
  if (name === "NotAllowedError" || name === "SecurityError") return "denied";
  if (name === "NotFoundError" || name === "OverconstrainedError") return "missing";
  if (name === "NotReadableError" || name === "AbortError") return "busy";
  if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) return "unsupported";
  return "busy";
}

/** 카드 네모를 size×size 로 줄여 픽셀(RGBA)을 읽는다. 영상이 아직 준비되지 않았으면 null */
export function grabRegion(video: HTMLVideoElement, box: Box, canvas: HTMLCanvasElement, size = 48): Uint8ClampedArray | null {
  const vw = video.videoWidth, vh = video.videoHeight;
  if (video.readyState < 2 || !vw || !vh) return null;
  canvas.width = size;
  canvas.height = size;
  const g = canvas.getContext("2d", { willReadFrequently: true });
  if (!g) return null;
  g.drawImage(video, box.x * vw, box.y * vh, box.w * vw, box.h * vh, 0, 0, size, size);
  return g.getImageData(0, 0, size, size).data;
}
