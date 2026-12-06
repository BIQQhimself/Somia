import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

type GlobalKey = typeof globalThis & { __somniaEncKey?: Buffer };

function encryptionKey() {
  const globalRef = globalThis as GlobalKey;
  if (globalRef.__somniaEncKey) return globalRef.__somniaEncKey;

  if (process.env.TOKEN_ENCRYPTION_KEY) {
    globalRef.__somniaEncKey = crypto
      .createHash("sha256")
      .update(process.env.TOKEN_ENCRYPTION_KEY)
      .digest();
    return globalRef.__somniaEncKey;
  }

  const dir = path.join(process.cwd(), ".data");
  const file = path.join(dir, "enc.key");
  fs.mkdirSync(dir, { recursive: true });
  if (!fs.existsSync(file)) {
    fs.writeFileSync(file, crypto.randomBytes(32).toString("hex"), { mode: 0o600 });
  }
  globalRef.__somniaEncKey = Buffer.from(fs.readFileSync(file, "utf8").trim(), "hex");
  return globalRef.__somniaEncKey;
}

export function encryptSecret(plaintext: string) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", encryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v1.${iv.toString("base64url")}.${tag.toString("base64url")}.${encrypted.toString("base64url")}`;
}

export function decryptSecret(payload: string) {
  const [version, ivB64, tagB64, dataB64] = payload.split(".");
  if (version !== "v1" || !ivB64 || !tagB64 || !dataB64) {
    throw new Error("Malformed secret");
  }
  const decipher = crypto.createDecipheriv(
    "aes-256-gcm",
    encryptionKey(),
    Buffer.from(ivB64, "base64url")
  );
  decipher.setAuthTag(Buffer.from(tagB64, "base64url"));
  return Buffer.concat([
    decipher.update(Buffer.from(dataB64, "base64url")),
    decipher.final(),
  ]).toString("utf8");
}

export function hashToken(token: string) {
  return crypto.createHash("sha256").update(token).digest("hex");
}

export function signShareToken(tradeId: string) {
  const signature = crypto
    .createHmac("sha256", encryptionKey())
    .update(`trade-share:${tradeId}`)
    .digest("base64url")
    .slice(0, 24);
  return `${tradeId}.${signature}`;
}

export function verifyShareToken(token: string) {
  const separator = token.lastIndexOf(".");
  if (separator <= 0 || separator === token.length - 1) return null;
  const tradeId = token.slice(0, separator);
  const provided = token.slice(separator + 1);
  if (!tradeId.startsWith("tr_") || provided.length !== 24) return null;
  const expected = signShareToken(tradeId).slice(tradeId.length + 1);
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  return tradeId;
}
