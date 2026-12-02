import { currentUser } from "@/lib/auth";
import { SUPPORTED_SYMBOLS, marketFeed } from "@/lib/market";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const encoder = new TextEncoder();

export async function GET(request: Request) {
  const user = await currentUser();
  if (!user) return new Response("Unauthorized", { status: 401 });

  const symbol = new URL(request.url).searchParams.get("symbol") ?? "R_100";
  if (!SUPPORTED_SYMBOLS.includes(symbol)) {
    return new Response("Unknown symbol", { status: 400 });
  }

  const feed = marketFeed();
  let closed = false;
  let cleanup = () => {};

  const stream = new ReadableStream({
    start(controller) {
      const send = (event: string, data: unknown) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
        } catch {
          closed = true;
        }
      };

      send("snapshot", {
        symbol,
        source: feed.status().source,
        ticks: feed.snapshot(symbol, 360),
      });

      const unsubscribe = feed.subscribe(symbol, (tick) => send("tick", tick));
      const statusTimer = setInterval(() => send("status", feed.status()), 5000);
      const heartbeat = setInterval(() => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(": ping\n\n"));
        } catch {
          closed = true;
        }
      }, 15000);

      cleanup = () => {
        if (closed) return;
        closed = true;
        clearInterval(statusTimer);
        clearInterval(heartbeat);
        unsubscribe();
        try {
          controller.close();
        } catch {
          /* noop */
        }
      };

      request.signal.addEventListener("abort", cleanup);
    },
    cancel() {
      cleanup();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
