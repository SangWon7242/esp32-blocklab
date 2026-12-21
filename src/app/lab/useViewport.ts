import { useLayoutEffect, useState, type RefObject } from "react";

/** 안내 칸을 접거나 늘려도 실제 작업대 폭을 기준으로 탭과 분할 보기를 전환한다. */
export function useIsNarrow(container: RefObject<HTMLElement | null>): boolean {
  const [narrow, setNarrow] = useState(false);
  useLayoutEffect(() => {
    const node = container.current;
    if (!node) return;
    const measure = () => setNarrow(node.clientWidth < 840);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, [container]);
  return narrow;
}
