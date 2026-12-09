
import { apiRequest } from "@/lib/apiClient";

const unwrap = (payload) => payload?.data ?? payload;

const student = (s = {}) => ({
  ...s,
  fullName: s.full_name ?? s.fullName,
  hostelType: s.hostel ?? s.hostelType,
  class: s.year ?? s.class,
  room: s.room_number ?? s.room,
  roomId: s.room_id ?? s.roomId,
});

const fee = (f = {}) => ({
  ...f,
  category: f.fee_type ?? f.category,
  dueDate: f.due_date ?? f.dueDate,
  paidDate: f.paid_date ?? f.paidDate,
  paid: f.paid_amount ?? (f.status === "paid" ? f.amount : 0),
  balance: f.balance ?? (f.status === "paid" ? 0 : f.amount),
});

const movement = (m = {}) => ({
  ...m,
  type: m.movement_type ?? m.type,
  reason: m.reason ?? m.purpose,
  requestedDateTime: m.expected_return_time ?? m.expected_return,
  expectedReturn: m.expected_return_time ?? m.expected_return,
  submittedAt: m.created_at,
  departureTime: m.check_out_time,
  actualReturn: m.actual_return_time,
});

const grievance = (g = {}) => ({
  ...g,
  subject: g.title ?? g.subject,
  usn: g.usn ?? g.students?.usn,
  studentName: g.students?.full_name ?? g.studentName,
  submittedDate: g.created_at,
  responses:
    g.responses ??
    (g.response
      ? [{
          id: "response",
          respondent: "Admin",
          message: g.response,
          timestamp: g.updated_at,
        }]
      : []),
});

const notice = (n = {}) => ({
  ...n,
  body: n.content ?? n.body,
  audience: n.audience ?? n.target_audience,
  author: n.published_by ?? n.author,
  publishDate: n.published_at ?? n.created_at,
  status: n.status ?? "published",
});

const room = (r = {}) => ({
  ...r,
  number: r.room_number ?? r.number,
  room_number: r.room_number ?? r.number,
  floor: Number(r.floor ?? 0),
  block: r.block ?? "A",
  capacity: Number(r.capacity ?? 0),
  occupied: Number(r.occupied ?? 0),
});

export const getDashboardStats = async () => {
  const r = await apiRequest("/dashboard");
  return r.counts || {};
};

export const getOccupancyData = async () =>
  (await apiRequest("/rooms?limit=100")).data || [];

export const getRecentActivity = async () =>
  (await apiRequest("/movements?limit=10")).data?.map(movement) || [];

export const getPendingActions = async () => [];

export const getNoticesPreview = async () =>
  (await apiRequest("/notices?limit=3")).data?.map(notice) || [];

export const getStudents = async (filters = {}) =>
  (await apiRequest(`/students?${new URLSearchParams(filters)}`))
    .data?.map(student) || [];

export const getStudentById = async (id) =>
  student(unwrap(await apiRequest(`/students/${id}`)));

export const createStudent = async (data) =>
  student(unwrap(await apiRequest("/students", {
    method: "POST",
    body: JSON.stringify({
      usn: data.usn,
      full_name: data.fullName ?? data.full_name,
      email: data.email,
      phone: data.phone,
      department: data.department,
      year: data.year ?? data.class,
      hostel: data.hostel ?? data.hostelType,
      guardian_details: data.guardianDetails,
      address: data.address,
      ...(data.password ? { password: data.password } : {}),
    }),
  })));

export const updateStudent = async (id, data) =>
  student(unwrap(await apiRequest(`/students/${id}`, {
    method: "PATCH",
    body: JSON.stringify(data),
  })));

export const deleteStudent = async (id) =>
  apiRequest(`/students/${id}`, { method: "DELETE" });

export const getRooms = async (filters = {}) =>
  (await apiRequest(`/rooms?${new URLSearchParams(filters)}`))
    .data?.map(room) || [];

export const createRoom = async (data) =>
  room(unwrap(await apiRequest("/rooms", {
    method: "POST",
    body: JSON.stringify({
      room_number: data.room_number,
      hostel: data.hostel,
      floor: Number(data.floor),
      block: data.block,
      capacity: Number(data.capacity),
    }),
  })));

export const getRoomAllocations = async (roomId) =>
  (await apiRequest(`/allocations?room_id=${encodeURIComponent(roomId)}`)).data || [];

export const allocateRoom = async (studentId, roomId) =>
  apiRequest("/allocations", {
    method: "POST",
    body: JSON.stringify({
      student_id: studentId,
      room_id: roomId,
    }),
  });

export const deallocateRoom = async (allocationId) =>
  apiRequest(`/allocations/${allocationId}`, { method: "DELETE" });

export const getFeeRecords = async (filters = {}) =>
  (await apiRequest(`/fees?${new URLSearchParams(filters)}`))
    .data?.map(fee) || [];

export const createFeeRecord = async (data) =>
  fee(unwrap(await apiRequest("/fees", {
    method: "POST",
    body: JSON.stringify({
      student_id: data.studentId,
      amount: data.amount,
      fee_type: data.category ?? data.feeType,
      due_date: data.dueDate,
      term: data.term || null,
    }),
  })));

export const updateFeeRecord = async (id, data) =>
  fee(unwrap(await apiRequest(`/fees/${id}`, {
    method: "PATCH",
    body: JSON.stringify(data),
  })));

export const getMovementRecords = async (filters = {}) =>
  (await apiRequest(`/movements?${new URLSearchParams({ limit: 200, ...filters })}`)
    .data?.map(movement) || [];

export const createMovementRecord = async (data) =>
  movement(unwrap(await apiRequest("/movements", {
    method: "POST",
    body: JSON.stringify(data),
  })));

export const updateMovementRecord = async (id) =>
  movement(unwrap(await apiRequest(`/movements/${id}/return`, {
    method: "POST",
  })));

export const getGrievances = async (filters = {}) => {
  const { search = "", priority = "", ...serverFilters } = filters;
  const rows = (await apiRequest(`/grievances?${new URLSearchParams(serverFilters)}`))
    .data?.map(grievance) || [];
  const term = String(search).trim().toLocaleLowerCase();
  return rows.filter((g) => {
    const matchesSearch = !term || [g.usn, g.studentName, g.subject, g.description, g.category]
      .some((value) => String(value ?? "").toLocaleLowerCase().includes(term));
    const matchesPriority = !priority || g.priority === priority;
    return matchesSearch && matchesPriority;
  });
};

export const updateGrievanceStatus = async (id, status) =>
  grievance(unwrap(await apiRequest(`/grievances/${id}`, {
    method: "PATCH",
    body: JSON.stringify({ status }),
  })));

export const addGrievanceResponse = async (id, response) =>
  grievance(unwrap(await apiRequest(`/grievances/${id}`, {
    method: "PATCH",
    body: JSON.stringify({
      response,
      status: "in_progress",
    }),
  })));

export const getNotices = async (filters = {}) =>
  (await apiRequest(`/notices?${new URLSearchParams(filters)}`))
    .data?.map(notice) || [];

export const createNotice = async (data) =>
  notice(unwrap(await apiRequest("/notices", {
    method: "POST",
    body: JSON.stringify(data),
  })));

export const updateNotice = async (id, data) =>
  notice(unwrap(await apiRequest(`/notices/${id}`, {
    method: "PATCH",
    body: JSON.stringify(data),
  })));

export const deleteNotice = async (id) =>
  apiRequest(`/notices/${id}`, { method: "DELETE" });

export const getMessMenu = async () =>
  (await apiRequest("/mess?limit=100")).data || [];

export const createMessMenu = async (data) =>
  unwrap(await apiRequest("/mess", {
    method: "POST",
    body: JSON.stringify(data),
  }));

export const updateMessMenu = async (id, data) =>
  unwrap(await apiRequest(`/mess/${id}`, {
    method: "PATCH",
    body: JSON.stringify(data),
  }));

export const getMessFeedback = async () =>
  (await apiRequest("/mess/feedback?limit=200")).data || [];

export const deleteResolvedGrievance = async (id) => apiRequest(`/grievances/${id}`, { method: "DELETE" });
