import type { WorldEvent } from "./events";

/*
 * 장치 상태 저장소: 장치마다 가장 최근 이벤트 하나와, 최근 이벤트 몇 줄(기록)을 쥔다.
 * 디버깅 패널이 이것만 보고 그린다 — 추측한 값은 여기에 없다 (받은 것 · 관찰한 것만 있다).
 * 실행을 새로 시작하면 clear 로 비운다 (지난 실행의 값이 지금 값처럼 보이지 않게).
 */

export type DeviceEntry = {
  latest: WorldEvent;
  /** 이 장치의 이벤트가 몇 번 왔는지 */
  count: number;
};

const LOG_MAX = 80;
/** 한 핀이 한 번에 하나만 낼 수 있는 출력 종류 */
const PIN_OUTPUT = new Set<WorldEvent["kind"]>(["digital_output", "pwm_output", "servo_angle", "buzzer"]);

export class DeviceStateStore {
  private entries = new Map<string, DeviceEntry>();
  private log: WorldEvent[] = [];
  /** 바뀔 때마다 1 씩 오른다 (화면이 다시 그릴지 볼 때) */
  version = 0;
  /** 마지막으로 무엇이든 받은 때 (브라우저 시계 ms). 받은 적이 없으면 0 */
  lastAt = 0;

  /** `<device>|<kind>` 가 열쇠다: 온습도 센서 하나가 온도 · 습도 두 줄을 낸다 */
  private key = (e: WorldEvent) => `${e.device}|${e.kind}`;

  push(e: WorldEvent) {
    const k = this.key(e), prev = this.entries.get(k);
    // 한 핀의 출력은 한 가지로만 보인다: LED 를 켜기 → 밝기 조절 → 켜기로 바꾸면 지난 종류의 줄은 지운다
    if (PIN_OUTPUT.has(e.kind)) for (const kind of PIN_OUTPUT) if (kind !== e.kind) this.entries.delete(`${e.device}|${kind}`);
    this.entries.set(k, { latest: e, count: (prev?.count ?? 0) + 1 });
    this.lastAt = e.at;
    // 값이 바뀌었을 때만 기록에 남긴다 (0.5초마다 오는 같은 값으로 기록이 밀려나지 않게)
    if (!prev || String(prev.latest.value) !== String(e.value)) {
      this.log.push(e);
      if (this.log.length > LOG_MAX) this.log.splice(0, this.log.length - LOG_MAX);
    }
    this.version += 1;
  }

  /** 살아 있다는 표시만 왔다 (값은 그대로) */
  touch(at: number) { this.lastAt = at; }

  clear() {
    this.entries.clear();
    this.log = [];
    this.lastAt = 0;
    this.version += 1;
  }

  /** 장치마다 최근 값 (장치 이름 순) */
  list(): DeviceEntry[] {
    return [...this.entries.values()].sort((a, b) => (a.latest.device + a.latest.kind).localeCompare(b.latest.device + b.latest.kind));
  }

  /** 최근 기록 (새것이 뒤) */
  recent(n = 12): WorldEvent[] { return this.log.slice(-n); }

  get(device: string, kind: WorldEvent["kind"]): WorldEvent | undefined { return this.entries.get(`${device}|${kind}`)?.latest; }

  /** 이만큼(ms) 아무것도 받지 못했으면 끊긴 것 — 그때의 값은 「지금 값」 이 아니다 */
  stale(now: number, limitMs: number): boolean { return this.lastAt === 0 || now - this.lastAt > limitMs; }
}
