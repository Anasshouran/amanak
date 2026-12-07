import { Link, Navigate } from "react-router-dom"
import { useState } from "react"
import type {
  OrganizationOverview,
  OrgActivityRow,
  OrgMemberRow,
} from "@amanak/shared-types"
import { useAsync } from "../lib/useAsync"
import { useT } from "../design/i18n"
import { api } from "../lib/api"
import { KpiCard } from "../design/components/KpiCard"
import { Skeleton } from "../design/components/Skeleton"
import { ErrorState } from "../design/components/ErrorState"
import { EmptyState } from "../design/components/EmptyState"
import { useContext_ } from "../state/ContextProvider"
import { OrgDevicesTable } from "../components/org/OrgDevicesTable"
import { OrgIncidentsTable } from "../components/org/OrgIncidentsTable"
import { OrgMembersTable } from "../components/org/OrgMembersTable"
import { OrgActivityFeed } from "../components/org/OrgActivityFeed"
import { InviteModal } from "../components/org/InviteModal"
import { PendingInvitations } from "../components/org/PendingInvitations"

/**
 * Organization dashboard v2 (P18.2) — aggregates + data tables.
 *
 * Shows a dark empty state linking to the Organizations directory unless an
 * organization context is active. The layout is role-gated:
 *
 * - ``owner`` / ``admin`` / ``auditor``: KPIs + devices + incidents +
 *   members + activity.
 * - ``analyst``: KPIs + devices + incidents + activity (device/incident
 *   events only; the members table is hidden).
 * - ``employee``: KPIs only.
 *
 * The backend enforces the same rules (403 on ``/activity/`` and
 * ``/members/`` for employees), so the UI merely hides what the API would
 * reject.
 */
export function OrgDashboard() {
  const t = useT()
  const { contextId, organizations } = useContext_()
  const [inviteOpen, setInviteOpen] = useState(false)
  const [membersNonce, setMembersNonce] = useState(0)

  const overview = useAsync<OrganizationOverview>(
    () =>
      contextId
        ? api.getOrganizationOverview(contextId)
        : Promise.resolve(null as unknown as OrganizationOverview),
    [contextId],
  )

  if (!contextId) {
    return (
      <div className="amk-page">
        <div className="amk-card amk-card--padded">
          <EmptyState
            title={t("org.list.empty")}
            description={t("org.list.empty_hint")}
            action={
              <Link className="amk-btn amk-btn--primary amk-btn--md" to="/organizations">
                {t("org.list.title")}
              </Link>
            }
          />
        </div>
      </div>
    )
  }

  const data = overview.data

  // The caller's role in the active org. Absent in most unit-test mocks, so
  // default to the least-privileged role.
  const role = (organizations ?? []).find((org) => org.id === contextId)?.role
  const isAdminView = role === "owner" || role === "admin" || role === "auditor"
  if (role && !isAdminView) {
    return <Navigate to="/org/employee-dashboard?denied=1" replace />
  }

  const canSeeMembers = role === "owner" || role === "admin" || role === "auditor"
  const canSeeActivity = role === "owner" || role === "admin" || role === "analyst" || role === "auditor"
  // Employees see KPIs only; everyone else also gets the device/incident tables.
  const canSeeTables = canSeeActivity
  // Only owner/admin may invite or remove members. Auditors get read-only.
  const canManageMembers = role === "owner" || role === "admin"
  const isOwner = role === "owner"
  const orgName = data?.organization.name ?? t("org.dashboard.title")

  return (
    <div className="amk-page">
      <div className="amk-card amk-card--padded org-dashboard">
        <div className="org-dashboard__head" style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "flex-start", flexWrap: "wrap" }}>
          <div>
            <h1 className="org-dashboard__title">{data?.organization.name ?? t("org.dashboard.title")}</h1>
            {data && (
              <p className="org-dashboard__subtitle">
                {t("org.dashboard.members")}: {data.member_count} ·{" "}
                {t("org.dashboard.devices")}: {data.device_count} ·{" "}
                {t("org.dashboard.incidents")}: {data.open_incident_count}
              </p>
            )}
          </div>
          <Link className="amk-btn amk-btn--secondary amk-btn--sm" to="/org/awareness">Awareness / Phishing simulation</Link>
        </div>

        {overview.loading && <Skeleton height={80} />}
        {Boolean(overview.error) && !overview.loading && (
          <ErrorState title={t("common.error")} onRetry={overview.reload} />
        )}

        {data && !overview.loading && (
          <>
            <div className="org-dashboard__hero">
              <ScoreRing score={data.security_score} label={t("org.dashboard.score")} />
              <div className="org-dashboard__hero-meta">
                <div className="org-dashboard__hero-name">{t("org.dashboard.score")}</div>
                <div className="org-dashboard__hero-sub">{t("org.dashboard.title")}</div>
              </div>
            </div>

            <div className="org-dashboard__kpis">
              <KpiCard label={t("org.dashboard.members")} value={data.member_count} />
              <KpiCard label={t("org.dashboard.devices")} value={data.device_count} />
              <KpiCard label={t("org.dashboard.incidents")} value={data.open_incident_count} />
              <KpiCard label={t("org.dashboard.score")} value={data.security_score} />
            </div>

            {canSeeTables && <OrgDevicesTable devices={data.recent_devices ?? []} />}
            {canSeeTables && (
              <OrgIncidentsTable
                incidents={data.recent_incidents ?? []}
                canManage={canManageMembers}
                onChanged={() => void overview.reload()}
              />
            )}
            {canSeeMembers && (
              <OrgMembersPanel
                orgId={contextId}
                canManage={canManageMembers}
                isOwner={isOwner}
                nonce={membersNonce}
                onChanged={() => setMembersNonce((n) => n + 1)}
                onInvite={() => setInviteOpen(true)}
              />
            )}
            {canSeeMembers && canManageMembers && (
              <PendingInvitations
              orgId={contextId}
              canManage={canManageMembers}
              nonce={membersNonce}
            />
            )}
            {canSeeActivity && <OrgActivityPanel orgId={contextId} />}
          </>
        )}

        {inviteOpen && canManageMembers && (
          <InviteModal
            open={inviteOpen}
            onClose={() => setInviteOpen(false)}
            orgId={contextId}
            orgName={orgName}
            isOwner={isOwner}
            onSent={() => setMembersNonce((n) => n + 1)}
          />
        )}
      </div>
    </div>
  )
}

/** Members table, fetched lazily for owner/admin/auditor only. */
function OrgMembersPanel({
  orgId,
  canManage,
  isOwner,
  nonce,
  onChanged,
  onInvite,
}: {
  orgId: string
  canManage: boolean
  isOwner: boolean
  nonce: number
  onChanged: () => void
  onInvite: () => void
}) {
  const t = useT()
  const members = useAsync<OrgMemberRow[]>(
    () => api.listOrganizationMembers(orgId),
    [orgId, nonce],
  )

  if (members.loading) return <Skeleton height={60} />
  if (members.error && !members.loading) {
    return <ErrorState title={t("common.error")} onRetry={members.reload} />
  }
  return (
    <OrgMembersTable
      members={members.data ?? []}
      canManage={canManage}
      isOwner={isOwner}
      orgId={orgId}
      onChanged={onChanged}
      onInvite={canManage ? onInvite : undefined}
    />
  )
}

function ScoreRing({ score, label }: { score: number; label: string }) {
  const clamped = Math.max(0, Math.min(100, Number(score) || 0))
  const r = 54
  const c = 2 * Math.PI * r
  const offset = c - (clamped / 100) * c
  const color = clamped >= 80 ? "#22c55e" : clamped >= 60 ? "#60a5fa" : clamped >= 40 ? "#f59e0b" : "#ef4444"
  return (
    <div className="org-score-ring" aria-label={`${label}: ${clamped}`}>
      <svg width="140" height="140" viewBox="0 0 140 140" className="org-score-ring__svg">
        <defs>
          <filter id="org-score-glow">
            <feGaussianBlur stdDeviation="4" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>
        <circle cx="70" cy="70" r={r} stroke="rgba(255,255,255,0.08)" strokeWidth="10" fill="none" />
        <circle
          cx="70"
          cy="70"
          r={r}
          stroke={color}
          strokeWidth="10"
          fill="none"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={offset}
          transform="rotate(-90 70 70)"
          filter="url(#org-score-glow)"
          style={{ transition: "stroke-dashoffset 0.6s ease" }}
        />
      </svg>
      <div className="org-score-ring__value" style={{ color }}>
        <span className="org-score-ring__number">{clamped}</span>
        <span className="org-score-ring__max">/100</span>
      </div>
    </div>
  )
}

/** Role-filtered activity feed, fetched lazily for non-employees. */
function OrgActivityPanel({ orgId }: { orgId: string }) {
  const t = useT()
  const activity = useAsync<OrgActivityRow[]>(
    () => api.listOrganizationActivity(orgId, 10),
    [orgId],
  )

  if (activity.loading) return <Skeleton height={60} />
  if (activity.error && !activity.loading) {
    return <ErrorState title={t("common.error")} onRetry={activity.reload} />
  }
  return <OrgActivityFeed activity={activity.data ?? []} />
}
