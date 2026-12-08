import { getToken, deleteToken, onMessage } from "firebase/messaging";
import supabase from "@/lib/supabase";
import { getMessagingIfSupported, isFirebaseConfigured } from "@/lib/firebase";

const VAPID_KEY = import.meta.env.VITE_FIREBASE_VAPID_KEY;

export async function enablePushNotifications() {
  if (!isFirebaseConfigured || !VAPID_KEY) throw new Error("Firebase web config and VAPID public key must be configured.");
  if (!("Notification" in window) || !("serviceWorker" in navigator)) throw new Error("Push notifications are not supported in this browser.");
  const permission = await Notification.requestPermission();
  if (permission !== "granted") throw new Error("Notification permission was not granted.");

  const registration = await navigator.serviceWorker.register("/firebase-messaging-sw.js");
  const messaging = await getMessagingIfSupported();
  if (!messaging) throw new Error("Firebase messaging is not supported in this browser.");
  const token = await getToken(messaging, { vapidKey: VAPID_KEY, serviceWorkerRegistration: registration });
  if (!token) throw new Error("Firebase did not return a device token.");

  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.access_token) throw new Error("Sign in before enabling notifications.");
  const response = await fetch(`${(import.meta.env.VITE_API_URL || "http://localhost:5000/api").replace(/\/$/, "")}/push/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${session.access_token}` },
    body: JSON.stringify({ token, platform: "web" }),
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload?.error?.message || "Unable to register this device.");
  const unsubscribeForeground = await listenForForegroundPush((message) => {
    const title = message.notification?.title || "NIVASA update";
    const body = message.notification?.body || "You have a new hostel update.";
    new Notification(title, { body, icon: "/favicon.svg", data: message.data || {} });
  });
  // Keep the callback alive for this page; callers can use this helper separately if desired.
  void unsubscribeForeground;
  return { token, registration };
}

export async function disablePushNotifications() {
  const messaging = await getMessagingIfSupported();
  if (!messaging) return;
  const registration = await navigator.serviceWorker.getRegistration("/firebase-messaging-sw.js");
  const token = await getToken(messaging, { vapidKey: VAPID_KEY, serviceWorkerRegistration: registration }).catch(() => null);
  if (token) {
    const { data: { session } } = await supabase.auth.getSession();
    if (session?.access_token) await fetch(`${(import.meta.env.VITE_API_URL || "http://localhost:5000/api").replace(/\/$/, "")}/push/register`, {
      method: "DELETE", headers: { "Content-Type": "application/json", Authorization: `Bearer ${session.access_token}` }, body: JSON.stringify({ token }),
    });
  }
  if (messaging && token) await deleteToken(messaging).catch(() => {});
  await navigator.serviceWorker.getRegistration("/firebase-messaging-sw.js").then((r) => r?.unregister());
}

export async function listenForForegroundPush(callback) {
  const messaging = await getMessagingIfSupported();
  if (!messaging) return () => {};
  return onMessage(messaging, callback);
}
