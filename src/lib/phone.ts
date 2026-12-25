/*
 * 폰 화면만 그리는 가벼운 입구 (lib-v1.43.0): import { ProjectPhoneView } from "@dlab/esp32-blocklab/phone".
 * 로그인하지 않은 폰이 QR 로 여는 화면이라, 수업 콘텐츠 · 편집기 · 3D 없이 조작 칸만 싣는다.
 * (index 의 ProjectPhoneView 는 같은 화면이지만 index 가 수업 콘텐츠 조각을 함께 부른다 — 폰 화면에는 이 입구를 쓴다)
 * 모양은 다른 화면과 같이 style.css 가 낸다.
 */
export { ProjectPhoneView, type ProjectPhoneViewProps } from "@/app/track/projects/ProjectPhoneView";
export { PHONE_MINUTES, parsePhoneState, type PhoneMessage, type PhoneState } from "@/track/projects/phone";
