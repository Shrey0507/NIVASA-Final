import { useEffect, useState } from "react";
import { BellRing, BellOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { apiRequest } from "@/lib/apiClient";
import { getMessagingIfSupported, isFirebaseConfigured } from "@/lib/firebase";
import { getToken, deleteToken } from "firebase/messaging";

export function PushNotificationSettings() {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [enabled, setEnabled] = useState(typeof Notification !== "undefined" && Notification.permission === "granted");
  useEffect(() => { if (typeof Notification !== "undefined") setEnabled(Notification.permission === "granted"); }, []);

  async function enable() {
    setBusy(true); setMessage("");
    try {
      if (!isFirebaseConfigured) throw new Error("Firebase web configuration is not set in the frontend environment.");
      if (!("Notification" in window) || !("serviceWorker" in navigator)) throw new Error("This browser does not support web push notifications.");
      const permission = await Notification.requestPermission();
      if (permission !== "granted") throw new Error("Notification permission was not granted.");
      const messaging = await getMessagingIfSupported();
      if (!messaging) throw new Error("Firebase messaging is unsupported in this browser.");
      const registration = await navigator.serviceWorker.register("/firebase-messaging-sw.js");
      const vapidKey = import.meta.env.VITE_FIREBASE_WEB_VAPID_KEY;
      if (!vapidKey) throw new Error("Firebase Web Push (VAPID) key is missing.");
      const token = await getToken(messaging, { vapidKey, serviceWorkerRegistration: registration });
      if (!token) throw new Error("Firebase did not issue a device token.");
      await apiRequest("/push/register", { method: "POST", body: JSON.stringify({ token }) });
      setEnabled(true); setMessage("Push notifications enabled on this device.");
    } catch (error) { setMessage(error.message || "Could not enable notifications."); }
    finally { setBusy(false); }
  }

  async function disable() {
    setBusy(true); setMessage("");
    try {
      const messaging = await getMessagingIfSupported();
      if (messaging) {
        const token = await getToken(messaging, { vapidKey: import.meta.env.VITE_FIREBASE_WEB_VAPID_KEY || "" }).catch(() => null);
        if (token) await apiRequest("/push/register", { method: "DELETE", body: JSON.stringify({ token }) });
        await deleteToken(messaging).catch(() => {});
      } else await apiRequest("/push/register", { method: "DELETE", body: JSON.stringify({}) });
      setEnabled(false); setMessage("Push notifications disabled for this account/device.");
    } catch (error) { setMessage(error.message || "Could not disable notifications."); }
    finally { setBusy(false); }
  }

  return <section className="rounded-xl border bg-card p-4 sm:p-5"><div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"><div className="flex gap-3"><div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">{enabled ? <BellRing className="size-5" /> : <BellOff className="size-5" />}</div><div><h3 className="font-semibold">Browser push notifications</h3><p className="text-sm text-muted-foreground">Receive NIVASA grievance updates on this device. You can turn them off any time.</p></div></div><Button disabled={busy || !isFirebaseConfigured} onClick={enabled ? disable : enable}>{busy ? "Working…" : enabled ? "Disable notifications" : "Enable notifications"}</Button></div>{!isFirebaseConfigured && <p className="mt-3 text-xs text-muted-foreground">Firebase frontend environment settings are required before opt-in can be enabled.</p>}{message && <p role="status" className="mt-3 text-sm text-muted-foreground">{message}</p>}</section>;
}
