import { Router } from "express";
import { getFirebaseAdminMessaging } from "../lib/firebaseAdmin.js";
const router = Router();

router.get("/config", (_req, res) => res.json({ data: { enabled: Boolean(process.env.FIREBASE_SERVICE_ACCOUNT_JSON && process.env.VITE_FIREBASE_PROJECT_ID && process.env.VITE_FIREBASE_VAPID_KEY) } }));

router.post("/register", async (req, res, next) => {
  try {
    const token = req.body?.token;
    if (typeof token !== "string" || token.length < 50 || token.length > 4096) return res.status(400).json({ error: { message: "Invalid Firebase device token." } });
    const { error } = await req.supabaseAdmin.from("fcm_device_tokens").upsert({ user_id: req.userId, token, platform: "web", updated_at: new Date().toISOString() }, { onConflict: "token" });
    if (error) throw error;
    res.status(201).json({ data: { registered: true } });
  } catch (err) { next(err); }
});

router.delete("/register", async (req, res, next) => {
  try {
    const token = req.body?.token;
    if (typeof token !== "string" || !token.length) return res.status(400).json({ error: { message: "Token is required." } });
    const { error } = await req.supabaseAdmin.from("fcm_device_tokens").delete().eq("user_id", req.userId).eq("token", token);
    if (error) throw error;
    res.json({ data: { removed: true } });
  } catch (err) { next(err); }
});

router.post("/test", async (req, res, next) => {
  try {
    const fcm = getFirebaseAdminMessaging();
    if (!fcm) return res.status(503).json({ error: { message: "Firebase Admin credentials are not configured on the server." } });
    const { data: rows, error } = await req.supabaseAdmin.from("fcm_device_tokens").select("token").eq("user_id", req.userId);
    if (error) throw error;
    if (!rows?.length) return res.status(404).json({ error: { message: "No push devices are registered for this account." } });
    const results = await Promise.all(rows.map(async ({ token }) => {
      try { await fcm.send({ token, notification: { title: "NIVASA push test", body: "Push notifications are connected on this device." }, data: { url: "/student/grievances" } }); return true; }
      catch (e) { if (["messaging/registration-token-not-registered","messaging/invalid-registration-token"].includes(e.code)) await req.supabaseAdmin.from("fcm_device_tokens").delete().eq("token", token); return false; }
    }));
    res.json({ data: { sent: results.filter(Boolean).length, total: results.length } });
  } catch (err) { next(err); }
});
export default router;
