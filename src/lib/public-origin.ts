import { headers } from "next/headers";

function configuredOrigin() {
  return process.env.SOMNIA_PUBLIC_ORIGIN?.trim().replace(/\/$/, "");
}

function originFromHost(host: string, proto: string) {
  return `${proto}://${host}`;
}

export function publicOrigin(request: Request) {
  const configured = configuredOrigin();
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
    return originFromHost(host, proto);
  }

  return new URL(request.url).origin;
}

export async function requestPublicOrigin() {
  const configured = configuredOrigin();
  if (configured) return configured;

  const requestHeaders = await headers();
  const host =
    requestHeaders.get("x-forwarded-host")?.split(",")[0]?.trim() ||
    requestHeaders.get("host")?.split(",")[0]?.trim();
  if (host) {
    const proto =
      requestHeaders.get("x-forwarded-proto")?.split(",")[0]?.trim() ||
      (host.startsWith("localhost") || host.startsWith("127.") || host.startsWith("0.0.0.0")
        ? "http"
        : "https");
    return originFromHost(host, proto);
  }

  return "https://somnia.app";
}
