import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";

export function Pagination({ page, pageSize, total, onPageChange, className = "" }) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (total <= pageSize) return null;
  const start = (page - 1) * pageSize + 1;
  const end = Math.min(page * pageSize, total);
  return (
    <nav aria-label="Pagination" className={`flex flex-wrap items-center justify-between gap-3 border-t px-4 py-3 ${className}`}>
      <p className="text-xs text-muted-foreground">Showing {start}–{end} of {total}</p>
      <div className="flex items-center gap-2">
        <Button type="button" size="sm" variant="outline" disabled={page <= 1} onClick={() => onPageChange(page - 1)} aria-label="Previous page"><ChevronLeft className="size-4"/>Previous</Button>
        <span className="min-w-16 text-center text-xs text-muted-foreground">Page {page} of {pages}</span>
        <Button type="button" size="sm" variant="outline" disabled={page >= pages} onClick={() => onPageChange(page + 1)} aria-label="Next page">Next<ChevronRight className="size-4"/></Button>
      </div>
    </nav>
  );
}
