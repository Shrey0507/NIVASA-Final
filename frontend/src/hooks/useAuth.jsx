import { createContext, useContext, useEffect, useMemo, useState, useCallback } from "react";
import supabase from "@/lib/supabase";
import { apiRequest } from "@/lib/apiClient";

/**
 * Role definitions for the admin side.
 * Maps the server role → display label and hostel scope.
 */
export const ADMIN_ROLES = {
  super_admin: { label: "Super Administrator", hostel: null },
  boys_admin:  { label: "Boys' Hostel Administrator", hostel: "boys" },
  girls_admin: { label: "Girls' Hostel Administrator", hostel: "girls" },
  // Legacy mappings kept for backward compat in AdminLayout display
  super: { label: "Super Administrator", hostel: null },
  boys:  { label: "Boys' Hostel Administrator", hostel: "boys" },
  girls: { label: "Girls' Hostel Administrator", hostel: "girls" },
};

const ADMIN_ROLE_SET = new Set(["super_admin", "boys_admin", "girls_admin"]);

const INITIAL = {
  isAuthenticated: false,
  loading: true,
  role: null,        // "super_admin" | "boys_admin" | "girls_admin" | "student" | null
  displayRole: null, // "super" | "boys" | "girls" | "student" — for UI routing
  hostel: null,
  user: null,
  profile: null,
  student: null,
};

const AuthContext = createContext(null);

// Absolute session lifetime: 6 hours from successful sign-in, regardless of activity.
const SESSION_MAX_AGE_MS = 6 * 60 * 60 * 1000;
const SESSION_STARTED_AT_KEY = "nivasa_session_started_at";


/**
 * Map the server's canonical role to the frontend's shorter display role
 * used in routing and AdminLayout.
 */
function toDisplayRole(serverRole) {
  if (serverRole === "super_admin") return "super";
  if (serverRole === "boys_admin") return "boys";
  if (serverRole === "girls_admin") return "girls";
  if (serverRole === "student") return "student";
  return null;
}

export function AuthProvider({ children }) {
  const [auth, setAuth] = useState(INITIAL);

  /**
   * Fetch the authenticated user's trusted role and profile from the backend.
   * This is the single source of truth — never trust client-side data.
   */
  const loadSession = useCallback(async (session) => {
    if (!session) {
      sessionStorage.removeItem(SESSION_STARTED_AT_KEY);
      return setAuth({ ...INITIAL, loading: false });
    }
    const startedAt = Number(sessionStorage.getItem(SESSION_STARTED_AT_KEY));
    if (!startedAt || !Number.isFinite(startedAt) || Date.now() - startedAt >= SESSION_MAX_AGE_MS) {
      sessionStorage.removeItem(SESSION_STARTED_AT_KEY);
      await supabase.auth.signOut();
      return setAuth({ ...INITIAL, loading: false });
    }
    try {
      const me = await apiRequest("/auth/me");
      const serverRole = me.role; // super_admin | boys_admin | girls_admin | student | unknown
      const profile = me.profile || {};
      const displayRole = toDisplayRole(serverRole);

      if (!displayRole || serverRole === "unknown") {
        // No valid role assigned — sign out and show message
        await supabase.auth.signOut();
        return setAuth({ ...INITIAL, loading: false });
      }

      const student = serverRole === "student" ? (me.student || null) : null;

      setAuth({
        isAuthenticated: true,
        loading: false,
        userId: session.user?.id || null,
        role: displayRole,
        serverRole,
        hostel: me.hostel || null,
        user: profile.full_name || session.user?.email || "User",
        profile,
        student,
        displayRole,
      });
    } catch {
      // Auth verification failed — clear session
      await supabase.auth.signOut();
      setAuth({ ...INITIAL, loading: false });
    }
  }, []);

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => loadSession(session));
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      loadSession(session);
    });
    return () => subscription.unsubscribe();
  }, [loadSession]);

  /**
   * Login through the backend so student USNs can be resolved securely.
   * The returned Supabase session is stored using the normal client SDK;
   * the existing auth-state listener then loads the trusted role/profile.
   */
  const login = useCallback(async (identifier, password, mode = "student") => {
    const response = await apiRequest("/auth/login", {
      method: "POST",
      body: JSON.stringify({ identifier: identifier.trim(), password, mode }),
    });

    if (!response?.session?.access_token || !response?.session?.refresh_token) {
      throw new Error("The server did not return a valid login session.");
    }

    // Defense in depth: reject a role mismatch before storing any session,
    // including when the configured API is still running an older backend.
    const isStudent = response.role === "student";
    const isAdmin = ["super_admin", "boys_admin", "girls_admin"].includes(response.role);
    if (mode === "student" && !isStudent) {
      throw new Error(
        isAdmin
          ? "This is an administrator account. Please use the Admin login."
          : "This account is not authorized for Student login."
      );
    }
    if (mode === "admin" && !isAdmin) {
      throw new Error(
        isStudent
          ? "This is a student account. Please use the Student login."
          : "This account is not authorized for Admin login."
      );
    }

    sessionStorage.setItem(SESSION_STARTED_AT_KEY, String(Date.now()));\n    const { data, error } = await supabase.auth.setSession({
      access_token: response.session.access_token,
      refresh_token: response.session.refresh_token,
    });
    if (error) throw new Error(error.message || "Unable to establish login session.");
    return data;
  }, []);

  const logout = useCallback(async () => {
    try { await apiRequest("/auth/logout", { method: "POST" }); } catch { /* expiry cleanup fallback */ }
    sessionStorage.removeItem(SESSION_STARTED_AT_KEY);
    await supabase.auth.signOut();
    setAuth({ ...INITIAL, loading: false });
  }, []);

  const value = useMemo(
    () => ({
      ...auth,
      login,
      logout,
      loginAdmin: login,
      loginStudent: login,
      isAdmin: ADMIN_ROLE_SET.has(auth.serverRole),
      isSuperAdmin: auth.serverRole === "super_admin",
      getHostelFilter: () => auth.hostel,
      canAccessHostel: (hostel) =>
        auth.role === "super" || auth.hostel === hostel,
    }),
    [auth, login, logout]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value)
    throw new Error("useAuth must be used within AuthProvider");
  return value;
}
