export function publicOrigin(request: Request) {
  const configured = process.env.SOMNIA_PUBLIC_ORIGIN?.trim().replace(/\/$/, "");
  if (configured) return configured;

  const host =
    request.headers.get("x-forwarded-host")?.split(",")[0]?.trim() ||
    request.headers.get("host")?.split(",")[0]?.trim();
  if (host) {
    const proto =
      request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim() ||
      (host.startsWith("localhost") || host.startsWith("127.") || host.startsWith("0.0.0.0")
        ? "http"
        : "https");
    return `${proto}://${host}`;
  }

  return new URL(request.url).origin;
}
