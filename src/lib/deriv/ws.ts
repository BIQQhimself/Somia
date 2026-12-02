import { logDerivEvent } from "./logging";
import type { DerivWebSocketMessage } from "./types";

export type SocketLike = {
  readyState: number;
  send(data: string): void;
  close(): void;
  addEventListener(type: string, listener: (event: { data?: unknown; code?: number; reason?: string }) => void): void;
};

export type DerivConnectionState =
  | "idle"
  | "connecting"
  | "connected"
  | "reconnecting"
  | "reconnect_required"
  | "closed";

export type DerivConnectionSnapshot = {
  accountId: string;
  state: DerivConnectionState;
  attempts: number;
  lastMessageAt: number | null;
  lastError: string | null;
};

type PendingRequest = {
  resolve: (value: DerivWebSocketMessage) => void;
  reject: (error: Error) => void;
  timer: ReturnType<typeof setTimeout>;
};

type Subscription = {
  handler: (message: DerivWebSocketMessage) => void;
};

export class DerivSocketError extends Error {
  code: string;
  safeMessage: string;
  constructor(code: string, safeMessage: string) {
    super(safeMessage);
    this.code = code;
    this.safeMessage = safeMessage;
    this.name = "DerivSocketError";
  }
}

export class DerivConnection {
  readonly accountId: string;
  private readonly getOtp: () => Promise<string>;
  private readonly createSocket: (url: string) => SocketLike;
  private readonly pingIntervalMs: number;
  private readonly requestTimeoutMs: number;
  private readonly maxBackoffMs: number;
  private readonly backoffBaseMs: number;
  private socket: SocketLike | null = null;
  private connectPromise: Promise<void> | null = null;
  private pending = new Map<number, PendingRequest>();
  private subscriptions = new Map<string, Subscription>();
  private reqId = 1;
  private attempts = 0;
  private state: DerivConnectionState = "idle";
  private manualClose = false;
  private heartbeat: ReturnType<typeof setInterval> | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private lastMessageAt: number | null = null;
  private lastError: string | null = null;

  constructor(input: {
    accountId: string;
    getOtp: () => Promise<string>;
    createSocket?: (url: string) => SocketLike;
    pingIntervalMs?: number;
    requestTimeoutMs?: number;
    maxBackoffMs?: number;
    backoffBaseMs?: number;
  }) {
    this.accountId = input.accountId;
    this.getOtp = input.getOtp;
    this.createSocket = input.createSocket ?? ((url) => new WebSocket(url) as unknown as SocketLike);
    this.pingIntervalMs = input.pingIntervalMs ?? 30_000;
    this.requestTimeoutMs = input.requestTimeoutMs ?? 12_000;
    this.maxBackoffMs = input.maxBackoffMs ?? 30_000;
    this.backoffBaseMs = input.backoffBaseMs ?? 500;
  }

  snapshot(): DerivConnectionSnapshot {
    return {
      accountId: this.accountId,
      state: this.state,
      attempts: this.attempts,
      lastMessageAt: this.lastMessageAt,
      lastError: this.lastError,
    };
  }

  async connect(): Promise<void> {
    if (this.state === "connected" && this.socket?.readyState === 1) return;
    if (this.connectPromise) return this.connectPromise;
    this.manualClose = false;
    this.connectPromise = this.open().finally(() => {
      this.connectPromise = null;
    });
    return this.connectPromise;
  }

  private async open() {
    this.state = this.attempts > 0 ? "reconnecting" : "connecting";
    let otpUrl: string;
    try {
      otpUrl = await this.getOtp();
    } catch (error) {
      this.lastError = safeSocketError(error);
      if (error instanceof Error && "code" in error && error.code === "deriv_reconnect_required") {
        this.state = "reconnect_required";
        throw error;
      }
      this.scheduleReconnect();
      throw new DerivSocketError("deriv_otp_failed", "Deriv didn't issue a trading connection. Retrying shortly.");
    }

    const socket = this.createSocket(otpUrl);
    this.socket = socket;

    await new Promise<void>((resolve, reject) => {
      let settled = false;
      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        this.lastError = "Deriv's trading connection timed out.";
        try {
          socket.close();
        } catch {
          /* noop */
        }
        reject(new DerivSocketError("deriv_ws_timeout", "Deriv's trading connection timed out. Retrying shortly."));
      }, this.requestTimeoutMs);

      socket.addEventListener("open", () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        this.state = "connected";
        this.attempts = 0;
        this.lastError = null;
        this.lastMessageAt = Date.now();
        this.startHeartbeat();
        logDerivEvent("info", "ws_connected", { accountId: this.accountId });
        resolve();
      });

      socket.addEventListener("message", (event) => this.onMessage(event.data));

      socket.addEventListener("error", () => {
        this.lastError = "Deriv's trading connection reported an error.";
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          reject(new DerivSocketError("deriv_ws_error", "Couldn't open Deriv's trading connection."));
        }
      });

      socket.addEventListener("close", () => {
        this.onClose();
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          reject(new DerivSocketError("deriv_ws_closed", "Deriv closed the trading connection."));
        }
      });
    });
  }

  private startHeartbeat() {
    this.stopHeartbeat();
    this.heartbeat = setInterval(() => {
      if (this.socket?.readyState !== 1) return;
      try {
        this.socket.send(JSON.stringify({ ping: 1, req_id: this.nextReqId() }));
      } catch {
        this.lastError = "Heartbeat failed.";
        this.socket?.close();
      }
    }, this.pingIntervalMs);
    (this.heartbeat as ReturnType<typeof setInterval> & { unref?: () => void }).unref?.();
  }

  private stopHeartbeat() {
    if (this.heartbeat) clearInterval(this.heartbeat);
    this.heartbeat = null;
  }

  private onMessage(raw: unknown) {
    this.lastMessageAt = Date.now();
    let message: DerivWebSocketMessage;
    try {
      message = JSON.parse(String(raw)) as DerivWebSocketMessage;
    } catch {
      return;
    }
    if (message.req_id) {
      const pending = this.pending.get(message.req_id);
      if (pending) {
        clearTimeout(pending.timer);
        this.pending.delete(message.req_id);
        if (message.error) {
          pending.reject(
            new DerivSocketError(message.error.code || "deriv_ws_error", safeDerivMessage(message.error.code))
          );
        } else {
          pending.resolve(message);
        }
      }
    }
    const subId = message.subscription?.id;
    if (subId && this.subscriptions.has(subId)) {
      this.subscriptions.get(subId)?.handler(message);
    }
  }

  private onClose() {
    this.stopHeartbeat();
    this.socket = null;
    for (const [id, pending] of this.pending) {
      clearTimeout(pending.timer);
      pending.reject(new DerivSocketError("deriv_ws_closed", "Deriv's trading connection closed."));
      this.pending.delete(id);
    }
    this.subscriptions.clear();
    if (this.manualClose) {
      this.state = "closed";
      return;
    }
    if (this.state !== "reconnect_required") {
      this.state = "reconnecting";
      logDerivEvent("warn", "ws_closed", { accountId: this.accountId, attempts: this.attempts });
      this.scheduleReconnect();
    }
  }

  private scheduleReconnect() {
    if (this.manualClose || this.reconnectTimer) return;
    const delay = Math.min(
      this.maxBackoffMs,
      this.backoffBaseMs * 2 ** this.attempts + Math.floor(Math.random() * 250)
    );
    this.attempts += 1;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      void this.connect().catch(() => undefined);
    }, delay);
    (this.reconnectTimer as ReturnType<typeof setTimeout> & { unref?: () => void }).unref?.();
  }

  private nextReqId() {
    const id = this.reqId;
    this.reqId += 1;
    return id;
  }

  async request<T extends DerivWebSocketMessage = DerivWebSocketMessage>(
    payload: Record<string, unknown>,
    timeoutMs = this.requestTimeoutMs
  ): Promise<T> {
    await this.connect();
    const socket = this.socket;
    if (!socket || socket.readyState !== 1) {
      throw new DerivSocketError("deriv_not_connected", "Deriv's trading connection is not ready.");
    }
    const reqId = this.nextReqId();
    return new Promise<T>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(reqId);
        reject(new DerivSocketError("deriv_request_timeout", "Deriv did not respond in time."));
      }, timeoutMs);
      this.pending.set(reqId, {
        resolve: (message) => resolve(message as T),
        reject,
        timer,
      });
      try {
        socket.send(JSON.stringify({ ...payload, req_id: reqId }));
      } catch {
        clearTimeout(timer);
        this.pending.delete(reqId);
        reject(new DerivSocketError("deriv_send_failed", "Couldn't send the request to Deriv."));
      }
    });
  }

  async subscribe(
    payload: Record<string, unknown>,
    handler: (message: DerivWebSocketMessage) => void
  ): Promise<{ id: string | null; forget: () => Promise<void> }> {
    const response = await this.request({ ...payload, subscribe: 1 });
    const id = response.subscription?.id ?? null;
    if (id) this.subscriptions.set(id, { handler });
    return {
      id,
      forget: async () => {
        if (!id) return;
        this.subscriptions.delete(id);
        try {
          await this.request({ forget: id });
        } catch {
          /* connection may already be gone */
        }
      },
    };
  }

  close() {
    this.manualClose = true;
    this.stopHeartbeat();
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    this.reconnectTimer = null;
    for (const [id, pending] of this.pending) {
      clearTimeout(pending.timer);
      pending.reject(new DerivSocketError("deriv_ws_closed", "Deriv's trading connection closed."));
      this.pending.delete(id);
    }
    this.subscriptions.clear();
    try {
      this.socket?.close();
    } catch {
      /* noop */
    }
    this.socket = null;
    this.state = "closed";
  }
}

function safeDerivMessage(code?: string) {
  if (code === "AuthorizationRequired" || code === "InvalidToken") {
    return "Your Deriv session expired. Reconnect to continue.";
  }
  if (code === "RateLimit") return "Deriv is rate limiting requests. Trying again shortly.";
  if (code === "ContractBuyValidationError") return "Deriv rejected the trade setup. The bot will try again.";
  return "Deriv returned an error for that request.";
}

function safeSocketError(error: unknown) {
  if (error instanceof DerivSocketError) return error.safeMessage;
  return "Deriv's trading connection failed.";
}

export class DerivConnectionManager {
  private connections = new Map<string, DerivConnection>();
  private createSocket?: (url: string) => SocketLike;

  constructor(options: { createSocket?: (url: string) => SocketLike } = {}) {
    this.createSocket = options.createSocket;
  }

  get(input: { userId: string; accountId: string; getOtp: () => Promise<string> }) {
    const key = `${input.userId}:${input.accountId}`;
    let connection = this.connections.get(key);
    if (!connection) {
      connection = new DerivConnection({
        accountId: input.accountId,
        getOtp: input.getOtp,
        createSocket: this.createSocket,
      });
      this.connections.set(key, connection);
    }
    return connection;
  }

  peek(userId: string, accountId: string) {
    return this.connections.get(`${userId}:${accountId}`) ?? null;
  }

  close(userId: string, accountId: string) {
    const key = `${userId}:${accountId}`;
    this.connections.get(key)?.close();
    this.connections.delete(key);
  }

  closeAll() {
    for (const connection of this.connections.values()) connection.close();
    this.connections.clear();
  }
}

type GlobalManager = typeof globalThis & { __somniaDerivManager?: DerivConnectionManager };
export function derivConnectionManager() {
  const globalRef = globalThis as GlobalManager;
  if (!globalRef.__somniaDerivManager) {
    globalRef.__somniaDerivManager = new DerivConnectionManager();
  }
  return globalRef.__somniaDerivManager;
}
