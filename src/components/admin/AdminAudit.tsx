"use client";

import { useCallback, useEffect, useState } from "react";
import { Download, Loader2, RefreshCw, Search, ScrollText } from "lucide-react";
import { useToast } from "@/components/ui/Toast";
import type { AdminAuditEntry } from "@/lib/admin-types";
import { Badge, Button, Card, Empty, Input, SectionHead, Select, TableShell, Th, dateTime } from "./AdminUI";
import { adminFetch, errorText } from "./client";

export function AdminAudit() {
  const toast = useToast();
  const [audit, setAudit] = useState<AdminAuditEntry[]>([]);
  const [query, setQuery] = useState("");
  const [action, setAction] = useState("all");
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await adminFetch<{ audit: AdminAuditEntry[] }>("/api/admin/audit?limit=400");
      setAudit(data.audit);
    } catch (error) {
      toast.error("Could not load audit log", errorText(error));
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    void load();
  }, [load]);

  const actions = Array.from(new Set(audit.map((item) => item.action))).sort();
  const filtered = audit.filter((item) => {
    if (action !== "all" && item.action !== action) return false;
    if (!query.trim()) return true;
    const term = query.toLowerCase();
    return (
      item.actor.toLowerCase().includes(term) ||
      item.action.toLowerCase().includes(term) ||
      item.target.toLowerCase().includes(term) ||
      JSON.stringify(item.meta).toLowerCase().includes(term)
    );
  });

  function exportJson() {
    const blob = new Blob([JSON.stringify(filtered, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `somnia-audit-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
    toast.success("Audit export ready", `${filtered.length} entries downloaded.`);
  }

  return (
    <div className="space-y-4">
      <Card>
        <SectionHead
          eyebrow="Accountability"
          title="Append-only audit log"
          description="Every admin action, parameter approval, kill switch and support intervention is recorded."
          action={
            <div className="flex gap-2">
              <Button tone="ghost" onClick={() => void load()} loading={loading}><RefreshCw size={12} /> Refresh</Button>
              <Button tone="soft" onClick={exportJson}><Download size={12} /> Export</Button>
            </div>
          }
        />
        <div className="mt-4 flex flex-wrap gap-2">
          <div className="relative min-w-[240px] flex-1">
            <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-faint" />
            <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search actor, action, target or metadata" className="pl-9" />
          </div>
          <Select value={action} onChange={(event) => setAction(event.target.value)}>
            <option value="all">All actions</option>
            {actions.map((item) => <option key={item} value={item}>{item}</option>)}
          </Select>
          <Badge tone="neutral"><ScrollText size={10} /> {filtered.length} shown</Badge>
        </div>
      </Card>

      <Card className="p-0">
        {loading ? (
          <div className="grid place-items-center py-20"><Loader2 size={20} className="animate-spin text-mint" /></div>
        ) : filtered.length ? (
          <TableShell minWidth={920}>
            <thead>
              <tr>
                <Th>Time</Th>
                <Th>Action</Th>
                <Th>Actor</Th>
                <Th>Target</Th>
                <Th>Metadata</Th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((item) => (
                <tr key={item.id} className="transition hover:bg-white/[0.02]">
                  <td className="border-b border-white/[0.045] py-2.5 pr-3 text-[10px] text-faint">{dateTime(item.createdAt)}</td>
                  <td className="border-b border-white/[0.045] py-2.5 pr-3"><Badge tone={item.action.includes("suspend") || item.action.includes("stop") ? "rose" : "neutral"}>{item.action}</Badge></td>
                  <td className="border-b border-white/[0.045] py-2.5 pr-3 text-[10.5px] text-muted">{item.actor}</td>
                  <td className="border-b border-white/[0.045] py-2.5 pr-3 font-mono text-[10px] text-white">{item.target}</td>
                  <td className="max-w-[420px] truncate border-b border-white/[0.045] py-2.5 pr-3 font-mono text-[9px] text-faint" title={JSON.stringify(item.meta)}>
                    {JSON.stringify(item.meta)}
                  </td>
                </tr>
              ))}
            </tbody>
          </TableShell>
        ) : <div className="p-4"><Empty title="No audit entries match" description="Try another search or action filter." /></div>}
      </Card>
    </div>
  );
}
