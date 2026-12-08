import { cert, getApps, initializeApp } from "firebase-admin/app";
import { getMessaging } from "firebase-admin/messaging";

let messaging;
export function getFirebaseAdminMessaging() {
  if (messaging) return messaging;
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  if (!raw) return null;
  let serviceAccount;
  try { serviceAccount = JSON.parse(raw); } catch { throw new Error("FIREBASE_SERVICE_ACCOUNT_JSON must contain valid JSON."); }
  if (serviceAccount.private_key) serviceAccount.private_key = serviceAccount.private_key.replace(/\\n/g, "\n");
  const app = getApps().find((item) => item.name === "nivasa-fcm") || initializeApp({ credential: cert(serviceAccount) }, "nivasa-fcm");
  messaging = getMessaging(app);
  return messaging;
}

export async function sendPushToUser(supabaseAdmin, userId, notification, data = {}) {
  const fcm = getFirebaseAdminMessaging();
  if (!fcm) return { sent: 0, configured: false };
  const { data: rows, error } = await supabaseAdmin.from("fcm_device_tokens").select("id,token").eq("user_id", userId);
  if (error) throw error;
  let sent = 0;
  const staleIds = [];
  for (const row of rows || []) {
    try {
      await fcm.send({ token: row.token, notification, data: Object.fromEntries(Object.entries(data).map(([k,v]) => [k, String(v)])), webpush: { fcmOptions: { link: data.url || "/student/grievances" } } });
      sent += 1;
    } catch (err) {
      if (["messaging/registration-token-not-registered", "messaging/invalid-registration-token"].includes(err.code)) staleIds.push(row.id);
      else console.error("[FCM_SEND]", err.code || err.message);
    }
  }
  if (staleIds.length) await supabaseAdmin.from("fcm_device_tokens").delete().in("id", staleIds);
  return { sent, configured: true };
}
