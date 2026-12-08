/**
 * Auth routes — /api/auth/*
 *
 * This module exports TWO routers:
 *
 *   publicRouter    → POST /login  (no JWT required — this IS the login)
 *   protectedRouter → GET /me, POST /bootstrap  (JWT required)
 *
 * index.js mounts publicRouter BEFORE authMiddleware and protectedRouter AFTER.
 */
import { Router } from "express";
import { getAdminClient } from "../lib/supabase.js";
import { extractRole, extractHostelScope } from "../middleware/authorize.js";

const SUPER_ADMIN_EMAIL = "shreyankvy@gmail.com";
// Process-local login throttling: three failed attempts trigger a 30 seconds cooldown.
const LOGIN_FAILURE_LIMIT = 3;
const LOGIN_LOCK_MS = 30_000;
const loginAttempts = new Map();


function loginAttemptKey(req, identifier) {
  return String(req.ip || req.socket?.remoteAddress || "unknown") + ":" + String(identifier || "").trim().toLowerCase();
}

function clearExpiredLoginAttempts(now = Date.now()) {
  for (const [key, state] of loginAttempts) {
    if ((!state.lockUntil && now - state.lastFailureAt > 15 * 60_000) || (state.lockUntil && state.lockUntil <= now)) loginAttempts.delete(key);
  }
}

function rejectIfLoginLocked(req, res, identifier) {
  clearExpiredLoginAttempts();
  const state = loginAttempts.get(loginAttemptKey(req, identifier));
  const retryAfter = state?.lockUntil ? Math.ceil((state.lockUntil - Date.now()) / 1000) : 0;
  if (retryAfter > 0) {
    res.set("Retry-After", String(retryAfter));
    res.status(429).json({ error: { message: "Too many failed login attempts. Please wait before trying again." }, retryAfter });
    return true;
  }
  return false;
}

function recordFailedLogin(req, res, identifier) {
  const key = loginAttemptKey(req, identifier);
  const state = loginAttempts.get(key) || { failures: 0 };
  state.failures += 1;
  state.lastFailureAt = Date.now();
  if (state.failures >= LOGIN_FAILURE_LIMIT) {
    state.lockUntil = Date.now() + LOGIN_LOCK_MS;
    loginAttempts.set(key, state);
    res.set("Retry-After", "30");
    res.status(429).json({ error: { message: "Three login attempts failed. Please wait 30 seconds before trying again." }, retryAfter: 30 });
    return true;
  }
  loginAttempts.set(key, state);
  return false;
}


/**
 * Resolve the student record for an Auth user.
 * Older student records may predate auth_id linking. In that case, link only
 * an unclaimed row whose email (and USN when present) uniquely matches.
 */
async function getLinkedStudentRecord(admin, user) {
  const columns = "*, rooms(room_number, block)";
  const { data: linked, error: linkedError } = await admin
    .from("students")
    .select(columns)
    .eq("auth_id", user.id)
    .maybeSingle();
  if (linkedError) throw linkedError;
  if (linked) return linked;

  const email = String(user.email || "").trim().toLowerCase();
  const usn = String(user.user_metadata?.usn || "").trim().toUpperCase();
  if (!email) return null;

  let lookup = admin
    .from("students")
    .select("id, auth_id")
    .ilike("email", email)
    .is("auth_id", null);

  if (usn) lookup = lookup.ilike("usn", usn);

  const { data: matches, error: lookupError } = await lookup.limit(2);
  if (lookupError) throw lookupError;
  if (!matches || matches.length !== 1) return null;

  const { data: linkedRow, error: linkError } = await admin
    .from("students")
    .update({ auth_id: user.id })
    .eq("id", matches[0].id)
    .is("auth_id", null)
    .select(columns)
    .maybeSingle();

  if (linkError) throw linkError;
  return linkedRow || null;
}


// ── Public router (no auth required) ────────────────────────

export const publicRouter = Router();

/**
 * POST /api/auth/login
 *
 * Genuinely public endpoint. Accepts { identifier, password }, authenticates
 * via Supabase Auth using the admin client (service-role key), and returns
 * the session tokens plus the user's trusted role.
 *
 * The admin client is created directly here — req.supabaseAdmin is NOT
 * available because this route runs before authMiddleware.
 */
publicRouter.post("/login", async (req, res, next) => {
  try {
    const { identifier, password, mode } = req.body;
    if (!identifier || !password || !["admin", "student"].includes(mode)) {
      return res.status(400).json({
        error: { message: "Email/username, password, and a valid login type are required." },
      });
    }

    if (rejectIfLoginLocked(req, res, identifier)) return;

    // Create admin client directly — NOT from req (we're pre-auth)
    const admin = getAdminClient();

    let email = identifier.trim().toLowerCase();

    // Student accounts may sign in with their USN. Resolve the USN to the
    // linked Auth user on the server; never expose this lookup to the client.
    if (!email.includes("@")) {
      const { data: student, error: studentErr } = await admin
        .from("students")
        .select("auth_id, status")
        .ilike("usn", identifier.trim())
        .maybeSingle();

      if (studentErr || !student?.auth_id || student.status !== "active") {
        if (recordFailedLogin(req, res, identifier)) return;
        return res.status(401).json({
          error: { message: "Invalid credentials. Please check your ID and password." },
        });
      }

      const { data: authUser, error: authUserErr } =
        await admin.auth.admin.getUserById(student.auth_id);

      if (authUserErr || !authUser?.user?.email) {
        if (recordFailedLogin(req, res, identifier)) return;
        return res.status(401).json({
          error: { message: "Invalid credentials. Please check your ID and password." },
        });
      }

      email = authUser.user.email.toLowerCase();
    }

    const { data: signInData, error: signInErr } =
      await admin.auth.signInWithPassword({ email, password });

    if (signInErr) {
      if (recordFailedLogin(req, res, identifier)) return;
      return res.status(401).json({
        error: { message: "Invalid credentials. Please check your email and password." },
      });
    }

    loginAttempts.delete(loginAttemptKey(req, identifier));

    const user = signInData.user;
    const session = signInData.session;
    const role = extractRole({
      app_metadata: user.app_metadata,
      user_metadata: user.user_metadata,
    });

    // Enforce the selected login portal on the server. A valid password alone
    // must never allow an admin account into the student portal (or vice versa).
    const isStudentAccount = role === "student";
    const isAdminAccount = ["super_admin", "boys_admin", "girls_admin"].includes(role);
    if ((mode === "student" && !isStudentAccount) || (mode === "admin" && !isAdminAccount)) {
      return res.status(403).json({
        error: {
          message: mode === "student"
            ? "This is an administrator account. Please use the Admin login."
            : "This is a student account. Please use the Student login.",
        },
      });
    }

    // Acquire a durable, atomic lock shared by all backend instances.
    // Supabase session_id remains stable when access tokens refresh.
    const jwtPayload = JSON.parse(Buffer.from(session.access_token.split(".")[1], "base64url").toString("utf8"));
    const authSessionId = jwtPayload.session_id;
    if (!authSessionId) {
      return res.status(500).json({ error: { message: "Unable to identify authentication session." } });
    }
    const { data: acquired, error: lockError } = await admin.rpc("acquire_user_session_lock", {
      p_user_id: user.id,
      p_session_id: authSessionId,
      p_expires_at: new Date(Date.now() + 6 * 60 * 60 * 1000).toISOString(),
    });
    if (lockError) throw lockError;
    if (!acquired) {
      return res.status(409).json({ error: { code: "ALREADY_LOGGED_IN", message: "Already Logged in on other device" } });
    }

    // Resolve linked student record, including safe backfill for older accounts.
    const studentRecord = role === "student"
      ? await getLinkedStudentRecord(admin, user)
      : null;

    res.json({
      session: {
        access_token: session.access_token,
        refresh_token: session.refresh_token,
        expires_in: session.expires_in,
        token_type: session.token_type,
      },
      role: role || "unknown",
      hostel: extractHostelScope(role),
      profile: {
        id: user.id,
        email: user.email,
        full_name: user.user_metadata?.full_name || user.email,
        role,
      },
      student: studentRecord,
    });
  } catch (err) {
    next(err);
  }
});

// ── Protected router (JWT required — mounted after authMiddleware) ───

export const protectedRouter = Router();

protectedRouter.post("/logout", async (req, res, next) => {
  try {
    const sessionId = req.auth?.jwtClaims?.session_id;
    if (req.userId && sessionId) {
      const { error } = await req.supabaseAdmin.rpc("release_user_session_lock", {
        p_user_id: req.userId,
        p_session_id: sessionId,
      });
      if (error) throw error;
    }
    res.json({ ok: true });
  } catch (err) { next(err); }
});

/**
 * GET /api/auth/me
 *
 * Returns the trusted role and profile for the currently authenticated user.
 * Requires a valid Bearer token (runs after authMiddleware).
 */
protectedRouter.get("/me", async (req, res, next) => {
  try {
    const admin = req.supabaseAdmin;

    const { data: userData, error: userErr } =
      await admin.auth.admin.getUserById(req.userId);
    if (userErr || !userData?.user) {
      return res.status(401).json({
        error: { message: "Unable to verify user identity." },
      });
    }

    const user = userData.user;
    const role = extractRole({
      app_metadata: user.app_metadata,
      user_metadata: user.user_metadata,
    });

    const studentRecord = role === "student"
      ? await getLinkedStudentRecord(admin, user)
      : null;

    res.json({
      role: role || "unknown",
      hostel: extractHostelScope(role),
      profile: {
        id: user.id,
        email: user.email,
        full_name: user.user_metadata?.full_name || user.email,
        role,
      },
      student: studentRecord,
    });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/auth/bootstrap
 *
 * One-time super_admin assignment for the designated email.
 * Requires a valid Bearer token (runs after authMiddleware).
 */
protectedRouter.post("/bootstrap", async (req, res, next) => {
  try {
    const admin = req.supabaseAdmin;

    const { data: userData, error: userErr } =
      await admin.auth.admin.getUserById(req.userId);
    if (userErr || !userData?.user) {
      return res.status(401).json({
        error: { message: "Unable to verify user identity." },
      });
    }

    const user = userData.user;
    const normalizedEmail = (user.email || "").trim().toLowerCase();

    if (normalizedEmail !== SUPER_ADMIN_EMAIL) {
      return res.status(403).json({
        error: { message: "This account is not authorized for bootstrap." },
      });
    }

    if (user.app_metadata?.role === "super_admin") {
      return res.json({
        message: "Already bootstrapped as super_admin.",
        role: "super_admin",
      });
    }

    const { error: updateErr } = await admin.auth.admin.updateUserById(
      user.id,
      {
        app_metadata: { ...user.app_metadata, role: "super_admin" },
      }
    );
    if (updateErr) throw updateErr;

    res.json({
      message: "Successfully bootstrapped as super_admin.",
      role: "super_admin",
    });
  } catch (err) {
    next(err);
  }
});

// Default export kept for backward-compat (not used by new index.js)
export default protectedRouter;
