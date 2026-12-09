import { useCallback, useEffect, useMemo, useState } from "react";
import { MessageSquareWarning, Search, Trash2 } from "lucide-react";
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";

import {
  addGrievanceResponse,
  getGrievances,
  updateGrievanceStatus,
  deleteResolvedGrievance,
} from "@/services/adminService";
import { PageHeader } from "@/components/common/PageHeader";
import { StatusBadge } from "@/components/common/StatusBadge";
import { EmptyState } from "@/components/common/EmptyState";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const ALL = "all";

const formatDateTime = (iso) =>
  new Date(iso).toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });

const priorityBorder = {
  high: "border-l-destructive",
  medium: "border-l-warning",
  low: "border-l-info",
};

export default function GrievancesPage() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState(ALL);
  const [category, setCategory] = useState(ALL);
  const [priority, setPriority] = useState(ALL);
  const [active, setActive] = useState(null);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const data = await getGrievances({
        search,
        status: status === ALL ? "" : status,
        category: category === ALL ? "" : category,
        priority: priority === ALL ? "" : priority,
      });
      setItems(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [search, status, category, priority]);

  useEffect(() => {
    load();
  }, [load]);

  const stats = useMemo(
    () => ({
      open: items.filter((g) => g.status === "open").length,
      inProgress: items.filter((g) => g.status === "in_progress").length,
      resolved: items.filter((g) => g.status === "resolved").length,
    }),
    [items],
  );

  return (
    <>
      <PageHeader
        title="Grievances"
        description="Review, respond to and resolve resident complaints."
      />

      <section className="grid gap-4 rounded-2xl border bg-card p-4 sm:p-5 lg:grid-cols-[minmax(220px,0.8fr)_minmax(0,1.2fr)] lg:items-center">
        <div className="relative mx-auto h-[210px] w-full max-w-[280px]">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={[
                  { name: "Open", value: stats.open, color: "#ef4444", key: "open" },
                  { name: "In progress", value: stats.inProgress, color: "#f59e0b", key: "in_progress" },
                  { name: "Resolved", value: stats.resolved, color: "#22c55e", key: "resolved" },
                ]}
                dataKey="value"
                nameKey="name"
                cx="50%"
                cy="50%"
                innerRadius={62}
                outerRadius={88}
                paddingAngle={stats.open + stats.inProgress + stats.resolved > 0 ? 3 : 0}
                stroke="none"
                onClick={(entry) => setStatus(entry.key)}
                isAnimationActive
              >
                {[
                  { color: "#ef4444" },
                  { color: "#f59e0b" },
                  { color: "#22c55e" },
                ].map((entry, index) => <Cell key={index} fill={entry.color} />)}
              </Pie>
              <Tooltip formatter={(value, name) => [value, name]} />
            </PieChart>
          </ResponsiveContainer>
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
            <span className="text-3xl font-bold tabular-nums">{stats.open + stats.inProgress + stats.resolved}</span>
            <span className="text-xs text-muted-foreground">Total shown</span>
          </div>
        </div>
        <div className="grid gap-2 sm:grid-cols-3 lg:grid-cols-1">
          {[
            { label: "Open", value: stats.open, key: "open", color: "bg-red-500", text: "text-red-500" },
            { label: "In progress", value: stats.inProgress, key: "in_progress", color: "bg-amber-500", text: "text-amber-500" },
            { label: "Resolved", value: stats.resolved, key: "resolved", color: "bg-emerald-500", text: "text-emerald-500" },
          ].map((entry) => (
            <button
              key={entry.key}
              type="button"
              onClick={() => setStatus(status === entry.key ? ALL : entry.key)}
              className={cn("flex items-center justify-between rounded-xl border px-4 py-3 text-left transition hover:bg-muted/60", status === entry.key && "border-primary bg-muted")}
              aria-pressed={status === entry.key}
            >
              <span className="flex items-center gap-3">
                <span className={cn("size-3 rounded-full", entry.color)} />
                <span className="text-sm font-medium">{entry.label}</span>
              </span>
              <span className={cn("text-2xl font-semibold tabular-nums", entry.text)}>{entry.value}</span>
            </button>
          ))}
          <p className="text-xs text-muted-foreground sm:col-span-3 lg:col-span-1">Tap a status to filter the list. Tap it again to show all.</p>
        </div>
      </section>

      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
        <div className="relative flex-1 sm:min-w-[220px]">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Search by USN, student or subject..."
            className="pl-9"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <Select value={status} onValueChange={setStatus}>
          <SelectTrigger className="sm:w-[150px]">
            <SelectValue placeholder="Status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>All status</SelectItem>
            <SelectItem value="open">Open</SelectItem>
            <SelectItem value="in_progress">In progress</SelectItem>
            <SelectItem value="resolved">Resolved</SelectItem>
          </SelectContent>
        </Select>
        <Select value={priority} onValueChange={setPriority}>
          <SelectTrigger className="sm:w-[140px]">
            <SelectValue placeholder="Priority" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>All priority</SelectItem>
            <SelectItem value="high">High</SelectItem>
            <SelectItem value="medium">Medium</SelectItem>
            <SelectItem value="low">Low</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {loading ? (
        <div className="space-y-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-24 w-full rounded-xl" />
          ))}
        </div>
      ) : error ? (
        <EmptyState
          title="Failed to load grievances"
          description={error}
          action={
            <Button variant="outline" onClick={load}>
              Retry
            </Button>
          }
        />
      ) : items.length === 0 ? (
        <EmptyState
          icon={MessageSquareWarning}
          title="No grievances found"
          description="Complaints matching your filters will appear here."
        />
      ) : (
        <div className="space-y-3">
          {items.map((g) => (
            <div
              key={g.id}
              className={cn(
                "rounded-xl border border-l-4 bg-card p-4 transition-all hover:shadow-md",
                priorityBorder[g.priority],
              )}
            >
              <button
                type="button"
                onClick={() => setActive(g)}
                className="flex w-full flex-col gap-2 text-left"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-medium">{g.subject}</p>
                  <div className="flex items-center gap-2">
                    <Badge variant="outline" className="capitalize">{g.priority}</Badge>
                    <StatusBadge status={g.status} />
                  </div>
                </div>
                <p className="line-clamp-2 text-sm text-muted-foreground">{g.description}</p>
                <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  <span className="font-medium text-foreground">{g.studentName || "Student name unavailable"}</span>
                  <Badge variant="secondary">USN: {g.usn || "Not linked"}</Badge>
                  <span>·</span><span>{g.category}</span><span>·</span><span>{formatDateTime(g.submittedDate)}</span>
                </div>
                <span className="text-xs text-primary">View grievance details</span>
              </button>
              {g.status === "resolved" && (
                <div className="mt-3 flex justify-end border-t pt-3">
                  <Button
                    type="button"
                    size="sm"
                    variant="destructive"
                    onClick={async (event) => {
                      event.stopPropagation();
                      if (!window.confirm(`Delete resolved grievance for ${g.usn || "this student"}? This action is permanent.`)) return;
                      try {
                        await deleteResolvedGrievance(g.id);
                        await load();
                        if (active?.id === g.id) setActive(null);
                      } catch (deleteError) {
                        window.alert(deleteError.message || "Could not delete grievance.");
                      }
                    }}
                  >
                    <Trash2 className="mr-1 size-4" /> Delete resolved grievance
                  </Button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      <GrievanceDetail
        grievance={active}
        onClose={() => setActive(null)}
        onChanged={load}
        onDeleted={load}
      />
    </>
  );
}

function GrievanceDetail({ grievance, onClose, onChanged, onDeleted }) {
  const [response, setResponse] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setResponse("");
  }, [grievance]);

  if (!grievance) return null;

  const setStatus = async (status) => {
    setSaving(true);
    const updated = await updateGrievanceStatus(grievance.id, status);
    onChanged?.();
    setSaving(false);
    onClose();
    return updated;
  };

  const deleteResolved = async () => {
    if (grievance.status !== "resolved" || !window.confirm("Delete this resolved grievance permanently?")) return;
    setSaving(true);
    try { await deleteResolvedGrievance(grievance.id); onDeleted?.(); onClose(); }
    finally { setSaving(false); }
  };

  const sendResponse = async () => {
    if (!response.trim()) return;
    setSaving(true);
    await addGrievanceResponse(grievance.id, response.trim());
    setResponse("");
    setSaving(false);
    onChanged?.();
    onClose();
  };

  return (
    <Dialog open={!!grievance} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{grievance.subject}</DialogTitle>
          <DialogDescription>
            {grievance.studentName} ({grievance.usn || "USN unavailable"}) · {grievance.category} ·{" "}
            {formatDateTime(grievance.submittedDate)}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-5">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="outline" className="capitalize">
              {grievance.priority} priority
            </Badge>
            <StatusBadge status={grievance.status} />
          </div>

          <p className="rounded-lg bg-muted/50 p-3 text-sm">
            {grievance.description}
          </p>

          <div>
            <p className="mb-2 text-sm font-medium">
              Responses ({grievance.responses.length})
            </p>
            <div className="space-y-2">
              {grievance.responses.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  No responses yet.
                </p>
              ) : (
                grievance.responses.map((r) => (
                  <div key={r.id} className="rounded-lg border p-3">
                    <div className="flex items-center justify-between text-xs text-muted-foreground">
                      <span className="font-medium text-foreground">
                        {r.respondent}
                      </span>
                      <span>{formatDateTime(r.timestamp)}</span>
                    </div>
                    <p className="mt-1 text-sm">{r.message}</p>
                  </div>
                ))
              )}
            </div>
          </div>

          <Separator />

          <div className="space-y-2">
            <p className="text-sm font-medium">Add a response</p>
            <Textarea
              value={response}
              onChange={(e) => setResponse(e.target.value)}
              placeholder="Type your reply to the resident..."
            />
          </div>

          <div className="flex flex-wrap gap-2">
            {grievance.status === "resolved" && <Button variant="destructive" onClick={deleteResolved} disabled={saving}><Trash2 className="mr-1 size-4"/> Delete resolved grievance</Button>}
            <Button onClick={sendResponse} disabled={saving || !response.trim()}>
              Send response
            </Button>
            {grievance.status !== "in_progress" && (
              <Button
                variant="outline"
                onClick={() => setStatus("in_progress")}
                disabled={saving}
              >
                Mark in progress
              </Button>
            )}
            {grievance.status !== "resolved" && (
              <Button
                variant="secondary"
                onClick={() => setStatus("resolved")}
                disabled={saving}
              >
                Mark resolved
              </Button>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
