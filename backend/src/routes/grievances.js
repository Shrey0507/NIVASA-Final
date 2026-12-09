import { Router } from "express";
import { requireAdmin } from "../middleware/authorize.js";
import { sendPushToUser } from "../lib/firebaseAdmin.js";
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
    const safeLimit = Math.min(100, Math.max(1, Number.parseInt(limit, 10) || 50));
    let query = req.supabaseAdmin
      .from("grievances")
      .select("*, students(full_name, usn, hostel)")
      .order("created_at", { ascending: false })
      .limit(safeLimit);

    if (req.role === "student") {
      const { data: studentRec } = await req.supabaseAdmin
        .from("students")
        .select("id, usn")
        .eq("auth_id", req.userId)
        .maybeSingle();
      if (studentRec) {
        query = query.eq("student_id", studentRec.id);
      } else {
        return res.json({ data: [] });
      }
    } else {
      if (student_id) query = query.eq("student_id", student_id);
      if (req.role !== "super_admin") {
        const expectedHostel = req.role === "boys_admin" ? "boys" : "girls";
        const { data: scopedStudents, error: studentsError } = await req.supabaseAdmin.from("students").select("id").eq("hostel", expectedHostel);
        if (studentsError) throw studentsError;
        const ids = (scopedStudents || []).map((s) => s.id);
        if (!ids.length) return res.json({ data: [] });
        query = query.in("student_id", ids);
      }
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
      const { data: studentRec, error: studentError } = await req.supabaseAdmin
        .from("students")
        .select("id, usn")
        .eq("auth_id", req.userId)
        .maybeSingle();
      if (studentError) throw studentError;
      if (!studentRec) {
        return res.status(400).json({
          error: { message: "No student record linked to this account." },
        });
      }
      studentId = studentRec.id;
    } else if (studentId) {
      // Admin-created records must still point to a real student row.
      const { data: studentRec, error: studentError } = await req.supabaseAdmin
        .from("students").select("id").eq("id", studentId).maybeSingle();
      if (studentError) throw studentError;
      if (!studentRec) return res.status(400).json({ error: { message: "Invalid student record." } });
    }

    const { subject, category, description } = req.body || {};
    if (typeof subject !== "string" || !subject.trim() || subject.trim().length > 200 ||
        typeof category !== "string" || !category.trim() || category.trim().length > 80 ||
        typeof description !== "string" || !description.trim() || description.trim().length > 5000) {
      return res.status(400).json({ error: { message: "Subject, category and description are required and must be within allowed lengths." } });
    }
    const { data, error } = await req.supabaseAdmin
      .from("grievances")
      .insert({
        title: subject.trim(),
        subject: subject.trim(),
        usn: studentId ? (await req.supabaseAdmin.from("students").select("usn").eq("id", studentId).maybeSingle()).data?.usn || null : null,
        category: category.trim(),
        description: description.trim(),
        student_id: studentId || req.body.student_id,
        status: "open",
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
    const { status, response } = req.body || {};
    const allowedStatuses = new Set(["open", "pending", "in_progress", "resolved", "closed"]);
    if (status !== undefined && (typeof status !== "string" || !allowedStatuses.has(status))) {
      return res.status(400).json({ error: { message: "Invalid grievance status." } });
    }
    if (response !== undefined && (typeof response !== "string" || !response.trim() || response.trim().length > 5000)) {
      return res.status(400).json({ error: { message: "Response must be 1–5000 characters." } });
    }
    if (status === undefined && response === undefined) {
      return res.status(400).json({ error: { message: "Provide status or response." } });
    }

    // Admin authority comes from trusted JWT app_metadata via requireAdmin.
    // Scope non-super-admins to grievances for their hostel before modifying.
    let scopeQuery = req.supabaseAdmin.from("grievances").select("id, student_id, students(hostel)");
    scopeQuery = scopeQuery.eq("id", req.params.id);
    const { data: grievance, error: scopeError } = await scopeQuery.maybeSingle();
    if (scopeError) throw scopeError;
    if (!grievance) return res.status(404).json({ error: { message: "Grievance not found." } });
    if (req.role !== "super_admin") {
      const expectedHostel = req.role === "boys_admin" ? "boys" : "girls";
      const hostel = String(grievance.students?.hostel || "").toLowerCase();
      if (hostel !== expectedHostel) return res.status(404).json({ error: { message: "Grievance not found." } });
    }

    let data;
    if (response !== undefined) {
      const { data: appended, error } = await req.supabaseAdmin.rpc("append_grievance_response", {
        p_grievance_id: req.params.id,
        p_message: response.trim(),
        p_respondent: "Hostel Admin",
      });
      if (error) throw error;
      data = appended;
    }
    if (status !== undefined) {
      const { data: updated, error } = await req.supabaseAdmin.from("grievances")
        .update({ status }).eq("id", req.params.id).select().single();
      if (error) throw error;
      data = updated;
    }
    if (response !== undefined && grievance.student_id) {
      const { data: student, error: studentError } = await req.supabaseAdmin.from("students").select("auth_id").eq("id", grievance.student_id).maybeSingle();
      if (studentError) console.error("[GRIEVANCE_PUSH_LOOKUP]", studentError.message);
      if (student?.auth_id) {
        try { await sendPushToUser(req.supabaseAdmin, student.auth_id, { title: "Grievance response received", body: response.trim().slice(0, 180) }, { url: "/student/grievances", tag: `grievance-${req.params.id}` }); }
        catch (pushError) { console.error("[GRIEVANCE_PUSH]", pushError.message); }
      }
    }
    return res.json({ data });
  } catch (err) {
    next(err);
  }
});



/** DELETE /api/grievances/:id — admins may delete only resolved grievances in their hostel. */
router.delete("/:id", requireAdmin, async (req, res, next) => {
  try {
    const { data: grievance, error } = await req.supabaseAdmin.from("grievances")
      .select("id, student_id, status, usn, title, subject, students(full_name, usn, hostel)").eq("id", req.params.id).maybeSingle();
    if (error) throw error;
    if (!grievance) return res.status(404).json({ error: { message: "Grievance not found." } });
    if (grievance.status !== "resolved") return res.status(409).json({ error: { message: "Only resolved grievances can be deleted." } });
    if (req.role !== "super_admin") {
      const expectedHostel = req.role === "boys_admin" ? "boys" : "girls";
      if (String(grievance.students?.hostel || "").toLowerCase() !== expectedHostel)
        return res.status(404).json({ error: { message: "Grievance not found." } });
    }
    const { error: auditError } = await req.supabaseAdmin.from("audit_logs").insert({
      actor_id: req.userId, actor_role: req.role, action: "delete_resolved_grievance",
      table_name: "grievances", record_id: grievance.id,
      details: { student_id: grievance.student_id, usn: grievance.usn || grievance.students?.usn || null, student_name: grievance.students?.full_name || null, title: grievance.title || grievance.subject || null, hostel: grievance.students?.hostel || null, prior_status: grievance.status, deleted_at: new Date().toISOString() }
    });
    if (auditError) throw auditError;
    const { error: deleteError } = await req.supabaseAdmin.from("grievances").delete().eq("id", grievance.id);
    if (deleteError) throw deleteError;
    return res.json({ data: { id: grievance.id, deleted: true } });
  } catch (err) { next(err); }
});
