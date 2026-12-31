import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createOrderStream } from "./order-stream";

class FakeSource extends EventTarget {
  readyState = 0;
  close = vi.fn(() => {
    this.readyState = 2;
  });
  ready() {
    this.readyState = 1;
    this.dispatchEvent(new Event("ready"));
  }
  fail(readyState: 0 | 2) {
    this.readyState = readyState;
    this.dispatchEvent(new Event("error"));
  }
  send(data: string) {
    this.dispatchEvent(new MessageEvent("message", { data }));
  }
}

function setup() {
  const sources: FakeSource[] = [];
  let hidden = false;
  const onEvent = vi.fn();
  const onResync = vi.fn();
  const onRejected = vi.fn();
  const onState = vi.fn();
  const stream = createOrderStream({
    createSource: () => {
      const source = new FakeSource();
      sources.push(source);
      // FakeSource ส่งเฉพาะ event ที่โค้ดจริงใช้
      return source as unknown as EventSource;
    },
    isHidden: () => hidden,
    onEvent,
    onResync,
    onRejected,
    onState,
  });
  return {
    stream,
    sources,
    onEvent,
    onResync,
    onRejected,
    onState,
    setHidden(value: boolean) {
      hidden = value;
      stream.visibilityChanged();
    },
  };
}

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

it("โหลดข้อมูลใหม่เมื่อเปิดครั้งแรก แต่ไม่โหลดเมื่อเบราว์เซอร์ต่อให้เอง", () => {
  const { stream, sources, onResync, onState } = setup();
  stream.start();
  sources[0].ready();
  expect(onResync).toHaveBeenCalledTimes(1);
  sources[0].fail(0);
  expect(onState).toHaveBeenLastCalledWith("reconnecting");
  sources[0].ready();
  expect(onState).toHaveBeenLastCalledWith("live");
  expect(onResync).toHaveBeenCalledTimes(1);
  expect(sources).toHaveLength(1);
});

it("resync จาก server ต้องโหลดข้อมูลใหม่เสมอ", () => {
  const { stream, sources, onResync } = setup();
  stream.start();
  sources[0].ready();
  sources[0].dispatchEvent(new Event("resync"));
  expect(onResync).toHaveBeenCalledTimes(2);
});

it("ซ่อนแท็บแล้วปิด กลับมาแล้วเปิดใหม่และโหลดข้อมูลใหม่", () => {
  const { stream, sources, onResync, setHidden } = setup();
  stream.start();
  sources[0].ready();
  setHidden(true);
  expect(sources[0].close).toHaveBeenCalled();
  vi.advanceTimersByTime(300_000);
  expect(sources).toHaveLength(1);
  setHidden(false);
  expect(sources).toHaveLength(2);
  sources[1].ready();
  expect(onResync).toHaveBeenCalledTimes(2);
});

it("ออกจากหน้าแล้วปิด และไม่เปิดใหม่ไม่ว่าจะเกิดอะไรขึ้น", () => {
  const { stream, sources, onEvent, setHidden } = setup();
  stream.start();
  sources[0].fail(2);
  stream.stop();
  setHidden(true);
  setHidden(false);
  stream.reconnect();
  sources[0].send('{"orderId":"A","status":"PAID","seq":2,"at":"2026-11-06T08:42:00Z"}');
  vi.advanceTimersByTime(300_000);
  expect(sources).toHaveLength(1);
  expect(onEvent).not.toHaveBeenCalled();
});

it("server ไม่รับ ให้ถาม API แล้วต่อใหม่โดยเว้นช่วงนานขึ้น", () => {
  const { stream, sources, onRejected } = setup();
  stream.start();
  sources[0].fail(2);
  expect(onRejected).toHaveBeenCalledTimes(1);
  vi.advanceTimersByTime(2_000);
  expect(sources).toHaveLength(2);
  sources[1].fail(2);
  vi.advanceTimersByTime(3_900);
  expect(sources).toHaveLength(2);
  vi.advanceTimersByTime(200);
  expect(sources).toHaveLength(3);
});

it("การเชื่อมต่อที่ค้างเงียบถูกแทนที่", () => {
  const { stream, sources } = setup();
  stream.start();
  sources[0].ready();
  vi.advanceTimersByTime(90_000);
  expect(sources[0].close).toHaveBeenCalled();
  expect(sources).toHaveLength(2);
});

it("ข้าม event ที่อ่านไม่ได้", () => {
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  const { stream, sources, onEvent } = setup();
  stream.start();
  sources[0].send("not json");
  sources[0].send('{"orderId":"A","status":"HACKED","seq":1,"at":"2026-11-06T08:42:00Z"}');
  sources[0].send('{"orderId":"A","status":"PAID","seq":2,"at":"2026-11-06T08:42:00Z"}');
  expect(onEvent).toHaveBeenCalledTimes(1);
  expect(warn).toHaveBeenCalledTimes(2);
});
