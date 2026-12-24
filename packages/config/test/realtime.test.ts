import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { connectRealtime } from "../src/realtime.ts";

class FakeSocket {
  static all: FakeSocket[] = [];
  onopen: any = null; onmessage: any = null; onclose: any = null; onerror: any = null;
  sent: any[] = [];
  closed = false;
  constructor(public url: string) { FakeSocket.all.push(this); }
  send(data: string) { this.sent.push(JSON.parse(data)); }
  close() { this.closed = true; }
  receive(msg: unknown) { this.onmessage?.({ data: JSON.stringify(msg) }); }
  join(status = "ok") {
    this.onopen?.();
    this.receive({ topic: "realtime:t1", event: "phx_reply", ref: this.sent[0].ref, payload: { status } });
  }
}
const latest = () => FakeSocket.all[FakeSocket.all.length - 1];
const config = { url: "wss://example.test/realtime", topic: "t1" };

describe("connectRealtime", () => {
  beforeEach(() => { vi.useFakeTimers(); FakeSocket.all = []; });
  afterEach(() => { vi.useRealTimers(); });

  it("joins the topic, reports live, and passes on who changed something", () => {
    const onChange = vi.fn(), onStatus = vi.fn();
    connectRealtime(config, { onChange, onStatus, WebSocketImpl: FakeSocket as any });
    latest().join();
    expect(latest().sent[0]).toMatchObject({ topic: "realtime:t1", event: "phx_join" });
    expect(onStatus.mock.calls).toEqual([[true]]);
    latest().receive({ topic: "realtime:t1", event: "broadcast", payload: { event: "changed", payload: { from: "dev_a" } } });
    latest().receive({ topic: "realtime:other", event: "broadcast", payload: { event: "changed", payload: { from: "nope" } } });
    latest().onmessage({ data: "not json" });
    expect(onChange.mock.calls).toEqual([["dev_a"]]);
  });

  it("reconnects after a drop, a refused join, and a silent dead socket", () => {
    const onStatus = vi.fn();
    connectRealtime(config, { onChange: () => {}, onStatus, WebSocketImpl: FakeSocket as any });
    latest().join();
    latest().onclose();
    expect(onStatus).toHaveBeenLastCalledWith(false);
    vi.advanceTimersByTime(1_000);
    expect(FakeSocket.all).toHaveLength(2);
    latest().join("error");
    vi.advanceTimersByTime(30_000);
    expect(FakeSocket.all).toHaveLength(3);
    latest().join();
    vi.advanceTimersByTime(25_000); // heartbeat sent, never answered
    vi.advanceTimersByTime(25_000); // so the next beat gives up on this socket
    vi.advanceTimersByTime(30_000);
    expect(FakeSocket.all.length).toBeGreaterThan(3);
  });

  it("stays closed once closed", () => {
    const link = connectRealtime(config, { onChange: () => {}, WebSocketImpl: FakeSocket as any });
    latest().join();
    const socket = latest();
    link.close();
    expect(socket.closed).toBe(true);
    vi.advanceTimersByTime(120_000);
    expect(FakeSocket.all).toHaveLength(1);
  });
});
