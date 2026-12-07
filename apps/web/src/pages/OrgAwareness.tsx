import { useMemo, useState } from "react"
import { Link, Navigate } from "react-router-dom"
import { useAsync } from "../lib/useAsync"
import { useT } from "../design/i18n"
import { api } from "../lib/api"
import { Button, Card, EmptyState, ErrorState, Input, Modal, Skeleton, useToast } from "../design/components"
import { useContext_ } from "../state/ContextProvider"

type Target = {
  id: number
  email: string
  status: string
  sent_at: string | null
  clicked_at: string | null
  reported_at: string | null
  token: string
  track_path: string
}

type Campaign = {
  id: number
  name: string
  template: string
  status: string
  created_at: string
  stats: { total: number; clicked: number; reported: number; pending: number; click_rate: number; report_rate: number }
  targets: Target[]
}

const TEMPLATES = [
  { value: "password_reset", label: "Password reset / تحديث كلمة المرور" },
  { value: "unpaid_invoice", label: "Unpaid invoice / فاتورة غير مدفوعة" },
  { value: "account_verification", label: "Account verification / التحقق من الحساب" },
]

function pct(n: number, total: number) {
  if (!total) return 0
  return Math.round((n / total) * 100)
}

function StatDonut({ clicked, reported, pending, total }: { clicked: number; reported: number; pending: number; total: number }) {
  const c = total ? (clicked / total) * 100 : 0
  const r = total ? (reported / total) * 100 : 0
  const p = total ? (pending / total) * 100 : 0
  const cEnd = c
  const rEnd = c + r
  const bg = `conic-gradient(var(--c-danger) 0 ${cEnd}%, var(--c-success) ${cEnd}% ${rEnd}%, rgba(255,255,255,0.12) ${rEnd}% 100%)`
  return (
    <div style={{ display: "flex", gap: 16, alignItems: "center", flexWrap: "wrap" }}>
      <div style={{ width: 120, height: 120, borderRadius: "50%", background: total ? bg : "rgba(255,255,255,0.08)", position: "relative", boxShadow: "0 0 0 1px rgba(255,255,255,0.08) inset" }}>
        <div style={{ position: "absolute", inset: 18, borderRadius: "50%", background: "var(--c-surface, #121826)", display: "grid", placeItems: "center", fontWeight: 700 }}>
          {total || 0}
        </div>
      </div>
      <div className="amk-stack" style={{ gap: 6, fontSize: 13 }}>
        <div><span style={{ color: "var(--c-danger)" }}>●</span> Clicked: {clicked} ({pct(clicked, total)}%)</div>
        <div><span style={{ color: "var(--c-success)" }}>●</span> Reported: {reported} ({pct(reported, total)}%)</div>
        <div><span style={{ color: "var(--c-muted)" }}>●</span> No action: {pending} ({pct(pending, total)}%)</div>
      </div>
    </div>
  )
}

export function OrgAwareness() {
  const t = useT()
  const { push } = useToast()
  const { contextId, organizations } = useContext_()
  const role = (organizations ?? []).find((o) => o.id === contextId)?.role
  const canManage = role === "owner" || role === "admin"
  const isAdminView = role === "owner" || role === "admin"
  if (contextId && role && !isAdminView) {
    return <Navigate to="/org/employee-dashboard?denied=1" replace />
  }

  const campaigns = useAsync<Campaign[]>(
    () => (contextId ? api.listOrgCampaigns(contextId) : Promise.resolve([] as Campaign[])),
    [contextId],
  )

  const [open, setOpen] = useState(false)
  const [name, setName] = useState("")
  const [template, setTemplate] = useState("password_reset")
  const [targetsText, setTargetsText] = useState("")
  const [saving, setSaving] = useState(false)
  const [selectedId, setSelectedId] = useState<number | null>(null)

  const selected = useMemo(() => (campaigns.data ?? []).find((c) => c.id === selectedId) ?? null, [campaigns.data, selectedId])

  async function onCreate() {
    if (!contextId) return
    const emails = targetsText.split(/[\n,; ]+/).map((s) => s.trim()).filter(Boolean)
    if (!name.trim() || emails.length === 0) {
      push("Name and target emails are required.", "error")
      return
    }
    setSaving(true)
    try {
      await api.createOrgCampaign(contextId, { name: name.trim(), template, target_emails: emails })
      setOpen(false)
      setName("")
      setTargetsText("")
      setTemplate("password_reset")
      push("Campaign created.", "success")
      campaigns.reload()
    } catch (e: any) {
      push(e?.message || "Failed to create campaign.", "error")
    } finally {
      setSaving(false)
    }
  }

  async function onSimulate(id: number) {
    try {
      await api.simulateOrgCampaign(id)
      push("Simulation generated (no real emails sent).", "success")
      campaigns.reload()
    } catch (e: any) {
      push(e?.message || "Simulation failed.", "error")
    }
  }

  function copyTrackLink(target: Target) {
    const url = `${window.location.origin}${target.track_path}`
    navigator.clipboard?.writeText(url).then(() => push("Tracking link copied.", "success")).catch(() => {})
  }

  if (!contextId) {
    return (
      <div className="amk-page">
        <div className="amk-card amk-card--padded">
          <EmptyState
            title={t("org.list.empty")}
            description={t("org.list.empty_hint")}
            action={<Link className="amk-btn amk-btn--primary amk-btn--md" to="/organizations">{t("org.list.title")}</Link>}
          />
        </div>
      </div>
    )
  }

  const list = campaigns.data ?? []

  return (
    <div className="amk-page">
      <div className="amk-card amk-card--padded" style={{ display: "grid", gap: 16 }}>
        <div className="amk-row" style={{ justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
          <div>
            <h1 className="org-dashboard__title">Security Awareness & Phishing Simulation</h1>
            <p className="amk-muted" style={{ marginTop: 6 }}>Test employee readiness with simulated phishing campaigns. No real emails are sent.</p>
          </div>
          <div className="amk-row" style={{ gap: 8 }}>
            <Link className="amk-btn amk-btn--secondary amk-btn--sm" to="/org">← {t("org.dashboard.title")}</Link>
            {canManage && <Button onClick={() => setOpen(true)}>Create campaign</Button>}
          </div>
        </div>

        {campaigns.loading && <Skeleton height={120} />}
        {Boolean(campaigns.error) && !campaigns.loading && <ErrorState title={t("common.error")} onRetry={campaigns.reload} />}

        {!campaigns.loading && !campaigns.error && (
          <Card padded elevated title="Campaigns">
            {list.length === 0 ? (
              <p className="amk-muted">No campaigns yet.</p>
            ) : (
              <div style={{ overflowX: "auto" }}>
                <table className="amk-table" style={{ width: "100%", minWidth: 720 }}>
                  <thead>
                    <tr>
                      <th>Name</th>
                      <th>Template</th>
                      <th>Status</th>
                      <th>Created</th>
                      <th>Clicked</th>
                      <th>Reported</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {list.map((c) => (
                      <tr key={c.id} style={{ cursor: "pointer", background: selectedId === c.id ? "rgba(124,58,237,0.10)" : undefined }} onClick={() => setSelectedId(c.id)}>
                        <td>{c.name}</td>
                        <td>{TEMPLATES.find((x) => x.value === c.template)?.label || c.template}</td>
                        <td>{c.status}</td>
                        <td>{new Date(c.created_at).toLocaleString()}</td>
                        <td>{c.stats.clicked}/{c.stats.total} ({c.stats.click_rate}%)</td>
                        <td>{c.stats.reported}/{c.stats.total} ({c.stats.report_rate}%)</td>
                        <td>
                          <div className="amk-row" style={{ gap: 8, flexWrap: "wrap" }}>
                            {canManage && c.status === "draft" && (
                              <Button size="sm" variant="secondary" onClick={(e) => { e.stopPropagation(); void onSimulate(c.id) }}>Simulate</Button>
                            )}
                            <Button size="sm" variant="ghost" onClick={(e) => { e.stopPropagation(); setSelectedId(c.id) }}>Details</Button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        )}

        {selected && (
          <Card padded elevated title={`Campaign details: ${selected.name}`}>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: 16 }}>
              <div>
                <p className="amk-muted" style={{ marginBottom: 10 }}>Status: <strong style={{ color: "var(--c-text)" }}>{selected.status}</strong></p>
                <StatDonut clicked={selected.stats.clicked} reported={selected.stats.reported} pending={selected.stats.pending} total={selected.stats.total} />
              </div>
              <div className="amk-stack" style={{ gap: 8 }}>
                <p className="amk-muted">Simulation sends no real emails. Use tracking links for manual testing.</p>
                <div style={{ fontSize: 13, color: "var(--c-muted)" }}>
                  Template: {TEMPLATES.find((x) => x.value === selected.template)?.label || selected.template}
                </div>
              </div>
            </div>

            <div style={{ marginTop: 16, overflowX: "auto" }}>
              <table className="amk-table" style={{ width: "100%", minWidth: 760 }}>
                <thead>
                  <tr><th>Email</th><th>Status</th><th>Sent</th><th>Clicked</th><th>Reported</th><th>Tracking link</th></tr>
                </thead>
                <tbody>
                  {selected.targets.map((tgt) => (
                    <tr key={tgt.id}>
                      <td>{tgt.email}</td>
                      <td style={{ color: tgt.status === "clicked" ? "var(--c-danger)" : tgt.status === "reported" ? "var(--c-success)" : "var(--c-muted)" }}>{tgt.status}</td>
                      <td>{tgt.sent_at ? new Date(tgt.sent_at).toLocaleString() : "—"}</td>
                      <td>{tgt.clicked_at ? new Date(tgt.clicked_at).toLocaleString() : "—"}</td>
                      <td>{tgt.reported_at ? new Date(tgt.reported_at).toLocaleString() : "—"}</td>
                      <td>
                        <Button size="sm" variant="ghost" onClick={() => copyTrackLink(tgt)}>Copy link</Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        )}
      </div>

      <Modal open={open} onClose={() => setOpen(false)} title="Create phishing simulation campaign">
        <div className="amk-stack" style={{ gap: 12 }}>
          <Input label="Campaign name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Q2 phishing test" />
          <label className="amk-stack" style={{ gap: 6 }}>
            <span className="amk-label">Template</span>
            <select className="amk-input" value={template} onChange={(e) => setTemplate(e.target.value)}>
              {TEMPLATES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
            </select>
          </label>
          <label className="amk-stack" style={{ gap: 6 }}>
            <span className="amk-label">Target emails (one per line or comma-separated)</span>
            <textarea className="amk-input" rows={5} value={targetsText} onChange={(e) => setTargetsText(e.target.value)} placeholder={"employee@test.com\nanalyst@test.com"} />
          </label>
          <p className="amk-muted" style={{ fontSize: 12 }}>No real emails will be sent. The system only creates tracking records/links.</p>
          <div className="amk-row" style={{ gap: 8, justifyContent: "flex-end" }}>
            <Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button>
            <Button loading={saving} onClick={() => void onCreate()}>Create campaign</Button>
          </div>
        </div>
      </Modal>
    </div>
  )
}
