"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, Check, Gauge, Lock, RefreshCw, ShieldAlert, ShieldCheck, SlidersHorizontal, Sparkles, X } from "lucide-react";
import { useToast } from "@/components/ui/Toast";
import type { AdminOverview } from "@/lib/admin-types";
import { BOTS } from "@/lib/bots";
import { MARKET_CATALOG } from "@/lib/engine-v2/markets";
import { cn, timeAgo } from "@/lib/utils";
import { Badge, Button, Card, Empty, Input, SectionHead, Select, TableShell, Th, pct } from "./AdminUI";
import { adminFetch, errorText } from "./client";

function Toggle({
  checked,
  onChange,
  label,
  description,
  tone = "mint",
}: {
  checked: boolean;
  onChange: (value: boolean) => void;
  label: string;
  description: string;
  tone?: "mint" | "gold" | "rose";
}) {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-white/[0.045] py-3 last:border-0">
      <div>
        <p className="text-[11.5px] font-medium text-white">{label}</p>
        <p className="mt-0.5 text-[9.5px] leading-relaxed text-muted">{description}</p>
      </div>
      <button
        onClick={() => onChange(!checked)}
        className={cn(
          "relative h-6 w-11 shrink-0 rounded-full border transition",
          checked
            ? tone === "mint"
              ? "border-mint/30 bg-mint/20"
              : tone === "gold"
                ? "border-gold/30 bg-gold/20"
                : "border-rose/30 bg-rose/20"
            : "border-white/10 bg-white/[0.04]"
        )}
        aria-pressed={checked}
        aria-label={label}
      >
        <span
          className={cn(
            "absolute top-0.5 h-4.5 w-4.5 rounded-full transition-all",
            checked
              ? tone === "mint"
                ? "left-[22px] bg-mint"
                : tone === "gold"
                  ? "left-[22px] bg-gold"
                  : "left-[22px] bg-rose"
              : "left-0.5 bg-white/50"
          )}
          style={{ height: 18, width: 18 }}
        />
      </button>
    </div>
  );
}

export function AdminRisk({ overview, onChanged }: { overview: AdminOverview; onChanged: () => void }) {
  const toast = useToast();
  const [settings, setSettings] = useState(overview.settings);
  const [saving, setSaving] = useState(false);
  const [busy, setBusy] = useState("");
  const [scope, setScope] = useState<"global" | "bot" | "user">("global");
  const [key, setKey] = useState("all");
  const [reason, setReason] = useState("");
  const [botSlug, setBotSlug] = useState("aurora");
  const [symbol, setSymbol] = useState("R_100");
  const [contract, setContract] = useState("CALL");
  const [duration, setDuration] = useState(42);

  useEffect(() => {
    setSettings(overview.settings);
  }, [overview.settings]);

  async function saveSettings() {
    setSaving(true);
    try {
      await adminFetch("/api/admin/settings", { method: "POST", body: JSON.stringify(settings) });
      toast.success("Platform settings saved", "Changes apply to the next request.");
      onChanged();
    } catch (error) {
      toast.error("Could not save settings", errorText(error));
    } finally {
      setSaving(false);
    }
  }

  async function setSwitch(enabled: boolean) {
    setBusy(enabled ? "switch-on" : "switch-off");
    try {
      await adminFetch("/api/admin/kill-switch", {
        method: "POST",
        body: JSON.stringify({ scope, key: key.trim() || "all", enabled, reason }),
      });
      toast.success(enabled ? "Kill switch enabled" : "Kill switch disabled", "The engine re-checks switches on its next step.");
      setReason("");
      onChanged();
    } catch (error) {
      toast.error("Could not update switch", errorText(error));
    } finally {
      setBusy("");
    }
  }

  async function reviewProposal(id: string, status: "approved" | "rejected") {
    setBusy(id);
    try {
      await adminFetch(`/api/admin/proposals/${id}`, { method: "POST", body: JSON.stringify({ status }) });
      toast.success(status === "approved" ? "Proposal approved" : "Proposal rejected");
      onChanged();
    } catch (error) {
      toast.error("Could not review proposal", errorText(error));
    } finally {
      setBusy("");
    }
  }

  async function rollback(id: string) {
    setBusy(id);
    try {
      await adminFetch("/api/admin/rollback", { method: "POST", body: JSON.stringify({ id }) });
      toast.success("Parameter set restored");
      onChanged();
    } catch (error) {
      toast.error("Could not roll back", errorText(error));
    } finally {
      setBusy("");
    }
  }

  async function backtest() {
    setBusy("backtest");
    try {
      await adminFetch("/api/admin/backtest", {
        method: "POST",
        body: JSON.stringify({ botSlug, symbol, contractType: contract, durationSec: duration }),
      });
      toast.success("Validation run queued", "Results appear in the validation list after the server feed finishes.");
      onChanged();
    } catch (error) {
      toast.error("Could not start validation", errorText(error));
    } finally {
      setBusy("");
    }
  }

  const activeSwitches = overview.engine.killSwitches.filter((item) => Boolean(item.enabled));
  const gates = overview.engine.analytics.demo.length ? overview.engine.analytics.demo : overview.engine.analytics.practice;
  const pending = overview.engine.proposals.filter((item) => item.status === "pending");

  return (
    <div className="space-y-4">
      <div className="grid gap-4 xl:grid-cols-[1.05fr_0.95fr]">
        <Card>
          <SectionHead
            eyebrow="Platform settings"
            title="How Somnia operates"
            description="These controls apply globally. Save is audited with a before/after snapshot."
            action={<Badge tone="gold"><SlidersHorizontal size={10} /> global</Badge>}
          />
          <div className="mt-3">
            <Toggle
              checked={settings.signupEnabled}
              onChange={(value) => setSettings((current) => ({ ...current, signupEnabled: value }))}
              label="New signups"
              description="Allow new email/password accounts to be created."
            />
            <Toggle
              checked={settings.demoEnabled}
              onChange={(value) => setSettings((current) => ({ ...current, demoEnabled: value }))}
              label="Demo sessions"
              description="Allow the one-tap demo workspace. Existing sessions are unaffected."
            />
            <Toggle
              checked={settings.shareEnabled}
              onChange={(value) => setSettings((current) => ({ ...current, shareEnabled: value }))}
              label="Public result sharing"
              description="Allow share links and Open Graph previews for settled trades."
            />
            <Toggle
              checked={settings.maintenanceMode}
              onChange={(value) => setSettings((current) => ({ ...current, maintenanceMode: value }))}
              label="Maintenance banner"
              description="Show a global notice inside the member app. Trading is not paused by this alone."
              tone="gold"
            />
          </div>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            <label className="text-[9px] uppercase tracking-[0.12em] text-faint">
              Maintenance message
              <Input
                value={settings.maintenanceMessage}
                onChange={(event) => setSettings((current) => ({ ...current, maintenanceMessage: event.target.value }))}
                className="mt-1"
                maxLength={240}
              />
            </label>
            <label className="text-[9px] uppercase tracking-[0.12em] text-faint">
              Max bots per member
              <Select
                value={String(settings.maxBotsPerUser)}
                onChange={(event) => setSettings((current) => ({ ...current, maxBotsPerUser: Number(event.target.value) }))}
                className="mt-1 w-full"
              >
                {[1, 2, 3, 4, 5].map((value) => <option key={value} value={value}>{value}</option>)}
              </Select>
            </label>
            <label className="text-[9px] uppercase tracking-[0.12em] text-faint">
              New account starting balance
              <Input
                type="number"
                min={100}
                max={100000}
                value={settings.startingBalance}
                onChange={(event) => setSettings((current) => ({ ...current, startingBalance: Number(event.target.value) }))}
                className="mt-1"
              />
            </label>
            <label className="text-[9px] uppercase tracking-[0.12em] text-faint">
              Minimum payout floor
              <Input
                type="number"
                min={1.9}
                max={5}
                step={0.01}
                value={settings.minPayout}
                onChange={(event) => setSettings((current) => ({ ...current, minPayout: Number(event.target.value) }))}
                className="mt-1"
              />
            </label>
          </div>
          <div className="mt-4 flex items-center justify-between gap-2">
            <p className="text-[9.5px] text-faint">Defaults preserve the 5-bot and 1.90× product rules.</p>
            <Button tone="primary" onClick={() => void saveSettings()} loading={saving}>Save settings</Button>
          </div>
        </Card>

        <Card>
          <SectionHead
            eyebrow="Kill switches"
            title="Emergency stops"
            description="Global stops everything. Bot and user scopes stop a single specialist or account."
            action={<Badge tone={activeSwitches.length ? "rose" : "mint"}>{activeSwitches.length} active</Badge>}
          />
          <div className="mt-3 flex flex-wrap gap-2">
            <Select value={scope} onChange={(event) => setScope(event.target.value as typeof scope)}>
              <option value="global">Global</option>
              <option value="bot">Bot</option>
              <option value="user">User</option>
            </Select>
            <Input value={key} onChange={(event) => setKey(event.target.value)} placeholder="all / aurora / user id" className="min-w-[150px] flex-1" />
            <Input value={reason} onChange={(event) => setReason(event.target.value)} placeholder="Reason" className="min-w-[150px] flex-1" />
          </div>
          <div className="mt-2 flex gap-2">
            <Button tone="danger" onClick={() => void setSwitch(true)} loading={busy === "switch-on"}><Lock size={12} /> Enable</Button>
            <Button tone="ghost" onClick={() => void setSwitch(false)} loading={busy === "switch-off"}><ShieldCheck size={12} /> Disable</Button>
          </div>
          <div className="mt-4 space-y-1.5">
            {activeSwitches.map((item) => (
              <div key={`${item.scope}:${item.key}`} className="flex items-center justify-between gap-2 rounded-xl border border-rose/20 bg-rose/[0.05] px-2.5 py-2">
                <div>
                  <p className="font-mono text-[10px] text-rose">{item.scope}:{item.key}</p>
                  <p className="text-[9px] text-muted">{item.reason || "No reason recorded"}</p>
                </div>
                <button
                  onClick={async () => {
                    setBusy(`off:${item.scope}:${item.key}`);
                    try {
                      await adminFetch("/api/admin/kill-switch", {
                        method: "POST",
                        body: JSON.stringify({ scope: item.scope, key: item.key, enabled: false, reason: "Disabled from console" }),
                      });
                      toast.success("Switch disabled");
                      onChanged();
                    } catch (error) {
                      toast.error("Could not disable", errorText(error));
                    } finally {
                      setBusy("");
                    }
                  }}
                  className="text-[9px] text-muted hover:text-white"
                >
                  {busy === `off:${item.scope}:${item.key}` ? "…" : <X size={13} />}
                </button>
              </div>
            ))}
            {!activeSwitches.length ? <p className="text-[10.5px] text-muted">No emergency stops are active.</p> : null}
          </div>

          <div className="mt-4 rounded-xl border border-white/[0.06] bg-black/20 p-2.5">
            <p className="text-[8.5px] font-semibold uppercase tracking-[0.14em] text-faint">Scope guide</p>
            <div className="mt-2 space-y-1.5 text-[9.5px]">
              <div className="flex justify-between gap-2"><span className="text-white">Global</span><span className="text-muted">All bots, all accounts</span></div>
              <div className="flex justify-between gap-2"><span className="text-white">Bot</span><span className="font-mono text-muted">aurora · pulse · nova · ember · zen</span></div>
              <div className="flex justify-between gap-2"><span className="text-white">User</span><span className="font-mono text-muted">user id from the Users tab</span></div>
            </div>
            <p className="mt-2 text-[8.5px] leading-relaxed text-faint">The engine re-checks every switch on each step. Disabling a switch lets existing runs continue from their next decision.</p>
          </div>

          <div className="mt-3">
            <p className="text-[8.5px] font-semibold uppercase tracking-[0.14em] text-faint">Recent control actions</p>
            <div className="mt-1.5 space-y-1">
              {overview.engine.audit
                .filter((item) => /kill|rollback|proposal|settings|user_/.test(item.action))
                .slice(0, 4)
                .map((item) => (
                  <div key={item.id} className="flex items-center justify-between gap-2 text-[9px]">
                    <span className="truncate text-muted">{item.action}</span>
                    <span className="shrink-0 text-faint">{timeAgo(item.createdAt)}</span>
                  </div>
                ))}
            </div>
          </div>
        </Card>
      </div>

      <Card>
        <SectionHead
          eyebrow="Risk feed"
          title="Recent safety events"
          description="Drawdown guards, live-loss pauses and support interventions."
          action={<Badge tone="gold">{overview.metrics.riskEvents} total</Badge>}
        />
        <div className="mt-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
          {overview.riskEvents.map((event) => (
            <div key={event.id} className="rounded-xl border border-gold/15 bg-gold/[0.04] p-2.5">
              <div className="flex items-start gap-2">
                <AlertTriangle size={13} className="mt-0.5 shrink-0 text-gold" />
                <div className="min-w-0">
                  <p className="text-[10.5px] font-medium text-white">{event.title}</p>
                  <p className="mt-0.5 line-clamp-2 text-[9px] leading-relaxed text-muted">{event.body}</p>
                  <p className="mt-1 text-[8.5px] text-faint">{event.userName} · {timeAgo(event.createdAt)}</p>
                </div>
              </div>
            </div>
          ))}
          {!overview.riskEvents.length ? <div className="sm:col-span-2 xl:col-span-4"><Empty title="No risk events" /></div> : null}
        </div>
      </Card>

      <div className="grid gap-4 xl:grid-cols-2">
        <Card>
          <SectionHead
            eyebrow="Governance"
            title="Pending parameter proposals"
            description="Tuning never activates itself. Approval creates a new parameter set."
          />
          <div className="mt-3 space-y-2">
            {pending.map((proposal) => (
              <div key={proposal.id} className="rounded-xl border border-white/[0.07] bg-black/20 p-2.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-mono text-[10px] text-white">{proposal.id} · base v{proposal.baseVersion}</p>
                  <Badge tone="gold">pending</Badge>
                </div>
                <p className="mt-1 break-all text-[9px] text-muted">{JSON.stringify(proposal.parameters)}</p>
                <div className="mt-2 flex gap-1.5">
                  <Button tone="primary" className="h-7 px-2.5 text-[9.5px]" onClick={() => void reviewProposal(proposal.id, "approved")} loading={busy === proposal.id}><Check size={11} /> Approve</Button>
                  <Button tone="ghost" className="h-7 px-2.5 text-[9.5px]" onClick={() => void reviewProposal(proposal.id, "rejected")} loading={busy === proposal.id}><X size={11} /> Reject</Button>
                </div>
              </div>
            ))}
            {!pending.length ? <p className="text-[10.5px] text-muted">No pending proposals.</p> : null}
          </div>
          <p className="mt-4 text-[9px] font-semibold uppercase tracking-[0.14em] text-faint">Parameter sets</p>
          <div className="mt-2 space-y-1.5">
            {overview.engine.parameterSets.map((set) => (
              <div key={set.id} className="flex items-center justify-between gap-2 rounded-xl bg-black/20 px-2.5 py-2">
                <span className={cn("text-[10px]", set.status === "active" ? "text-mint" : "text-muted")}>v{set.version} · {set.status}</span>
                {set.status !== "active" ? <Button tone="ghost" className="h-6 px-2 text-[9px]" onClick={() => void rollback(set.id)} loading={busy === set.id}>Restore</Button> : null}
              </div>
            ))}
          </div>
        </Card>

        <Card>
          <SectionHead
            eyebrow="Validation"
            title="Walk-forward backtest"
            description="Runs on the server feed. Real execution stays locked until the measured demo gate passes."
          />
          <div className="mt-3 flex flex-wrap gap-2">
            <Select value={botSlug} onChange={(event) => setBotSlug(event.target.value)}>
              {BOTS.map((bot) => <option key={bot.slug} value={bot.slug}>{bot.name}</option>)}
            </Select>
            <Select value={symbol} onChange={(event) => setSymbol(event.target.value)}>
              {MARKET_CATALOG.slice(0, 40).map((market) => <option key={market.symbol} value={market.symbol}>{market.label}</option>)}
            </Select>
            <Select value={contract} onChange={(event) => setContract(event.target.value)}>
              <option value="CALL">CALL</option>
              <option value="PUT">PUT</option>
              <option value="DIGITEVEN">DIGITEVEN</option>
              <option value="DIGITODD">DIGITODD</option>
            </Select>
            <Input type="number" min={1} max={300} value={duration} onChange={(event) => setDuration(Number(event.target.value))} className="w-20" />
            <Button tone="ghost" onClick={() => void backtest()} loading={busy === "backtest"}><RefreshCw size={12} /> Run</Button>
          </div>
          <div className="mt-3 space-y-1.5">
            {overview.engine.validation.slice(0, 8).map((item) => (
              <div key={item.comboKey} className="flex items-center justify-between gap-2 rounded-lg bg-black/20 px-2.5 py-1.5 text-[9.5px]">
                <span className="truncate text-muted">{item.comboKey}</span>
                <Badge tone={item.outOfSamplePassed ? "mint" : "rose"}>{item.outOfSamplePassed ? "OOS pass" : "OOS fail"}</Badge>
              </div>
            ))}
            {!overview.engine.validation.length ? <p className="text-[10.5px] text-muted">No validation runs stored.</p> : null}
          </div>
        </Card>
      </div>

      <Card>
        <SectionHead
          eyebrow="Measured edge"
          title="Combo gate status"
          description="Demo evidence is shown first. A combo must clear the measured profitability floor before real money is eligible."
          action={<Badge tone="neutral"><Gauge size={10} /> {gates.length} combos</Badge>}
        />
        {gates.length ? (
          <TableShell minWidth={860}>
            <thead>
              <tr>
                <Th>Combo</Th><Th>Trades</Th><Th>Win</Th><Th>Expectancy</Th><Th>95% LB</Th><Th>PF</Th><Th>Control p</Th><Th>Gate</Th>
              </tr>
            </thead>
            <tbody>
              {gates.slice(0, 20).map((row) => (
                <tr key={row.comboKey} className="hover:bg-white/[0.02]">
                  <td className="border-b border-white/[0.045] py-2.5 pr-3 font-mono text-[10px] text-white">{row.comboKey}</td>
                  <td className="border-b border-white/[0.045] py-2.5 pr-3 text-muted">{row.trades}</td>
                  <td className="border-b border-white/[0.045] py-2.5 pr-3 text-muted">{pct(row.winRate)}</td>
                  <td className="border-b border-white/[0.045] py-2.5 pr-3 font-mono text-muted">{row.expectancy.toFixed(4)}</td>
                  <td className="border-b border-white/[0.045] py-2.5 pr-3 font-mono text-muted">{row.expectancyLowerBound.toFixed(4)}</td>
                  <td className="border-b border-white/[0.045] py-2.5 pr-3 text-muted">{row.profitFactor}</td>
                  <td className="border-b border-white/[0.045] py-2.5 pr-3 text-muted">{row.controlPValue}</td>
                  <td className="border-b border-white/[0.045] py-2.5 pr-3">
                    <Badge tone={row.gate.eligible ? "mint" : "gold"}>{row.gate.eligible ? "eligible" : row.gate.reasons[0] ?? "locked"}</Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </TableShell>
        ) : <div className="mt-3"><Empty title="No combo evidence yet" description="Real trading stays locked until measured demo evidence exists." /></div>}
        <div className="mt-3 flex flex-wrap gap-3 text-[9px] text-faint">
          <span><Sparkles size={10} className="mr-1 inline text-mint" /> Demo evidence first</span>
          <span><ShieldAlert size={10} className="mr-1 inline text-gold" /> Real money still requires the 78.7% gate</span>
          <span><ShieldCheck size={10} className="mr-1 inline text-mint" /> Audit trail records every approval</span>
        </div>
      </Card>
    </div>
  );
}
