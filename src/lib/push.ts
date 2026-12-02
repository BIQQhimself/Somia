import "server-only";
import * as webpush from "web-push";
import {
  getMeta,
  listPushSubscriptions,
  removePushSubscription,
  setMeta,
} from "./db";

type Vapid = { publicKey: string; privateKey: string };
type GlobalVapid = typeof globalThis & { __somniaVapid?: Vapid };

function vapidKeys(): Vapid {
  const globalRef = globalThis as GlobalVapid;
  if (globalRef.__somniaVapid) return globalRef.__somniaVapid;

  const publicKey = process.env.VAPID_PUBLIC_KEY || getMeta("vapid_public");
  const privateKey = process.env.VAPID_PRIVATE_KEY || getMeta("vapid_private");

  if (publicKey && privateKey) {
    globalRef.__somniaVapid = { publicKey, privateKey };
    return globalRef.__somniaVapid;
  }

  const generated = webpush.generateVAPIDKeys();
  setMeta("vapid_public", generated.publicKey);
  setMeta("vapid_private", generated.privateKey);
  globalRef.__somniaVapid = generated;
  return generated;
}

export function getVapidPublicKey() {
  return vapidKeys().publicKey;
}

export async function sendPushToUser(
  userId: string,
  payload: { title: string; body: string; url?: string; tag?: string }
) {
  try {
    const keys = vapidKeys();
    webpush.setVapidDetails(
      process.env.VAPID_SUBJECT || "mailto:hello@somnia.app",
      keys.publicKey,
      keys.privateKey
    );
    const subscriptions = listPushSubscriptions(userId);
    await Promise.allSettled(
      subscriptions.map(async (subscription) => {
        try {
          await webpush.sendNotification(
            {
              endpoint: subscription.endpoint,
              keys: { p256dh: subscription.p256dh, auth: subscription.auth },
            },
            JSON.stringify({
              title: payload.title,
              body: payload.body,
              url: payload.url || "/app",
              tag: payload.tag || "somnia",
            })
          );
        } catch (error) {
          const status = (error as { statusCode?: number }).statusCode;
          if (status === 404 || status === 410) {
            removePushSubscription(subscription.endpoint);
          }
        }
      })
    );
  } catch {
    /* push is best-effort */
  }
}
