export function shareReference(token: string) {
  const code = token
    .replace(/^tr_/, "")
    .replace(/[^a-z0-9]/gi, "")
    .slice(0, 8)
    .toUpperCase();
  return `SOM-${code || "TRADE"}`;
}
