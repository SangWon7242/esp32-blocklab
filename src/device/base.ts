import type { DeviceStatus, OutputEvent } from "./types";

/** 상태·출력 구독을 다루는 공통 부분 (WebSerialDevice, FakeDevice) */
export abstract class DeviceBase {
  private current: DeviceStatus = "disconnected";
  private readonly statusListeners = new Set<(s: DeviceStatus) => void>();
  private readonly outputListeners = new Set<(e: OutputEvent) => void>();
  /** 지금 도는 조용한 실행 (run(code, { quiet: true })) */
  private quietJob: Promise<unknown> | null = null;

  get status(): DeviceStatus {
    return this.current;
  }

  onStatus(cb: (s: DeviceStatus) => void): () => void {
    this.statusListeners.add(cb);
    return () => { this.statusListeners.delete(cb); };
  }

  onOutput(cb: (e: OutputEvent) => void): () => void {
    this.outputListeners.add(cb);
    return () => { this.outputListeners.delete(cb); };
  }

  /** 조용한 실행이 도는 중인지 (상태는 connected 그대로라 따로 본다) */
  protected get quietBusy(): boolean {
    return this.quietJob !== null;
  }

  /** 조용한 실행으로 등록한다. 끝나면 저절로 풀린다 */
  protected trackQuiet<T>(job: Promise<T>): Promise<T> {
    this.quietJob = job;
    job.then(
      () => { if (this.quietJob === job) this.quietJob = null; },
      () => { if (this.quietJob === job) this.quietJob = null; },
    );
    return job;
  }

  /** 보통 실행 · 저장 앞에서: 조용한 실행이 끝날 때까지 기다린다 (그 결과 · 오류는 그 실행을 부른 쪽 몫) */
  protected async afterQuiet(): Promise<void> {
    while (this.quietJob) await this.quietJob.catch(() => undefined);
  }

  protected setStatus(s: DeviceStatus): void {
    if (s === this.current) return;
    this.current = s;
    for (const cb of [...this.statusListeners]) cb(s);
  }

  protected emit(e: OutputEvent): void {
    for (const cb of [...this.outputListeners]) cb(e);
  }
}
