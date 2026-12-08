import { Router } from "express";
import { requireAdmin } from "../middleware/authorize.js";
const router = Router();

/**
 * GET /api/grievances
 *
 * Admin: list all grievances (hostel-scoped).
 * Student: list only their own grievances.
 */
router.get("/", async (req, res, next) => {
  try {
    const { student_id, status, category, limit = 50 } = req.query;
    let query = req.supabaseAdmin
      .from("grievances")
      .select("*, students(full_name, usn)")
      .order("created_at", { ascending: false })
      .limit(Number(limit));

    if (req.role === "student") {
      const { data: studentRec } = await req.supabaseAdmin
        .from("students")
        .select("id")
        .eq("auth_id", req.userId)
        .maybeSingle();
      if (studentRec) {
        query = query.eq("student_id", studentRec.id);
      } else {
        return res.json({ data: [] });
      }
    } else {
      if (student_id) query = query.eq("student_id", student_id);
    }

    if (status) query = query.eq("status", status);
    if (category) query = query.eq("category", category);

    const { data, error } = await query;
    if (error) throw error;

    // Student visibility is calculated server-side. Start the 24-hour clock
    // when a reply is first delivered; never mutate records in a GET handler.
    if (req.role === "student" && Array.isArray(data)) {
      const now = Date.now();
      const visible = data.map((g) => {
        const source = Array.isArray(g.responses) ? g.responses :
          (g.response ? [{ id: "legacy", respondent: "Hostel Admin", message: g.response, timestamp: g.updated_at, viewed_at: g.updated_at }] : []);
        const responses = source.map((r) => ({
          ...r,
          viewed_at: r.viewed_at || r.timestamp || r.created_at || g.updated_at || g.created_at,
        })).filter((r) => {
          const start = Date.parse(r.viewed_at);
          return Number.isFinite(start) && now - start < 86400000;
        });
        return { ...g, responses, response: null };
      });
      return res.json({ data: visible });
    }
    res.json({ data });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/grievances
 *
 * Both admins and students can create grievances.
 * Students: student_id is set from their authenticated identity.
 */
router.post("/", async (req, res, next) => {
  try {
    let studentId = req.body.student_id;

    if (req.role === "student") {
      const { data: studentRec } = await req.supabaseAdmin
        .from("students")
        .select("id")
        .eq("auth_id", req.userId)
        .maybeSingle();
      if (!studentRec) {
        return res.status(400).json({
          error: { message: "No student record linked to this account." },
        });
      }
      studentId = studentRec.id;
    }

    const { data, error } = await req.supabaseAdmin
      .from("grievances")
      .insert({
        ...req.body,
        student_id: studentId,
      })
      .select()
      .single();
    if (error) throw error;
    res.status(201).json({ data });
  } catch (err) {
    next(err);
  }
});

/** PATCH /api/grievances/:id — admin only (update status/response) */
router.patch("/:id", requireAdmin, async (req, res, next) => {
  try {
    const allowed = {};
    if (typeof req.body.status === "string") allowed.status = req.body.status;
    if (typeof req.body.response === "string" && req.body.response.trim()) {
      const { data: current, error: readError } = await req.supabaseAdmin
        .from("grievances").select("response, responses").eq("id", req.params.id).single();
      if (readError) throw readError;
      const prior = Array.isArray(current.responses) ? current.responses :
        (current.response ? [{ id: "legacy", respondent: "Hostel Admin", message: current.response, timestamp: new Date().toISOString() }] : []);
      allowed.responses = [...prior, { id: crypto.randomUUID(), respondent: "Hostel Admin", message: req.body.response.trim(), timestamp: new Date().toISOString() }];
      allowed.response = req.body.response.trim();
      if (!allowed.status) allowed.status = "in_progress";
    }
    if (!Object.keys(allowed).length) return res.status(400).json({ error: { message: "No valid grievance updates supplied." } });
    const { data, error } = await req.supabaseAdmin
      .from("grievances")
      .update(allowed)
      .eq("id", req.params.id)
      .select()
      .single();
    if (error) throw error;
    res.json({ data });
  } catch (err) {
    next(err);
  }
});

export default router;
