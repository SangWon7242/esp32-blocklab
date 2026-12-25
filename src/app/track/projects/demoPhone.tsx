import { useEffect, useRef, useState } from "react";
import type { PhoneHost } from "@/host/HostContext";
import { PHONE_MINUTES } from "@/track/projects/phone";
import { ProjectPhoneView } from "./ProjectPhoneView";

/*
 * 체험판(개발 서버)의 폰 조작: 서버가 없으니 같은 브라우저의 다른 탭이 폰 노릇을 한다 (BroadcastChannel).
 * 흐름과 화면을 확인하는 용도다. 진짜 폰은 허브가 잇는다 (서명한 짧은 주소 + 서버가 한 번 더 거름).
 */

const channelName = (key: string) => `blocklab-phone:${key}`;
const KEY = /^[a-z0-9]{12,32}$/;

function newKey(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => (b % 36).toString(36)).join("");
}

export const demoPhoneHost: PhoneHost = {
  async open(chapterId) {
    const key = newKey();
    const channel = new BroadcastChannel(channelName(key));
    return {
      url: `${location.origin}${location.pathname}#/phone/${chapterId}/${key}`,
      expiresAt: Date.now() + PHONE_MINUTES * 60_000,
      subscribe(listener) {
        const onMessage = (e: MessageEvent) => { if (e.data?.t === "in") listener(e.data.m); };
        channel.addEventListener("message", onMessage);
        return () => channel.removeEventListener("message", onMessage);
      },
      send(state) { channel.postMessage({ t: "out", m: state }); },
      close() { channel.postMessage({ t: "end" }); channel.close(); },
    };
  },
};

/** 폰 노릇을 하는 탭 (#/phone/<프로젝트 id>/<열쇠>) */
export function DemoPhonePage({ chapterId, phoneKey }: { chapterId: string; phoneKey: string }) {
  const valid = KEY.test(phoneKey);
  const channel = useRef<BroadcastChannel | null>(null);
  const [state, setState] = useState<unknown>(undefined);
  const [ended, setEnded] = useState(false);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (!valid) return;
    const opened = new BroadcastChannel(channelName(phoneKey));
    const onMessage = (e: MessageEvent) => {
      if (e.data?.t === "out") setState(e.data.m);
      if (e.data?.t === "end") setEnded(true);
    };
    opened.addEventListener("message", onMessage);
    channel.current = opened;
    setReady(true);
    return () => { opened.removeEventListener("message", onMessage); opened.close(); channel.current = null; setReady(false); };
  }, [valid, phoneKey]);
  if (valid && !ready) return null;
  return <ProjectPhoneView chapterId={valid ? chapterId : ""} send={(m) => channel.current?.postMessage({ t: "in", m })} state={state} ended={ended} />;
}
