"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import {
  ROLES, MONTHS, computeScore, badge, canEditMember, formatDate, formatDateTime,
  type Profile, type Report, type Blocker, type AuditEntry,
  type CompletedTask, type IncompleteTask, type Permission,
} from "@/lib/tpms";

const T = {
  gd: "#0F4F2F", gm: "#1A7A4A", gl: "#D6EFE1", gp: "#F0FAF4",
  amb: "#B45309", apl: "#FEF3C7",
  red: "#B91C1C", rpl: "#FEE2E2",
  blu: "#1E40AF", blp: "#EFF6FF",
  ink: "#111827", slt: "#374151", mut: "#9CA3AF",
  bdr: "#E5E7EB", srf: "#F9FAFB", wht: "#FFFFFF",
};

interface Toast { msg: string; type: "ok" | "err"; }

// ── MAIN APP ────────────────────────────────────────────────────────────────
export default function TpmsApp({ currentUser }: { currentUser: Profile }) {
  const supabase = createClient();
  const router = useRouter();

  const [users, setUsers] = useState<Profile[]>([]);
  const [reports, setReports] = useState<Report[]>([]);
  const [blockers, setBlockers] = useState<Blocker[]>([]);
  const [auditLog, setAuditLog] = useState<AuditEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [view, setView] = useState("dashboard");
  const [toast, setToast] = useState<Toast | null>(null);

  function showToast(msg: string, type: "ok" | "err" = "ok") {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 3000);
  }

  const loadAll = useCallback(async () => {
    const [usersRes, reportsRes, blockersRes, auditRes] = await Promise.all([
      supabase.from("profiles").select("*").order("created_at"),
      supabase.from("reports").select("*").order("submitted_at"),
      supabase.from("blockers").select("*").order("opened_at"),
      currentUser.permission !== "member"
        ? supabase.from("audit_log").select("*").order("created_at")
        : Promise.resolve({ data: [] as AuditEntry[] }),
    ]);
    setUsers(usersRes.data || []);
    setReports((reportsRes.data || []) as unknown as Report[]);
    setBlockers((blockersRes.data || []) as unknown as Blocker[]);
    setAuditLog((auditRes.data || []) as AuditEntry[]);
    setLoading(false);
  }, [supabase, currentUser.permission]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  async function logAction(action: string, target: string) {
    await supabase.from("audit_log").insert({
      actor_id: currentUser.id,
      actor_name: currentUser.name,
      action,
      target,
    });
  }

  async function handleLogout() {
    await supabase.auth.signOut();
    router.push("/login");
    router.refresh();
  }

  if (loading) {
    return (
      <div style={{ padding: 60, textAlign: "center", color: T.mut, fontFamily: "sans-serif" }}>
        Loading Farmstarck TPMS…
      </div>
    );
  }

  const isSuperAdmin = currentUser.permission === "super_admin";
  const isAdmin = currentUser.permission === "admin";
  const canEditOthers = isSuperAdmin || isAdmin;

  const allowedViews = ["dashboard", "monthly", "weekly", "blockers"]
    .concat(canEditOthers ? ["audit"] : [])
    .concat(isSuperAdmin ? ["admin"] : []);
  const effectiveView = allowedViews.includes(view) ? view : "dashboard";

  const navItems = [
    { id: "dashboard", label: "Dashboard" },
    { id: "monthly", label: "Monthly Log" },
    { id: "weekly", label: "Weekly Reports" },
    { id: "blockers", label: "Blockers" },
  ]
    .concat(canEditOthers ? [{ id: "audit", label: "Audit Log" }] : [])
    .concat(isSuperAdmin ? [{ id: "admin", label: "Admin" }] : []);

  return (
    <div style={{ minHeight: "100vh", background: T.srf, fontFamily: "'Segoe UI', Arial, sans-serif", fontSize: 14, color: T.ink }}>
      <div style={{
        background: `linear-gradient(135deg, ${T.gd}, ${T.gm})`, padding: "0 24px", height: 56,
        display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 8, position: "sticky", top: 0, zIndex: 50,
      }}>
        <div style={{ color: T.wht, fontWeight: 800, fontSize: 16 }}>
          🌱 Farmstarck TPMS
          <span style={{ color: "#a7f3d0", fontWeight: 400, fontSize: 11, marginLeft: 10 }}>
            {currentUser.name} · {currentUser.role} · {isSuperAdmin ? "Super Admin" : isAdmin ? "Admin" : "Member"}
          </span>
        </div>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          {navItems.map((n) => (
            <button key={n.id} onClick={() => setView(n.id)} style={{
              padding: "6px 12px", borderRadius: 6, border: "1px solid rgba(255,255,255,.25)",
              background: effectiveView === n.id ? "rgba(255,255,255,.22)" : "rgba(255,255,255,.1)",
              color: T.wht, fontSize: 12, fontWeight: 600, cursor: "pointer",
            }}>{n.label}</button>
          ))}
          <button onClick={handleLogout} style={{
            padding: "6px 12px", borderRadius: 6, border: "1px solid rgba(255,255,255,.25)",
            background: "rgba(0,0,0,.15)", color: T.wht, fontSize: 12, fontWeight: 600, cursor: "pointer",
          }}>Sign out</button>
        </div>
      </div>

      {toast && (
        <div style={{
          position: "fixed", top: 70, right: 20, zIndex: 100, padding: "10px 16px", borderRadius: 8, fontSize: 13, fontWeight: 600,
          background: toast.type === "err" ? T.rpl : T.gl, color: toast.type === "err" ? T.red : T.gd,
          boxShadow: "0 4px 12px rgba(0,0,0,.1)",
        }}>{toast.msg}</div>
      )}

      <div style={{ maxWidth: 1100, margin: "0 auto", padding: "28px 16px" }}>
        {effectiveView === "dashboard" && (
          <DashboardView users={users} reports={reports} blockers={blockers} currentUser={currentUser} setView={setView} />
        )}
        {effectiveView === "monthly" && (
          <ReportListView type="monthly" users={users} reports={reports} currentUser={currentUser} supabase={supabase} reload={loadAll} logAction={logAction} showToast={showToast} />
        )}
        {effectiveView === "weekly" && (
          <ReportListView type="weekly" users={users} reports={reports} currentUser={currentUser} supabase={supabase} reload={loadAll} logAction={logAction} showToast={showToast} />
        )}
        {effectiveView === "blockers" && <BlockersView users={users} blockers={blockers} />}
        {effectiveView === "audit" && canEditOthers && <AuditLogView auditLog={auditLog} />}
        {effectiveView === "admin" && isSuperAdmin && (
          <AdminView users={users} currentUser={currentUser} supabase={supabase} reload={loadAll} logAction={logAction} showToast={showToast} />
        )}
      </div>
    </div>
  );
}

// ── DASHBOARD ────────────────────────────────────────────────────────────────
function DashboardView({ users, reports, blockers, currentUser, setView }: {
  users: Profile[]; reports: Report[]; blockers: Blocker[]; currentUser: Profile; setView: (v: string) => void;
}) {
  function avgScoreFor(userId: string) {
    const rs = reports.filter((r) => r.user_id === userId);
    if (!rs.length) return null;
    const scores = rs.map((r) => r.override ?? r.score);
    return Math.round(scores.reduce((a, b) => a + b, 0) / scores.length);
  }

  const allScores = reports.map((r) => r.override ?? r.score);
  const avgAll = allScores.length ? Math.round(allScores.reduce((a, b) => a + b, 0) / allScores.length) : null;
  const openBlockers = blockers.filter((b) => b.status === "open");

  return (
    <div>
      <div style={{ display: "flex", gap: 12, flexWrap: "wrap", marginBottom: 24 }}>
        {[
          { label: "Team Members", val: users.length },
          { label: "Monthly Reports", val: reports.filter((r) => r.type === "monthly").length },
          { label: "Weekly Reports", val: reports.filter((r) => r.type === "weekly").length },
          { label: "Open Blockers", val: openBlockers.length },
          { label: "Avg Team Score", val: avgAll !== null ? avgAll + "%" : "—" },
        ].map((s, i) => (
          <div key={i} style={{ flex: 1, minWidth: 120, background: T.wht, border: `1px solid ${T.bdr}`, borderRadius: 10, padding: "14px 18px", textAlign: "center" }}>
            <div style={{ fontSize: 24, fontWeight: 800, color: T.gm }}>{s.val}</div>
            <div style={{ fontSize: 11, color: T.mut, marginTop: 2 }}>{s.label}</div>
          </div>
        ))}
      </div>

      <div style={{ padding: "10px 16px", background: T.blp, color: T.blu, borderRadius: 8, fontSize: 13, marginBottom: 20 }}>
        Everyone can see the full team&apos;s performance. Only you can edit your own logs
        {currentUser.permission !== "member"
          ? ` — and as ${currentUser.permission === "super_admin" ? "Super Admin" : "Admin"}, you can also edit and override anyone's.`
          : "."}
      </div>

      <div style={{ fontWeight: 800, fontSize: 16, marginBottom: 14 }}>Team Overview</div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(280px,1fr))", gap: 14 }}>
        {users.map((u) => {
          const sc = avgScoreFor(u.id);
          const b = sc !== null ? badge(sc) : null;
          const rptCount = reports.filter((r) => r.user_id === u.id).length;
          const editable = canEditMember(currentUser, u.id);
          const hasBlocker = blockers.some((bl) => bl.tagged_id === u.id && bl.status === "open");

          return (
            <div key={u.id} style={{ background: T.wht, border: `1px solid ${T.bdr}`, borderRadius: 10, overflow: "hidden" }}>
              <div style={{ padding: 14, display: "flex", gap: 10, alignItems: "center" }}>
                <div style={{ width: 38, height: 38, borderRadius: "50%", background: `linear-gradient(135deg, ${T.gm}, ${T.gd})`, color: T.wht, display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 800, fontSize: 13 }}>
                  {u.name.slice(0, 2).toUpperCase()}
                </div>
                <div style={{ flex: 1 }}>
                  <div style={{ fontWeight: 700, fontSize: 14 }}>{u.name}</div>
                  <div style={{ fontSize: 11, color: T.mut }}>{u.role}</div>
                </div>
                {hasBlocker && <span style={{ fontSize: 10, fontWeight: 700, padding: "2px 8px", borderRadius: 12, background: T.rpl, color: T.red }}>Blocker</span>}
                {!u.is_active && <span style={{ fontSize: 10, fontWeight: 700, padding: "2px 8px", borderRadius: 12, background: T.srf, color: T.mut, border: `1px solid ${T.bdr}` }}>Deactivated</span>}
                {u.is_active && !editable && <span style={{ fontSize: 10, fontWeight: 700, padding: "2px 8px", borderRadius: 12, background: T.srf, color: T.mut, border: `1px solid ${T.bdr}` }}>View only</span>}
              </div>
              <div style={{ padding: "0 14px 14px" }}>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, color: T.mut, marginBottom: 4 }}>
                  <span>Computed score</span>
                  <span>{sc !== null ? <><b style={{ color: b!.color }}>{sc}%</b> <span style={{ fontSize: 10, fontWeight: 700, padding: "1px 7px", borderRadius: 10, background: b!.bg, color: b!.color }}>{b!.label}</span></> : "No data"}</span>
                </div>
                <div style={{ background: T.bdr, height: 6, borderRadius: 99, overflow: "hidden" }}>
                  <div style={{ width: `${sc || 0}%`, height: "100%", background: b ? b.color : T.bdr, borderRadius: 99 }} />
                </div>
                <div style={{ fontSize: 11, color: T.mut, marginTop: 6 }}>{rptCount} report{rptCount !== 1 ? "s" : ""}</div>
              </div>
              {editable && u.is_active && (
                <div style={{ borderTop: `1px solid ${T.bdr}`, padding: 10, display: "flex", gap: 6 }}>
                  <button onClick={() => setView("monthly")} style={{ flex: 1, padding: "6px 0", borderRadius: 6, border: "none", background: `linear-gradient(135deg, ${T.gm}, ${T.gd})`, color: T.wht, fontWeight: 700, fontSize: 11, cursor: "pointer" }}>+ Monthly</button>
                  <button onClick={() => setView("weekly")} style={{ flex: 1, padding: "6px 0", borderRadius: 6, border: `1px solid ${T.bdr}`, background: T.wht, color: T.slt, fontWeight: 700, fontSize: 11, cursor: "pointer" }}>+ Weekly</button>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ── REPORT LIST VIEW ──────────────────────────────────────────────────────────
function ReportListView({ type, users, reports, currentUser, supabase, reload, logAction, showToast }: {
  type: "monthly" | "weekly"; users: Profile[]; reports: Report[]; currentUser: Profile;
  supabase: ReturnType<typeof createClient>; reload: () => Promise<void>;
  logAction: (action: string, target: string) => Promise<void>; showToast: (m: string, t?: "ok" | "err") => void;
}) {
  const [showForm, setShowForm] = useState(false);
  const [targetUserId, setTargetUserId] = useState(currentUser.id);
  const [editingReport, setEditingReport] = useState<Report | null>(null);

  const editableUsers = users.filter((u) => canEditMember(currentUser, u.id) && u.is_active);
  const filteredReports = reports.filter((r) => r.type === type);

  async function handleSubmitReport(reportInput: {
    userId: string; period: string; completedTasks: CompletedTask[]; incompleteTasks: IncompleteTask[]; plan: string; daysLate: number;
  }) {
    const { final, breakdown } = computeScore(reportInput);
    const targetUser = users.find((u) => u.id === reportInput.userId)!;

    if (editingReport) {
      const { error } = await supabase.from("reports").update({
        period: reportInput.period,
        completed_tasks: reportInput.completedTasks,
        incomplete_tasks: reportInput.incompleteTasks,
        plan: reportInput.plan,
        days_late: reportInput.daysLate,
        score: final,
        breakdown,
        edited_at: new Date().toISOString(),
      }).eq("id", editingReport.id);

      if (error) { showToast("Failed to save: " + error.message, "err"); return; }
      await logAction(`Edited ${type} report for ${targetUser.name} (${reportInput.period})`, targetUser.name);
    } else {
      const { error } = await supabase.from("reports").insert({
        type,
        user_id: reportInput.userId,
        period: reportInput.period,
        completed_tasks: reportInput.completedTasks,
        incomplete_tasks: reportInput.incompleteTasks,
        plan: reportInput.plan,
        days_late: reportInput.daysLate,
        score: final,
        breakdown,
        submitted_by: currentUser.id,
        submitted_by_name: currentUser.name,
      });

      if (error) { showToast("Failed to save: " + error.message, "err"); return; }
      await logAction(`Submitted ${type} report for ${targetUser.name} (${reportInput.period})`, targetUser.name);

      const blockerTasks = reportInput.incompleteTasks.filter((t) => t.taggedId);
      if (blockerTasks.length > 0) {
        await supabase.from("blockers").insert(
          blockerTasks.map((t) => ({
            reporter_id: reportInput.userId,
            reporter_name: targetUser.name,
            period: reportInput.period,
            task_blocked: t.desc || "(no description)",
            description: t.reason,
            tagged_id: t.taggedId,
            status: "open",
          }))
        );
      }
    }

    await reload();
    setShowForm(false);
    setEditingReport(null);
    showToast(`Report saved. Computed score: ${final}% (${badge(final).label})`);
  }

  function startEdit(report: Report) {
    setTargetUserId(report.user_id);
    setEditingReport(report);
    setShowForm(true);
  }

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 18, flexWrap: "wrap", gap: 10 }}>
        <div>
          <div style={{ fontWeight: 800, fontSize: 18 }}>{type === "monthly" ? "Monthly Log" : "Weekly Reports"}</div>
          <div style={{ fontSize: 12, color: T.mut }}>{type === "monthly" ? "Jul 2025 – Jun 2026" : "Jun 2026 – Dec 2028"}</div>
        </div>
        {!showForm && (
          <button onClick={() => { setEditingReport(null); setTargetUserId(currentUser.id); setShowForm(true); }} style={{
            padding: "9px 16px", borderRadius: 8, border: "none", background: `linear-gradient(135deg, ${T.gm}, ${T.gd})`,
            color: T.wht, fontWeight: 700, fontSize: 13, cursor: "pointer",
          }}>+ Submit Report</button>
        )}
      </div>

      {showForm ? (
        <ReportForm
          type={type}
          editableUsers={editableUsers}
          allUsers={users}
          defaultUserId={targetUserId}
          editingReport={editingReport}
          onSubmit={handleSubmitReport}
          onCancel={() => { setShowForm(false); setEditingReport(null); }}
        />
      ) : (
        <ReportTable users={users} reports={filteredReports} currentUser={currentUser} onEdit={startEdit} supabase={supabase} reload={reload} logAction={logAction} showToast={showToast} />
      )}
    </div>
  );
}

// ── TASK ROW ──────────────────────────────────────────────────────────────────
function TaskRow({ task, index, kind, members, onChange, onRemove }: {
  task: any; index: number; kind: "completed" | "incomplete"; members: Profile[];
  onChange: (i: number, field: string, val: string) => void; onRemove: (i: number) => void;
}) {
  if (kind === "completed") {
    return (
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 36px", gap: 8, padding: "10px 14px", borderBottom: `1px solid ${T.bdr}` }}>
        <div>
          <label style={{ fontSize: 10, color: T.mut, fontWeight: 700, textTransform: "uppercase", display: "block", marginBottom: 3 }}>Task description</label>
          <input value={task.desc} onChange={(e) => onChange(index, "desc", e.target.value)} placeholder="What was completed"
            style={{ width: "100%", border: `1px solid ${T.bdr}`, borderRadius: 6, padding: "8px 10px", fontSize: 13, boxSizing: "border-box" }} />
        </div>
        <div>
          <label style={{ fontSize: 10, color: T.mut, fontWeight: 700, textTransform: "uppercase", display: "block", marginBottom: 3 }}>Evidence (URL / screenshot / confirmation)</label>
          <input value={task.evidence} onChange={(e) => onChange(index, "evidence", e.target.value)} placeholder="Required for credit"
            style={{ width: "100%", border: `1px solid ${T.bdr}`, borderRadius: 6, padding: "8px 10px", fontSize: 13, boxSizing: "border-box" }} />
          <span style={{ fontSize: 10, fontWeight: 700, padding: "2px 7px", borderRadius: 10, display: "inline-block", marginTop: 4, background: task.evidence.trim() ? T.gl : T.rpl, color: task.evidence.trim() ? T.gd : T.red }}>
            {task.evidence.trim() ? "Evidence attached" : "Missing, will not count"}
          </span>
        </div>
        <div style={{ display: "flex", alignItems: "flex-end" }}>
          <button onClick={() => onRemove(index)} style={{ width: 32, height: 32, borderRadius: 6, border: "none", background: T.rpl, color: T.red, cursor: "pointer", fontWeight: 700 }}>✕</button>
        </div>
      </div>
    );
  }
  return (
    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr 36px", gap: 8, padding: "10px 14px", borderBottom: `1px solid ${T.bdr}` }}>
      <div>
        <label style={{ fontSize: 10, color: T.mut, fontWeight: 700, textTransform: "uppercase", display: "block", marginBottom: 3 }}>Task description</label>
        <input value={task.desc} onChange={(e) => onChange(index, "desc", e.target.value)} placeholder="What wasn't finished"
          style={{ width: "100%", border: `1px solid ${T.bdr}`, borderRadius: 6, padding: "8px 10px", fontSize: 13, boxSizing: "border-box" }} />
      </div>
      <div>
        <label style={{ fontSize: 10, color: T.mut, fontWeight: 700, textTransform: "uppercase", display: "block", marginBottom: 3 }}>Reason</label>
        <input value={task.reason} onChange={(e) => onChange(index, "reason", e.target.value)} placeholder="Why it wasn't done"
          style={{ width: "100%", border: `1px solid ${T.bdr}`, borderRadius: 6, padding: "8px 10px", fontSize: 13, boxSizing: "border-box" }} />
      </div>
      <div>
        <label style={{ fontSize: 10, color: T.mut, fontWeight: 700, textTransform: "uppercase", display: "block", marginBottom: 3 }}>Tag blocker</label>
        <select value={task.taggedId} onChange={(e) => onChange(index, "taggedId", e.target.value)}
          style={{ width: "100%", border: `1px solid ${T.bdr}`, borderRadius: 6, padding: "8px 10px", fontSize: 13, boxSizing: "border-box" }}>
          <option value="">— No tag —</option>
          {members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
        </select>
      </div>
      <div style={{ display: "flex", alignItems: "flex-end" }}>
        <button onClick={() => onRemove(index)} style={{ width: 32, height: 32, borderRadius: 6, border: "none", background: T.rpl, color: T.red, cursor: "pointer", fontWeight: 700 }}>✕</button>
      </div>
    </div>
  );
}

// ── REPORT FORM ───────────────────────────────────────────────────────────────
function ReportForm({ type, editableUsers, allUsers, defaultUserId, editingReport, onSubmit, onCancel }: {
  type: "monthly" | "weekly"; editableUsers: Profile[]; allUsers: Profile[]; defaultUserId: string;
  editingReport: Report | null;
  onSubmit: (input: { userId: string; period: string; completedTasks: CompletedTask[]; incompleteTasks: IncompleteTask[]; plan: string; daysLate: number; }) => void;
  onCancel: () => void;
}) {
  const [userId, setUserId] = useState(defaultUserId);
  const [period, setPeriod] = useState(editingReport?.period || (type === "monthly" ? MONTHS[0] : ""));
  const [daysLate, setDaysLate] = useState(editingReport?.days_late || 0);
  const [completedTasks, setCompletedTasks] = useState<CompletedTask[]>(editingReport?.completed_tasks || []);
  const [incompleteTasks, setIncompleteTasks] = useState<IncompleteTask[]>(editingReport?.incomplete_tasks || []);
  const [plan, setPlan] = useState(editingReport?.plan || "");

  const { final, breakdown } = computeScore({ completedTasks, incompleteTasks, plan, daysLate });
  const b = badge(final);

  function updateCompleted(i: number, field: string, val: string) {
    setCompletedTasks((prev) => prev.map((t, idx) => (idx === i ? { ...t, [field]: val } : t)));
  }
  function updateIncomplete(i: number, field: string, val: string) {
    setIncompleteTasks((prev) => prev.map((t, idx) => (idx === i ? { ...t, [field]: val } : t)));
  }

  function handleSubmit() {
    if (!userId) { alert("Select a team member."); return; }
    if (!period) { alert("Select a period."); return; }
    if (completedTasks.length === 0 && incompleteTasks.length === 0) { alert("Add at least one task."); return; }
    if (!plan.trim()) { alert("Add your plan for the next period."); return; }
    onSubmit({ userId, period, completedTasks, incompleteTasks, plan, daysLate });
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
        <div>
          <label style={{ fontSize: 12, fontWeight: 700, color: T.slt, display: "block", marginBottom: 5 }}>Team member</label>
          <select value={userId} onChange={(e) => setUserId(e.target.value)}
            style={{ width: "100%", border: `1px solid ${T.bdr}`, borderRadius: 8, padding: "9px 12px", fontSize: 13, boxSizing: "border-box" }}>
            {editableUsers.map((u) => <option key={u.id} value={u.id}>{u.name} ({u.role})</option>)}
          </select>
        </div>
        <div>
          <label style={{ fontSize: 12, fontWeight: 700, color: T.slt, display: "block", marginBottom: 5 }}>Period</label>
          {type === "monthly" ? (
            <select value={period} onChange={(e) => setPeriod(e.target.value)}
              style={{ width: "100%", border: `1px solid ${T.bdr}`, borderRadius: 8, padding: "9px 12px", fontSize: 13, boxSizing: "border-box" }}>
              {MONTHS.map((m) => <option key={m}>{m}</option>)}
            </select>
          ) : (
            <input value={period} onChange={(e) => setPeriod(e.target.value)} placeholder="e.g. Week of 16 Jun 2026"
              style={{ width: "100%", border: `1px solid ${T.bdr}`, borderRadius: 8, padding: "9px 12px", fontSize: 13, boxSizing: "border-box" }} />
          )}
        </div>
      </div>

      <div>
        <label style={{ fontSize: 12, fontWeight: 700, color: T.slt, display: "block", marginBottom: 5 }}>Days late (0 if on time)</label>
        <input type="number" min={0} value={daysLate} onChange={(e) => setDaysLate(+e.target.value || 0)}
          style={{ width: 100, border: `1px solid ${T.bdr}`, borderRadius: 8, padding: "9px 12px", fontSize: 13, boxSizing: "border-box" }} />
      </div>

      <div style={{ border: `1px solid ${T.bdr}`, borderRadius: 8 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "10px 14px", background: T.gp, borderBottom: `1px solid ${T.bdr}` }}>
          <strong style={{ fontSize: 12, color: T.gd }}>Completed tasks</strong>
          <button onClick={() => setCompletedTasks((p) => p.concat([{ desc: "", evidence: "" }]))} style={{ padding: "5px 10px", borderRadius: 6, border: "none", background: T.gm, color: T.wht, fontSize: 11, fontWeight: 700, cursor: "pointer" }}>+ Add task</button>
        </div>
        {completedTasks.length === 0 && <div style={{ padding: 14, fontSize: 12, color: T.mut }}>No completed tasks yet.</div>}
        {completedTasks.map((t, i) => (
          <TaskRow key={i} task={t} index={i} kind="completed" members={allUsers} onChange={updateCompleted} onRemove={(idx) => setCompletedTasks((p) => p.filter((_, x) => x !== idx))} />
        ))}
      </div>

      <div style={{ border: `1px solid ${T.bdr}`, borderRadius: 8 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "10px 14px", background: T.apl, borderBottom: `1px solid ${T.bdr}` }}>
          <strong style={{ fontSize: 12, color: T.amb }}>Incomplete tasks</strong>
          <button onClick={() => setIncompleteTasks((p) => p.concat([{ desc: "", reason: "", taggedId: "" }]))} style={{ padding: "5px 10px", borderRadius: 6, border: "none", background: T.amb, color: T.wht, fontSize: 11, fontWeight: 700, cursor: "pointer" }}>+ Add task</button>
        </div>
        {incompleteTasks.length === 0 && <div style={{ padding: 14, fontSize: 12, color: T.mut }}>No incomplete tasks. Leave empty if everything was finished.</div>}
        {incompleteTasks.map((t, i) => (
          <TaskRow key={i} task={t} index={i} kind="incomplete" members={allUsers.filter((m) => m.id !== userId)} onChange={updateIncomplete} onRemove={(idx) => setIncompleteTasks((p) => p.filter((_, x) => x !== idx))} />
        ))}
      </div>

      <div>
        <label style={{ fontSize: 12, fontWeight: 700, color: T.slt, display: "block", marginBottom: 5 }}>Plan for {type === "monthly" ? "next month" : "next week"}</label>
        <textarea value={plan} onChange={(e) => setPlan(e.target.value)} rows={3} placeholder="List planned tasks with priorities and expected completion."
          style={{ width: "100%", border: `1px solid ${T.bdr}`, borderRadius: 8, padding: "9px 12px", fontSize: 13, boxSizing: "border-box", resize: "vertical", fontFamily: "inherit" }} />
      </div>

      <div style={{ background: T.gp, border: `1px solid ${T.gl}`, borderRadius: 8, padding: 16 }}>
        <div style={{ fontWeight: 700, fontSize: 13, color: T.gd, marginBottom: 10 }}>
          Live score preview <span style={{ fontSize: 9, background: T.blu, color: T.wht, padding: "2px 7px", borderRadius: 10, fontWeight: 700, marginLeft: 6 }}>AUTO-CALCULATED</span>
        </div>
        {[
          ["Task completion (40%)", breakdown.completionRate],
          ["Evidence quality (20%)", breakdown.evidenceRate],
          ["Blocker handling (20%)", breakdown.blockerScore],
          ["Planning completeness (10%)", breakdown.planningScore],
          ["Submission timing (10%)", breakdown.timingScore],
        ].map(([label, val], i) => (
          <div key={i} style={{ display: "flex", justifyContent: "space-between", fontSize: 12, padding: "5px 0", borderBottom: i < 4 ? `1px dashed ${T.bdr}` : "none" }}>
            <span>{label}</span><span style={{ fontWeight: 700 }}>{val}%</span>
          </div>
        ))}
        <div style={{ marginTop: 10, background: T.gl, borderRadius: 8, padding: "12px 16px", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <span style={{ fontWeight: 700, color: T.gd }}>Computed final score</span>
          <span style={{ fontWeight: 800, fontSize: 22, color: b.color }}>{final}%</span>
        </div>
      </div>

      <div style={{ display: "flex", gap: 10 }}>
        <button onClick={handleSubmit} style={{ flex: 1, padding: "11px 0", borderRadius: 8, border: "none", background: `linear-gradient(135deg, ${T.gm}, ${T.gd})`, color: T.wht, fontWeight: 700, fontSize: 14, cursor: "pointer" }}>
          {editingReport ? "Save changes" : "Submit report"}
        </button>
        <button onClick={onCancel} style={{ padding: "11px 20px", borderRadius: 8, border: `1px solid ${T.bdr}`, background: T.wht, color: T.slt, fontWeight: 700, fontSize: 14, cursor: "pointer" }}>Cancel</button>
      </div>
    </div>
  );
}

// ── REPORT TABLE ──────────────────────────────────────────────────────────────
function ReportTable({ users, reports, currentUser, onEdit, supabase, reload, logAction, showToast }: {
  users: Profile[]; reports: Report[]; currentUser: Profile; onEdit: (r: Report) => void;
  supabase: ReturnType<typeof createClient>; reload: () => Promise<void>;
  logAction: (action: string, target: string) => Promise<void>; showToast: (m: string, t?: "ok" | "err") => void;
}) {
  const [breakdownFor, setBreakdownFor] = useState<string | null>(null);
  const [overrideFor, setOverrideFor] = useState<string | null>(null);
  const [overrideVal, setOverrideVal] = useState("");
  const [overrideReason, setOverrideReason] = useState("");

  if (reports.length === 0) {
    return <div style={{ textAlign: "center", color: T.mut, padding: 40, background: T.wht, border: `1px solid ${T.bdr}`, borderRadius: 10 }}>No reports yet.</div>;
  }

  async function saveOverride() {
    const num = parseInt(overrideVal);
    if (isNaN(num) || num < 0 || num > 100) { showToast("Enter a number 0-100.", "err"); return; }
    if (!overrideReason.trim()) { showToast("A reason is required.", "err"); return; }
    const report = reports.find((r) => r.id === overrideFor)!;
    const targetUser = users.find((u) => u.id === report.user_id)!;

    const { error } = await supabase.from("reports").update({ override: num, override_reason: overrideReason }).eq("id", overrideFor);
    if (error) { showToast("Failed: " + error.message, "err"); return; }

    await logAction(`Overrode score for ${targetUser.name} (${report.period}): ${report.score}% → ${num}%. Reason: ${overrideReason}`, targetUser.name);
    await reload();
    setOverrideFor(null); setOverrideVal(""); setOverrideReason("");
    showToast("Override saved — visible to both you and the team member.");
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      {reports.slice().reverse().map((r) => {
        const user = users.find((u) => u.id === r.user_id);
        const effective = r.override ?? r.score;
        const b = badge(effective);
        const editable = canEditMember(currentUser, r.user_id);
        const isOverridden = r.override !== null && r.override !== undefined;

        return (
          <div key={r.id} style={{ background: T.wht, border: `1px solid ${T.bdr}`, borderRadius: 10, padding: 14 }}>
            <div style={{ display: "flex", gap: 12, alignItems: "flex-start" }}>
              <div style={{ width: 34, height: 34, borderRadius: "50%", background: `linear-gradient(135deg, ${T.gm}, ${T.gd})`, color: T.wht, display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 800, fontSize: 11, flexShrink: 0 }}>
                {user?.name.slice(0, 2).toUpperCase()}
              </div>
              <div style={{ flex: 1 }}>
                <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: 6 }}>
                  <strong>{user?.name} · {r.period}</strong>
                  <span>
                    {isOverridden && <span style={{ fontSize: 12, color: T.mut, textDecoration: "line-through", marginRight: 6 }}>{r.score}%</span>}
                    <span style={{ fontSize: 11, fontWeight: 700, padding: "2px 9px", borderRadius: 12, background: b.bg, color: b.color }}>{b.label} {effective}%</span>
                    {isOverridden
                      ? <span style={{ fontSize: 9, background: T.amb, color: T.wht, padding: "2px 7px", borderRadius: 10, fontWeight: 700, marginLeft: 4 }}>ADJUSTED</span>
                      : <span style={{ fontSize: 9, background: T.blu, color: T.wht, padding: "2px 7px", borderRadius: 10, fontWeight: 700, marginLeft: 4 }}>AUTO</span>}
                  </span>
                </div>
                <div style={{ fontSize: 12, color: T.mut, marginTop: 4 }}>
                  {r.completed_tasks.length} completed · {r.incomplete_tasks.length} incomplete · submitted by {r.submitted_by_name} on {formatDate(r.submitted_at)}
                  {r.edited_at && <span> · edited {formatDate(r.edited_at)}</span>}
                </div>
                {isOverridden && <div style={{ fontSize: 11, color: T.amb, marginTop: 4 }}>Override reason: {r.override_reason}</div>}

                <div style={{ marginTop: 8, display: "flex", gap: 6, flexWrap: "wrap" }}>
                  <button onClick={() => setBreakdownFor(breakdownFor === r.id ? null : r.id)} style={{ padding: "5px 10px", borderRadius: 6, border: `1px solid ${T.bdr}`, background: T.wht, color: T.slt, fontSize: 11, fontWeight: 700, cursor: "pointer" }}>
                    {breakdownFor === r.id ? "Hide breakdown" : "View breakdown"}
                  </button>
                  {editable && (
                    <button onClick={() => onEdit(r)} style={{ padding: "5px 10px", borderRadius: 6, border: `1px solid ${T.bdr}`, background: T.wht, color: T.slt, fontSize: 11, fontWeight: 700, cursor: "pointer" }}>Edit</button>
                  )}
                  {(currentUser.permission === "super_admin" || currentUser.permission === "admin") && (
                    <button onClick={() => { setOverrideFor(r.id); setOverrideVal(String(effective)); setOverrideReason(""); }} style={{ padding: "5px 10px", borderRadius: 6, border: "none", background: T.apl, color: T.amb, fontSize: 11, fontWeight: 700, cursor: "pointer" }}>Override score</button>
                  )}
                </div>

                {breakdownFor === r.id && (
                  <div style={{ marginTop: 10, background: T.srf, borderRadius: 8, padding: 12 }}>
                    {[
                      ["Task completion (40%)", r.breakdown.completionRate],
                      ["Evidence quality (20%)", r.breakdown.evidenceRate],
                      ["Blocker handling (20%)", r.breakdown.blockerScore],
                      ["Planning completeness (10%)", r.breakdown.planningScore],
                      ["Submission timing (10%)", r.breakdown.timingScore],
                    ].map(([label, val], i) => (
                      <div key={i} style={{ display: "flex", justifyContent: "space-between", fontSize: 12, padding: "4px 0" }}>
                        <span style={{ color: T.slt }}>{label}</span><span style={{ fontWeight: 700 }}>{val}%</span>
                      </div>
                    ))}
                  </div>
                )}

                {overrideFor === r.id && (
                  <div style={{ marginTop: 10, background: T.apl, border: `1px dashed ${T.amb}`, borderRadius: 8, padding: 12 }}>
                    <div style={{ fontSize: 12, fontWeight: 700, color: T.amb, marginBottom: 8 }}>CEO / Admin override — visible to {user?.name}</div>
                    <input type="number" min={0} max={100} value={overrideVal} onChange={(e) => setOverrideVal(e.target.value)} placeholder="New score 0-100"
                      style={{ width: "100%", border: `1px solid ${T.bdr}`, borderRadius: 6, padding: "8px 10px", fontSize: 13, marginBottom: 8, boxSizing: "border-box" }} />
                    <textarea value={overrideReason} onChange={(e) => setOverrideReason(e.target.value)} placeholder="Reason for override (required, visible to team member)" rows={2}
                      style={{ width: "100%", border: `1px solid ${T.bdr}`, borderRadius: 6, padding: "8px 10px", fontSize: 13, marginBottom: 8, boxSizing: "border-box", fontFamily: "inherit" }} />
                    <div style={{ display: "flex", gap: 8 }}>
                      <button onClick={saveOverride} style={{ padding: "7px 14px", borderRadius: 6, border: "none", background: T.amb, color: T.wht, fontWeight: 700, fontSize: 12, cursor: "pointer" }}>Save override</button>
                      <button onClick={() => setOverrideFor(null)} style={{ padding: "7px 14px", borderRadius: 6, border: `1px solid ${T.bdr}`, background: T.wht, color: T.slt, fontWeight: 700, fontSize: 12, cursor: "pointer" }}>Cancel</button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

// ── BLOCKERS VIEW ──────────────────────────────────────────────────────────────
function BlockersView({ users, blockers }: { users: Profile[]; blockers: Blocker[] }) {
  const open = blockers.filter((b) => b.status === "open");
  return (
    <div>
      <div style={{ fontWeight: 800, fontSize: 18, marginBottom: 4 }}>Blocker Board</div>
      <div style={{ fontSize: 12, color: T.mut, marginBottom: 16 }}>Active blockers across the team. 7+ days open escalates to the Super Admin.</div>
      <div style={{ background: T.wht, border: `1px solid ${T.bdr}`, borderRadius: 10, overflow: "hidden" }}>
        <table style={{ width: "100%", fontSize: 13, borderCollapse: "collapse" }}>
          <thead>
            <tr style={{ background: T.gm, color: T.wht }}>
              {["Ref", "Opened", "Reporter", "Task blocked", "Tagged member", "Status"].map((h) => (
                <th key={h} style={{ padding: "10px 12px", textAlign: "left", fontSize: 11 }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {open.length === 0 ? (
              <tr><td colSpan={6} style={{ textAlign: "center", padding: 24, color: T.mut }}>No active blockers.</td></tr>
            ) : open.map((b) => {
              const tagged = users.find((u) => u.id === b.tagged_id);
              return (
                <tr key={b.id} style={{ borderBottom: `1px solid ${T.bdr}` }}>
                  <td style={{ padding: "10px 12px" }}><strong>{b.id.slice(0, 8)}</strong></td>
                  <td style={{ padding: "10px 12px" }}>{formatDate(b.opened_at)}</td>
                  <td style={{ padding: "10px 12px" }}>{b.reporter_name}</td>
                  <td style={{ padding: "10px 12px" }}>{b.task_blocked}</td>
                  <td style={{ padding: "10px 12px" }}>{tagged ? <span style={{ fontSize: 11, fontWeight: 700, padding: "2px 8px", borderRadius: 10, background: T.apl, color: T.amb }}>@{tagged.name}</span> : "—"}</td>
                  <td style={{ padding: "10px 12px" }}><span style={{ fontSize: 11, fontWeight: 700, padding: "2px 8px", borderRadius: 10, background: T.rpl, color: T.red }}>Open</span></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ── AUDIT LOG VIEW ─────────────────────────────────────────────────────────────
function AuditLogView({ auditLog }: { auditLog: AuditEntry[] }) {
  return (
    <div>
      <div style={{ fontWeight: 800, fontSize: 18, marginBottom: 4 }}>Audit Log</div>
      <div style={{ fontSize: 12, color: T.mut, marginBottom: 16 }}>Every action that creates, edits, or overrides data is recorded here, with who did it and when.</div>
      <div style={{ background: T.wht, border: `1px solid ${T.bdr}`, borderRadius: 10, overflow: "hidden" }}>
        <table style={{ width: "100%", fontSize: 13, borderCollapse: "collapse" }}>
          <thead>
            <tr style={{ background: T.gd, color: T.wht }}>
              {["Timestamp", "Actor", "Action"].map((h) => (
                <th key={h} style={{ padding: "10px 12px", textAlign: "left", fontSize: 11 }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {auditLog.length === 0 ? (
              <tr><td colSpan={3} style={{ textAlign: "center", padding: 24, color: T.mut }}>No actions logged yet.</td></tr>
            ) : auditLog.slice().reverse().map((a) => (
              <tr key={a.id} style={{ borderBottom: `1px solid ${T.bdr}` }}>
                <td style={{ padding: "10px 12px", whiteSpace: "nowrap", color: T.mut, fontSize: 12 }}>{formatDateTime(a.created_at)}</td>
                <td style={{ padding: "10px 12px", fontWeight: 700 }}>{a.actor_name}</td>
                <td style={{ padding: "10px 12px" }}>{a.action}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ── ADMIN VIEW ─────────────────────────────────────────────────────────────────
function AdminView({ users, currentUser, supabase, reload, logAction, showToast }: {
  users: Profile[]; currentUser: Profile; supabase: ReturnType<typeof createClient>;
  reload: () => Promise<void>; logAction: (action: string, target: string) => Promise<void>;
  showToast: (m: string, t?: "ok" | "err") => void;
}) {
  const [newName, setNewName] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [newRole, setNewRole] = useState<string>(ROLES[0]);
  const [newPermission, setNewPermission] = useState<Permission>("member");

  async function addMember() {
    if (!newName.trim()) { showToast("Enter a name.", "err"); return; }
    if (!newEmail.trim() || !newEmail.includes("@")) { showToast("Enter a valid email.", "err"); return; }

    const { error } = await supabase.from("profiles").insert({
      email: newEmail.trim(),
      invited_email: newEmail.trim(),
      name: newName.trim(),
      role: newRole,
      permission: newPermission,
      is_provisioned: false,
    });

    if (error) {
      showToast("Failed to add member: " + error.message, "err");
      return;
    }

    await logAction(`Added new team member: ${newName.trim()} (${newRole})`, newName.trim());
    await reload();
    setNewName(""); setNewEmail("");
    showToast(`${newName.trim()} added. They can sign in with their email to receive a magic link.`);
  }

  async function changeField(userId: string, field: "role" | "permission", value: string) {
    const targetUser = users.find((u) => u.id === userId)!;
    const { error } = await supabase.from("profiles").update({ [field]: value }).eq("id", userId);
    if (error) { showToast("Failed: " + error.message, "err"); return; }
    await logAction(`Changed ${field} for ${targetUser.name} to "${value}"`, targetUser.name);
    await reload();
    showToast(`Updated ${targetUser.name}.`);
  }

  async function toggleActive(userId: string) {
    const targetUser = users.find((u) => u.id === userId)!;
    const nextActive = !targetUser.is_active;
    if (nextActive === false) {
      const confirmed = window.confirm(
        `Deactivate ${targetUser.name}? They will be signed out and won't be able to log in again until reactivated. Their past reports stay intact and visible.`
      );
      if (!confirmed) return;
    }
    const { error } = await supabase.from("profiles").update({ is_active: nextActive }).eq("id", userId);
    if (error) { showToast("Failed: " + error.message, "err"); return; }
    await logAction(`${nextActive ? "Reactivated" : "Deactivated"} ${targetUser.name}`, targetUser.name);
    await reload();
    showToast(`${targetUser.name} ${nextActive ? "reactivated" : "deactivated"}.`);
  }

  return (
    <div>
      <div style={{ fontWeight: 800, fontSize: 18, marginBottom: 16 }}>Admin — Team & Permissions</div>

      <div style={{ background: T.wht, border: `1px solid ${T.bdr}`, borderRadius: 10, padding: 18, marginBottom: 20 }}>
        <div style={{ fontWeight: 700, fontSize: 14, marginBottom: 12 }}>Add team member</div>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="Full name" style={{ flex: 2, minWidth: 140, border: `1px solid ${T.bdr}`, borderRadius: 8, padding: "9px 12px", fontSize: 13 }} />
          <input value={newEmail} onChange={(e) => setNewEmail(e.target.value)} placeholder="email@farmstarck.com" type="email" style={{ flex: 2, minWidth: 180, border: `1px solid ${T.bdr}`, borderRadius: 8, padding: "9px 12px", fontSize: 13 }} />
          <select value={newRole} onChange={(e) => setNewRole(e.target.value)} style={{ flex: 1, minWidth: 140, border: `1px solid ${T.bdr}`, borderRadius: 8, padding: "9px 12px", fontSize: 13 }}>
            {ROLES.map((r) => <option key={r}>{r}</option>)}
          </select>
          <select value={newPermission} onChange={(e) => setNewPermission(e.target.value as Permission)} style={{ flex: 1, minWidth: 140, border: `1px solid ${T.bdr}`, borderRadius: 8, padding: "9px 12px", fontSize: 13 }}>
            <option value="member">Member</option>
            <option value="admin">Admin</option>
            <option value="super_admin">Super Admin</option>
          </select>
          <button onClick={addMember} style={{ padding: "9px 18px", borderRadius: 8, border: "none", background: T.gm, color: T.wht, fontWeight: 700, fontSize: 13, cursor: "pointer" }}>Add</button>
        </div>
        <div style={{ marginTop: 10, fontSize: 11, color: T.mut }}>
          They&apos;ll sign in by entering this email on the login page — no password needed, they&apos;ll get an email with a one-click sign-in link.
        </div>
      </div>

      <div style={{ background: T.wht, border: `1px solid ${T.bdr}`, borderRadius: 10, overflow: "hidden" }}>
        <table style={{ width: "100%", fontSize: 13, borderCollapse: "collapse" }}>
          <thead>
            <tr style={{ background: T.gd, color: T.wht }}>
              {["Name", "Email", "Role", "Permission", "Status", "Actions"].map((h) => (
                <th key={h} style={{ padding: "10px 12px", textAlign: "left", fontSize: 11 }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id} style={{ borderBottom: `1px solid ${T.bdr}` }}>
                <td style={{ padding: "10px 12px", fontWeight: 700 }}>{u.name}{u.id === currentUser.id && <span style={{ color: T.mut, fontWeight: 400 }}> (you)</span>}</td>
                <td style={{ padding: "10px 12px", color: T.mut, fontSize: 12 }}>{u.email}</td>
                <td style={{ padding: "10px 12px" }}>
                  <select value={u.role} onChange={(e) => changeField(u.id, "role", e.target.value)} style={{ border: `1px solid ${T.bdr}`, borderRadius: 6, padding: "5px 8px", fontSize: 12 }}>
                    {ROLES.map((r) => <option key={r}>{r}</option>)}
                  </select>
                </td>
                <td style={{ padding: "10px 12px" }}>
                  <select value={u.permission} onChange={(e) => changeField(u.id, "permission", e.target.value)} disabled={u.id === currentUser.id}
                    style={{ border: `1px solid ${T.bdr}`, borderRadius: 6, padding: "5px 8px", fontSize: 12 }}>
                    <option value="member">Member</option>
                    <option value="admin">Admin</option>
                    <option value="super_admin">Super Admin</option>
                  </select>
                </td>
                <td style={{ padding: "10px 12px" }}>
                  {u.is_active ? (
                    <span style={{ fontSize: 11, fontWeight: 700, padding: "2px 8px", borderRadius: 10, background: T.gl, color: T.gd }}>Active</span>
                  ) : (
                    <span style={{ fontSize: 11, fontWeight: 700, padding: "2px 8px", borderRadius: 10, background: T.rpl, color: T.red }}>Deactivated</span>
                  )}
                </td>
                <td style={{ padding: "10px 12px" }}>
                  {u.id === currentUser.id ? (
                    <span style={{ fontSize: 11, color: T.mut }}>—</span>
                  ) : (
                    <button
                      onClick={() => toggleActive(u.id)}
                      style={{
                        padding: "5px 10px", borderRadius: 6, border: "none", fontSize: 11, fontWeight: 700, cursor: "pointer",
                        background: u.is_active ? T.rpl : T.gl,
                        color: u.is_active ? T.red : T.gd,
                      }}
                    >
                      {u.is_active ? "Deactivate" : "Reactivate"}
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div style={{ marginTop: 16, padding: 14, background: T.blp, color: T.blu, borderRadius: 8, fontSize: 12 }}>
        <strong>Permission levels:</strong> Super Admin (CEO/Directors) — everything, including adding members and changing roles. Admin (Project Manager) — can edit and override any team member&apos;s logs. Member — can only edit their own logs, but can view everyone&apos;s performance.
      </div>
    </div>
  );
}
