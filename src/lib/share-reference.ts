export function shareCodeFromReference(reference: string) {
  return reference
    .replace(/^SOM-/i, "")
    .replace(/[^a-z0-9]/gi, "")
    .slice(0, 8)
    .toUpperCase();
}

export function shareReference(token: string) {
  const code = shareCodeFromReference(token.replace(/^tr_/, ""));
  return `SOM-${code || "TRADE"}`;
}

export function shortSharePath(reference: string) {
  return `/s/${shareCodeFromReference(reference)}`;
}
