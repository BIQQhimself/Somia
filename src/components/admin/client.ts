export async function adminFetch<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    cache: "no-store",
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });
  const payload = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  if (!response.ok) {
    const error = new Error(
      (payload.message as string) || (payload.error as string) || "Request failed"
    );
    (error as Error & { status?: number }).status = response.status;
    throw error;
  }
  return payload as T;
}

export function errorText(error: unknown) {
  return error instanceof Error ? error.message : "Request failed";
}
