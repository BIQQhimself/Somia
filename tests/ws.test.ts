import assert from "node:assert/strict";
import test from "node:test";
import { DerivConnection, type SocketLike } from "../src/lib/deriv/ws";

class FakeSocket implements SocketLike {
  readyState = 0;
  sent: Array<Record<string, unknown>> = [];
  private listeners = new Map<string, Array<(event: { data?: unknown }) => void>>();
  constructor(public url: string) {}

  addEventListener(type: string, listener: (event: { data?: unknown }) => void) {
    this.listeners.set(type, [...(this.listeners.get(type) ?? []), listener]);
  }

  send(data: string) {
    this.sent.push(JSON.parse(data) as Record<string, unknown>);
  }

  close() {
    this.readyState = 3;
    this.emit("close", {});
  }

  open() {
    this.readyState = 1;
    this.emit("open", {});
  }

  receive(message: unknown) {
    this.emit("message", { data: JSON.stringify(message) });
  }

  private emit(type: string, event: { data?: unknown }) {
    for (const listener of this.listeners.get(type) ?? []) listener(event);
  }
}

function waitFor(predicate: () => boolean, timeoutMs = 1500) {
  return new Promise<void>((resolve, reject) => {
    const started = Date.now();
    const timer = setInterval(() => {
      if (predicate()) {
        clearInterval(timer);
        resolve();
      } else if (Date.now() - started > timeoutMs) {
        clearInterval(timer);
        reject(new Error("timed out"));
      }
    }, 5);
  });
}

test("requests are correlated by req_id and subscriptions dispatch by id", async () => {
  const sockets: FakeSocket[] = [];
  let otpCount = 0;
  const connection = new DerivConnection({
    accountId: "VRTC123",
    getOtp: async () => `wss://api.test/ws?otp=${++otpCount}`,
    createSocket: (url) => {
      const socket = new FakeSocket(url);
      sockets.push(socket);
      return socket;
    },
    requestTimeoutMs: 500,
    pingIntervalMs: 10_000,
  });

  const request = connection.request({ balance: 1 });
  await waitFor(() => sockets.length === 1);
  sockets[0].open();
  await waitFor(() => sockets[0].sent.length === 1);
  const reqId = sockets[0].sent[0].req_id as number;
  sockets[0].receive({ req_id: reqId, msg_type: "balance", balance: { balance: 42 } });
  const response = await request;
  assert.equal((response.balance as { balance: number }).balance, 42);

  const subscription = connection.subscribe({ ticks: "R_100" }, (message) => {
    assert.equal((message.tick as { quote: number }).quote, 100.5);
  });
  await waitFor(() => sockets[0].sent.length === 2);
  const subReq = sockets[0].sent[1].req_id as number;
  sockets[0].receive({
    req_id: subReq,
    msg_type: "tick",
    subscription: { id: "sub-1" },
    tick: { quote: 100.1 },
  });
  await subscription;
  sockets[0].receive({ msg_type: "tick", subscription: { id: "sub-1" }, tick: { quote: 100.5 } });
  connection.close();
});

test("a dropped socket requests a fresh OTP before reconnecting", async () => {
  const sockets: FakeSocket[] = [];
  let otpCount = 0;
  const connection = new DerivConnection({
    accountId: "VRTC123",
    getOtp: async () => `wss://api.test/ws?otp=${++otpCount}`,
    createSocket: (url) => {
      const socket = new FakeSocket(url);
      sockets.push(socket);
      return socket;
    },
    requestTimeoutMs: 500,
    pingIntervalMs: 10_000,
    backoffBaseMs: 10,
    maxBackoffMs: 20,
  });
  const first = connection.connect();
  await waitFor(() => sockets.length === 1);
  sockets[0].open();
  await first;
  sockets[0].close();
  await waitFor(() => sockets.length === 2);
  assert.equal(otpCount, 2);
  sockets[1].open();
  await waitFor(() => connection.snapshot().state === "connected");
  assert.equal(connection.snapshot().attempts, 0);
  connection.close();
});
