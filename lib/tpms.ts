// =============================================================================
// SHARED TYPES & SCORING ENGINE
// This scoring logic is unchanged from the verified, tested standalone version.
// =============================================================================

export type Permission = "super_admin" | "admin" | "member";

export const ROLES = [
  "CEO", "CTO", "COO", "Legal Rep & CFO", "Project Manager",
  "Content Creator", "Community Manager", "Scroll Master",
] as const;

export const MONTHS = [
  "Jul 2025", "Aug 2025", "Sep 2025", "Oct 2025", "Nov 2025", "Dec 2025",
  "Jan 2026", "Feb 2026", "Mar 2026", "Apr 2026", "May 2026", "Jun 2026",
];

export interface Profile {
  id: string;
  email: string;
  name: string;
  role: string;
  permission: Permission;
  is_active: boolean;
  created_at: string;
}

export interface CompletedTask {
  desc: string;
  evidence: string;
}

export interface IncompleteTask {
  desc: string;
  reason: string;
  taggedId: string;
}

export interface ScoreBreakdown {
  completionRate: number;
  evidenceRate: number;
  blockerScore: number;
  planningScore: number;
  timingScore: number;
}

export interface Report {
  id: string;
  type: "monthly" | "weekly";
  user_id: string;
  period: string;
  completed_tasks: CompletedTask[];
  incomplete_tasks: IncompleteTask[];
  plan: string;
  days_late: number;
  score: number;
  breakdown: ScoreBreakdown;
  override: number | null;
  override_reason: string | null;
  submitted_by: string;
  submitted_by_name: string;
  submitted_at: string;
  edited_at: string | null;
}

export interface Blocker {
  id: string;
  opened_at: string;
  reporter_id: string;
  reporter_name: string;
  period: string;
  task_blocked: string;
  description: string;
  tagged_id: string | null;
  status: "open" | "resolved";
}

export interface AuditEntry {
  id: string;
  actor_id: string | null;
  actor_name: string;
  action: string;
  target: string | null;
  created_at: string;
}

// ── SCORING ENGINE (identical math to the verified standalone version) ────────
export function computeScore(report: {
  completedTasks: CompletedTask[];
  incompleteTasks: IncompleteTask[];
  plan: string;
  daysLate: number;
}): { final: number; breakdown: ScoreBreakdown } {
  const completed = report.completedTasks || [];
  const incomplete = report.incompleteTasks || [];
  const total = completed.length + incomplete.length;

  const validCompleted = completed.filter((t) => t.evidence && t.evidence.trim().length > 0);
  const completionRate = total > 0 ? (validCompleted.length / total) * 100 : 50;
  const evidenceRate =
    completed.length > 0
      ? (validCompleted.length / completed.length) * 100
      : total === 0
      ? 50
      : 0;

  let blockerScore = 100;
  if (incomplete.length > 0) {
    const pts = incomplete.map((t) => {
      if (t.reason?.trim() && t.taggedId) return 100;
      if (t.reason?.trim() && !t.taggedId) return 60;
      return 10;
    });
    blockerScore = pts.reduce((a, b) => a + b, 0) / pts.length;
  }

  const planningScore = report.plan && report.plan.trim().length > 10 ? 100 : 0;
  let timingScore = 100;
  if (report.daysLate > 0) timingScore = Math.max(0, 100 - report.daysLate * 20);

  const final = Math.round(
    completionRate * 0.4 +
      evidenceRate * 0.2 +
      blockerScore * 0.2 +
      planningScore * 0.1 +
      timingScore * 0.1
  );

  return {
    final,
    breakdown: {
      completionRate: Math.round(completionRate),
      evidenceRate: Math.round(evidenceRate),
      blockerScore: Math.round(blockerScore),
      planningScore: Math.round(planningScore),
      timingScore: Math.round(timingScore),
    },
  };
}

export function badge(sc: number) {
  if (sc >= 85) return { label: "Exceeds", color: "#1A7A4A", bg: "#D6EFE1" };
  if (sc >= 70) return { label: "Meets", color: "#1E40AF", bg: "#EFF6FF" };
  if (sc >= 50) return { label: "Needs Work", color: "#B45309", bg: "#FEF3C7" };
  return { label: "At Risk", color: "#B91C1C", bg: "#FEE2E2" };
}

export function canEditMember(currentUser: Profile, targetUserId: string): boolean {
  if (currentUser.permission === "super_admin") return true;
  if (currentUser.permission === "admin") return true;
  return currentUser.id === targetUserId;
}

export function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

export function formatDateTime(iso: string) {
  return new Date(iso).toLocaleString("en-GB", {
    day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit",
  });
}
