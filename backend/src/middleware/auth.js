/**
 * Auth middleware — verifies the caller's JWT using @supabase/server core.
 *
 * On success it attaches:
 *   req.auth       — the full AuthResult (authMode, token, userClaims, jwtClaims, keyName)
 *   req.userId     — shortcut to the user's UUID (jwtClaims.sub)
 *   req.supabase   — RLS-scoped Supabase client for the caller
 *   req.supabaseAdmin — admin client (bypasses RLS)
 */
import { verifyAuth } from "@supabase/server/core";
import { getUserClient, getAdminClient } from "../lib/supabase.js";
import { extractRole, ADMIN_ROLES } from "./authorize.js";

export async function authMiddleware(req, res, next) {
  try {
    // Build a minimal Web Request from the Express req so verifyAuth can read headers
    const headers = new Headers();
    for (const [key, value] of Object.entries(req.headers)) {
      if (value) headers.set(key, Array.isArray(value) ? value[0] : value);
    }

    const webRequest = new Request(
      `${req.protocol}://${req.get("host")}${req.originalUrl}`,
      { method: req.method, headers }
    );

    const { data: auth, error } = await verifyAuth(webRequest, {
      auth: "user",
    });

    if (error) {
      return res.status(error.status || 401).json({
        error: { message: error.message, code: error.code },
      });
    }

    req.auth = auth;
    req.userId = auth.jwtClaims?.sub;
    req.supabase = getUserClient(auth);
    req.supabaseAdmin = getAdminClient();

    // Enforce the server-side single-session registry for administrators.
    // Removing an admin's registry row is an immediate application-level revoke,
    // even while a previously issued access JWT has not yet expired.
    const role = extractRole(auth.jwtClaims);
    if (ADMIN_ROLES.has(role)) {
      const sessionId = auth.jwtClaims?.session_id;
      if (!req.userId || !sessionId) {
        return res.status(401).json({ error: { code: "ADMIN_SESSION_REVOKED", message: "Administrator session is no longer active. Please sign in again." } });
      }
      const { data: activeSession, error: sessionError } = await req.supabaseAdmin
        .from("user_active_sessions")
        .select("session_id, expires_at")
        .eq("user_id", req.userId)
        .maybeSingle();
      if (sessionError) throw sessionError;
      if (!activeSession || activeSession.session_id !== sessionId || new Date(activeSession.expires_at).getTime() <= Date.now()) {
        return res.status(401).json({ error: { code: "ADMIN_SESSION_REVOKED", message: "Administrator session was revoked. Please sign in again." } });
      }
    }
    next();
  } catch (err) {
    console.error("[AUTH]", err);
    return res.status(401).json({
      error: { message: "Authentication failed" },
    });
  }
}
