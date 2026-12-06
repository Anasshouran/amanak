import { useEffect, useMemo, useState } from "react"
import type { MouseEvent } from "react"
import { Link, useNavigate } from "react-router-dom"
import type { Column } from "../design/components"
import {
  Badge,
  Button,
  Card,
  DataTable,
  ErrorState,
  Input,
  Skeleton,
} from "../design/components"
import { useT } from "../design/i18n"
import { useTheme } from "../design/ThemeProvider"
import { api } from "../lib/api"
import { formatDate } from "../lib/format"
import { isForbidden } from "../lib/staff"
import { errorMessage, useAsync } from "../lib/useAsync"

type Row = {
  id: number
  email: string
  username: string
  is_verified: boolean
  is_active: boolean
  is_staff: boolean
  date_joined: string | null
  plan: string | null
  blocked: boolean
}

const PLAN_OPTIONS = ["free", "pro", "family", "business", "enterprise"]

function avatarColor(seed: string): string {
  const colors = [
    "linear-gradient(135deg,#6366f1,#8b5cf6)",
    "linear-gradient(135deg,#06b6d4,#3b82f6)",
    "linear-gradient(135deg,#10b981,#14b8a6)",
    "linear-gradient(135deg,#f59e0b,#ef4444)",
    "linear-gradient(135deg,#ec4899,#8b5cf6)",
    "linear-gradient(135deg,#14b8a6,#06b6d4)",
  ]
  let h = 0
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0
  return colors[h % colors.length]
}

function Avatar({ name }: { name: string }) {
  const letter = (name || "?").trim().charAt(0).toUpperCase() || "?"
  return (
    <div
      aria-hidden="true"
      style={{
        width: 36,
        height: 36,
        borderRadius: "50%",
        background: avatarColor(name),
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        color: "#fff",
        fontWeight: 700,
        fontSize: 14,
        flexShrink: 0,
        boxShadow: "0 0 0 2px rgba(255,255,255,0.08), 0 6px 16px rgba(0,0,0,0.25)",
      }}
    >
      {letter}
    </div>
  )
}

function RoleBadge({ row, t }: { row: Row; t: (k: string) => string }) {
  if (row.is_staff) {
    return <Badge variant="warning">{t("staff.users.role.staff")}</Badge>
  }
  return <Badge variant="neutral">{t("staff.users.role.user")}</Badge>
}

function StatusBadge({ row, t }: { row: Row; t: (k: string) => string }) {
  if (row.blocked) {
    return (
      <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
        <span style={{ width: 7, height: 7, borderRadius: "50%", background: "#ef4444", boxShadow: "0 0 8px #ef4444" }} />
        <Badge variant="danger">{t("staff.users.blocked")}</Badge>
      </span>
    )
  }
  if (!row.is_active) {
    return (
      <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
        <span style={{ width: 7, height: 7, borderRadius: "50%", background: "#f59e0b", boxShadow: "0 0 8px #f59e0b" }} />
        <Badge variant="warning">{t("staff.users.inactive")}</Badge>
      </span>
    )
  }
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
      <span style={{ width: 7, height: 7, borderRadius: "50%", background: "#22c55e", boxShadow: "0 0 8px #22c55e" }} />
      <Badge variant="success">{t("staff.users.active")}</Badge>
    </span>
  )
}

type DrawerProps = {
  row: Row | null
  onClose: () => void
}

function UserDrawer({ row, onClose }: DrawerProps) {
  const t = useT()
  const { locale } = useTheme()
  const detail = useAsync(async () => {
    if (!row) return null
    return api.getStaffUser(row.id)
  }, [row?.id])

  useEffect(() => {
    if (!row) return
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose() }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [row, onClose])

  if (!row) return null
  const s = detail.data

  return (
    <div role="dialog" aria-modal="true" aria-label={t("staff.users.drawer.title")}
      style={{ position: "fixed", inset: 0, zIndex: 80 }}>
      <div onClick={onClose}
        style={{ position: "absolute", inset: 0, background: "rgba(0,0,0,0.45)", backdropFilter: "blur(4px)" }} />
      <aside style={{
        position: "absolute", top: 0, insetInlineEnd: 0, bottom: 0, width: "min(480px, 96vw)",
        background: "var(--amk-bg, #0f172a)", borderInlineStart: "1px solid rgba(255,255,255,0.08)",
        boxShadow: "-20px 0 60px rgba(0,0,0,0.35)", padding: 24, overflowY: "auto",
        display: "flex", flexDirection: "column", gap: 16,
      }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <Avatar name={row.email} />
            <div>
              <div style={{ fontWeight: 700, fontSize: 16, wordBreak: "break-word" }}>{row.email}</div>
              <div className="amk-muted" style={{ fontSize: 13 }}>{row.username || "—"}</div>
            </div>
          </div>
          <button onClick={onClose} className="amk-btn amk-btn--ghost amk-btn--sm" aria-label="Close">✕</button>
        </div>

        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <RoleBadge row={row} t={t} />
          <StatusBadge row={row} t={t} />
          {row.plan && <Badge variant="info">{row.plan}</Badge>}
        </div>

        {detail.loading && !s ? <Skeleton height={180} /> : detail.error ? (
          <ErrorState title={t("common.error")} message={errorMessage(detail.error, t("common.error"))} onRetry={detail.reload} />
        ) : s ? (
          <>
            <Card padded elevated title={t("staff.detail.account")}>
              <ul className="amk-list">
                <li className="amk-listitem"><span>{t("staff.users.drawer.email")}</span><span style={{ wordBreak: "break-word" }}>{s.user.email}</span></li>
                <li className="amk-listitem"><span>{t("common.user")}</span><span>{s.user.username || "—"}</span></li>
                <li className="amk-listitem"><span>{t("staff.users.drawer.joined")}</span><span>{formatDate(s.user.date_joined, locale)}</span></li>
                <li className="amk-listitem"><span>{t("staff.users.drawer.lastLogin")}</span><span className="amk-muted">{t("staff.users.drawer.notAvailable")}</span></li>
                <li className="amk-listitem"><span>{t("staff.users.verified")}</span><span>{s.user.is_verified ? "✓" : "—"}</span></li>
                <li className="amk-listitem"><span>{t("staff.users.drawer.role")}</span><span>{s.user.is_staff ? t("staff.users.role.staff") : t("staff.users.role.user")}</span></li>
              </ul>
            </Card>

            <Card padded elevated title={t("staff.users.drawer.orgs")}>
              <p className="amk-muted" style={{ margin: 0 }}>{t("staff.users.drawer.noOrgs")}</p>
            </Card>

            <Card padded elevated title={t("staff.detail.moderation")}>
              <p style={{ marginTop: 0 }}>
                {s.moderation.is_blocked ? <Badge variant="danger">{t("staff.detail.blockedBadge")}</Badge> : <Badge variant="success">{t("staff.detail.activeBadge")}</Badge>}
              </p>
              {s.moderation.reason && <p className="amk-muted">{s.moderation.reason}</p>}
              <div className="amk-row" style={{ flexWrap: "wrap" }}>
                <Link className="amk-btn amk-btn--secondary amk-btn--sm" to={`/staff/users/${row.id}`}>
                  {t("staff.users.drawer.openFull")}
                </Link>
              </div>
            </Card>
          </>
        ) : null}
      </aside>
    </div>
  )
}

export function StaffUsers() {
  const t = useT()
  const { locale } = useTheme()
  const navigate = useNavigate()
  const [search, setSearch] = useState("")
  const [query, setQuery] = useState("")
  const [status, setStatus] = useState("")
  const [role, setRole] = useState("")
  const [plan, setPlan] = useState("")
  const [page, setPage] = useState(1)
  const [selected, setSelected] = useState<Row | null>(null)

  useEffect(() => {
    const timer = window.setTimeout(() => setQuery(search.trim()), 300)
    return () => window.clearTimeout(timer)
  }, [search])

  useEffect(() => {
    setPage(1)
  }, [query, status])

  const list = useAsync(async () => {
    const res = await api.listStaffUsers({ q: query, status, page })
    const rows: Row[] = res.results.map((u: any) => ({
      id: u.id,
      email: u.email,
      username: u.username,
      is_verified: u.is_verified,
      is_active: u.is_active ?? true,
      is_staff: u.is_staff ?? false,
      date_joined: u.date_joined,
      plan: u.plan ?? null,
      blocked: u.is_blocked ?? false,
    }))
    return { count: res.count, pages: res.pages, rows }
  }, [query, status, page])

  useEffect(() => {
    if (isForbidden(list.error)) navigate("/staff", { replace: true })
  }, [list.error, navigate])

  const rows = useMemo(() => {
    if (!list.data) return []
    let r = list.data.rows
    if (plan) r = r.filter((x) => x.plan === plan)
    if (role === "staff") r = r.filter((x) => x.is_staff)
    if (role === "user") r = r.filter((x) => !x.is_staff)
    return r
  }, [list.data, plan, role])

  function exportCsv() {
    const header = ["email", "username", "plan", "role", "status", "verified", "created"]
    const lines = rows.map((r) =>
      [r.email, r.username, r.plan ?? "", r.is_staff ? "staff" : "user", r.blocked ? "blocked" : (r.is_active ? "active" : "inactive"), r.is_verified ? "yes" : "no", r.date_joined ?? ""].join(","),
    )
    const blob = new Blob([[header.join(","), ...lines].join("\n")], { type: "text/csv" })
    const url = URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = url
    a.download = "staff-users.csv"
    a.click()
    URL.revokeObjectURL(url)
  }

  const columns: Column<Row>[] = [
    {
      key: "user",
      header: t("common.email"),
      sortable: true,
      render: (r) => (
        <div style={{ display: "flex", alignItems: "center", gap: 12, minWidth: 220 }}>
          <Avatar name={r.email || r.username} />
          <div style={{ minWidth: 0 }}>
            <div style={{ fontWeight: 600, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{r.email}</div>
            <div className="amk-muted" style={{ fontSize: 12, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{r.username || "—"}</div>
          </div>
        </div>
      ),
    },
    { key: "plan", header: t("staff.users.plan"), render: (r) => r.plan ?? "—" },
    { key: "role", header: t("staff.users.role"), render: (r) => <RoleBadge row={r} t={t} /> },
    { key: "status", header: t("staff.users.status"), render: (r) => <StatusBadge row={r} t={t} /> },
    { key: "verified", header: t("staff.users.verified"), render: (r) => (r.is_verified ? <span style={{ color: "#22c55e", fontWeight: 700 }}>✓</span> : <span className="amk-muted">—</span>) },
    { key: "created", header: t("staff.users.created"), render: (r) => formatDate(r.date_joined, locale) },
    {
      key: "actions",
      header: t("staff.users.actions"),
      render: (r) => (
        <Link to={`/staff/users/${r.id}`} onClick={(e: MouseEvent) => e.stopPropagation()} className="amk-btn amk-btn--ghost amk-btn--sm">
          {t("staff.users.open")}
        </Link>
      ),
    },
  ]

  if (list.error && !isForbidden(list.error)) {
    return (
      <div className="amk-page">
        <ErrorState
          title={t("common.error")}
          message={errorMessage(list.error, t("common.error"))}
          onRetry={list.reload}
        />
      </div>
    )
  }

  return (
    <div className="amk-page">
      <div className="amk-page-head">
        <div>
          <h1>{t("staff.users.title")}</h1>
          <p>{t("staff.users.subtitle")}</p>
        </div>
        <Button variant="secondary" onClick={exportCsv} disabled={rows.length === 0}>
          {t("staff.users.export")}
        </Button>
      </div>

      <Card padded elevated style={{ background: "linear-gradient(180deg, rgba(255,255,255,0.03), rgba(255,255,255,0.01))", border: "1px solid rgba(255,255,255,0.06)" }}>
        <div className="amk-row" style={{ alignItems: "flex-end", flexWrap: "wrap", gap: 12 }}>
          <div style={{ flex: "1 1 240px", minWidth: 220 }}>
            <Input
              label={t("staff.users.search")}
              placeholder={t("staff.users.searchPlaceholder")}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <div className="amk-field" style={{ minWidth: 150 }}>
            <label className="amk-label" htmlFor="staff-status">{t("staff.users.status")}</label>
            <select id="staff-status" className="amk-input" value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="">{t("staff.users.allStatuses")}</option>
              <option value="active">{t("staff.users.active")}</option>
              <option value="blocked">{t("staff.users.blocked")}</option>
            </select>
          </div>
          <div className="amk-field" style={{ minWidth: 150 }}>
            <label className="amk-label" htmlFor="staff-role">{t("staff.users.role")}</label>
            <select id="staff-role" className="amk-input" value={role} onChange={(e) => setRole(e.target.value)}>
              <option value="">{t("staff.users.allRoles")}</option>
              <option value="staff">{t("staff.users.role.staff")}</option>
              <option value="user">{t("staff.users.role.user")}</option>
            </select>
          </div>
          <div className="amk-field" style={{ minWidth: 140 }}>
            <label className="amk-label" htmlFor="staff-plan">{t("staff.users.plan")}</label>
            <select id="staff-plan" className="amk-input" value={plan} onChange={(e) => setPlan(e.target.value)}>
              <option value="">{t("staff.users.allPlans")}</option>
              {PLAN_OPTIONS.map((p) => <option key={p} value={p}>{p}</option>)}
            </select>
          </div>
        </div>
        <p className="amk-muted" style={{ fontSize: 12, marginTop: 10, marginBottom: 0 }}>
          {t("staff.users.planFilterNote")} · {t("staff.users.count", { count: list.data?.count ?? 0 })}
        </p>
      </Card>

      <Card padded elevated style={{ background: "linear-gradient(180deg, rgba(255,255,255,0.03), rgba(255,255,255,0.01))", border: "1px solid rgba(255,255,255,0.06)" }}>
        {list.loading && !list.data ? (
          <Skeleton height={200} />
        ) : (
          <div style={{ ["--amk-row-hover" as any]: "rgba(99,102,241,0.08)" }}>
            <DataTable
              columns={columns}
              rows={rows}
              page={page}
              pages={list.data?.pages ?? 1}
              onPageChange={setPage}
              onRowClick={(r) => setSelected(r)}
              emptyLabel={t("staff.empty")}
            />
          </div>
        )}
      </Card>

      <Card padded elevated title={t("staff.users.invitations")} style={{ border: "1px solid rgba(255,255,255,0.06)" }}>
        <p className="amk-muted" style={{ margin: 0 }}>{t("staff.users.invitations.empty")}</p>
      </Card>

      <UserDrawer row={selected} onClose={() => setSelected(null)} />
    </div>
  )
}
