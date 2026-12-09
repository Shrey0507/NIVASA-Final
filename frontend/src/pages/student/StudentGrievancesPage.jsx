import { useCallback, useEffect, useState } from "react";
import { Plus, MessageCircle, Clock3 } from "lucide-react";
import { getMyGrievances, createMyGrievance } from "@/services/studentService";
import { PageHeader } from "@/components/common/PageHeader";
import { SectionCard } from "@/components/common/SectionCard";
import { EmptyState } from "@/components/common/EmptyState";
import { StatusBadge } from "@/components/common/StatusBadge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

const dateLabel = (value) => value ? new Date(value).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" }) : "";

export default function StudentGrievancesPage() {
  const [items, setItems] = useState([]);
  const [form, setForm] = useState({ subject: "", category: "Maintenance", description: "" });
  const [show, setShow] = useState(false);
  const [error, setError] = useState("");
  const load = useCallback(() => getMyGrievances().then(setItems).catch((e) => setError(e.message)), []);
  useEffect(() => { load(); }, [load]);
  const submit = async (e) => {
    e.preventDefault();
    setError("");
    try {
      await createMyGrievance(form);
      setForm({ subject: "", category: "Maintenance", description: "" });
      setShow(false);
      await load();
    } catch (e) { setError(e.message); }
  };
  return <>
    <PageHeader title="Grievances" description="Submit and track your complaints.">
      <Button onClick={() => setShow(!show)}><Plus className="mr-1 size-4"/> Raise a grievance</Button>
    </PageHeader>
    {show && <SectionCard title="New grievance"><form onSubmit={submit} className="space-y-3">
      <Input required placeholder="Subject" value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })}/>
      <Input required placeholder="Category" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}/>
      <Textarea required placeholder="Describe the issue" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })}/>
      <Button type="submit">Submit</Button>
    </form></SectionCard>}
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    <div className="grid gap-4 lg:grid-cols-2">
      {items.length ? items.map((g) => {
        const replies = Array.isArray(g.responses) ? g.responses : (g.response ? [{ id: "legacy", respondent: "Hostel Admin", message: g.response, timestamp: g.updated_at }] : []);
        return <SectionCard key={g.id} title={g.subject || g.title}>
          <p className="text-sm text-muted-foreground">{g.description}</p>
          {g.usn && <p className="text-xs text-muted-foreground">Submitted under USN: <span className="font-medium text-foreground">{g.usn}</span></p>}
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2"><span>{g.category}</span><StatusBadge status={g.status}/></div>
          <details className="mt-4 rounded-lg border border-border/70 bg-muted/20 p-3">
            <summary className="flex cursor-pointer list-none items-center gap-2 text-sm font-medium">
              <MessageCircle className="size-4"/> Track progress <span className="text-muted-foreground">({replies.length} {replies.length === 1 ? "response" : "responses"})</span>
            </summary>
            <div className="mt-3 space-y-3">
              <div className="flex items-center gap-2 text-xs text-muted-foreground"><Clock3 className="size-3.5"/> Current status: <StatusBadge status={g.status}/></div>
              {replies.length ? replies.map((r, i) => <div key={r.id || i} className="rounded-md border bg-background p-3">
                <div className="flex flex-wrap justify-between gap-2 text-xs text-muted-foreground"><span className="font-semibold text-foreground">{r.respondent || "Hostel Admin"}</span><span>{dateLabel(r.timestamp || r.created_at || g.updated_at)}</span></div>
                <p className="mt-2 whitespace-pre-wrap text-sm">{r.message || r.response}</p>
              </div>) : <p className="text-sm text-muted-foreground">No staff response yet. Your grievance is on record; check back here for updates.</p>}
            </div>
          </details>
        </SectionCard>;
      }) : <EmptyState title="No grievances" description="Your submitted grievances will appear here."/>}
    </div>
  </>;
}
