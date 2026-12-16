import { createContext, useContext, type ReactNode } from "react";
import { createPortal } from "react-dom";

/*
 * 안내 칸 자리: 코드를 쓰는 단계(코드로 다시 쓰기 · 고장 난 코드 고치기)는 보기 · 증상을 왼쪽 안내 칸에 두고
 * 오른쪽은 코드 칸만 크게 쓴다. 안내 칸을 접었거나 없으면 활동 칸 안에 그대로 그린다.
 */
export const GuideSlotContext = createContext<HTMLElement | null>(null);

export function InGuide({ children }: { children: ReactNode }) {
  const slot = useContext(GuideSlotContext);
  return slot ? createPortal(children, slot) : <>{children}</>;
}

export function useGuideSlot() {
  return useContext(GuideSlotContext);
}
