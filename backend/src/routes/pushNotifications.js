import { Router } from "express";
const router = Router();

router.get("/config", (_req, res) => res.json({ data: { enabled: Boolean(process.env.FIREBASE_SERVICE_ACCOUNT_JSON && process.env.FIREBASE_WEB_VAPID_KEY) } }));

router.post("/register", async (req, res, next) => {
  try {
    const token = req.body?.token;
    if (typeof token !== "string" || token.length < 50 || token.length > 4096) return res.status(400).json({ error: { message: "Invalid Firebase device token." } });
    const { error } = await req.supabaseAdmin.from("fcm_device_tokens").upsert({ user_id: req.userId, token, platform: "web", updated_at: new Date().toISOString() }, { onConflict: "token" });
    if (error) throw error;
    // If token was previously owned by a different account, transfer only after
    // authenticated registration; this handles shared-browser account changes.
    const { error: ownerError } = await req.supabaseAdmin.from("fcm_device_tokens").update({ user_id: req.userId, updated_at: new Date().toISOString() }).eq("token", token);
    if (ownerError) throw ownerError;
    res.status(201).json({ data: { registered: true } });
  } catch (err) { next(err); }
});

router.delete("/register", async (req, res, next) => {
  try {
    const token = req.body?.token;
    let query = req.supabaseAdmin.from("fcm_device_tokens").delete().eq("user_id", req.userId);
    if (typeof token === "string" && token.length) query = query.eq("token", token);
    const { error } = await query;
    if (error) throw error;
    res.json({ data: { removed: true } });
  } catch (err) { next(err); }
});

export default router;
