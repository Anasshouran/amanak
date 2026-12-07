import { useMemo, useState } from "react"
import { Navigate } from "react-router-dom"
import { useT } from "../design/i18n"
import { api } from "../lib/api"
import { errorMessage, useAsync } from "../lib/useAsync"
import { useContext_ } from "../state/ContextProvider"
import { Button, Card, ErrorState, Skeleton } from "../design/components"

type ReportRow = {
  id: number
  report_type: string
  period_start: string | null
  period_end: string | null
  generated_at: string
  file_name?: string
  summary?: any
}

const REPORT_TYPES = [
  { id: "security_posture", label: "Security Posture", desc: "Score, members, devices, incidents" },
  { id: "compliance", label: "Compliance (ISO 27001 readiness)", desc: "Checklist and readiness %" },
  { id: "phishing", label: "Phishing Campaign", desc: "Targets, click/report rates" },
  { id: "executive", label: "Executive Summary", desc: "One-page leadership summary" },
] as const

function fmtDate(v?: string | null) {
  if (!v) return "—"
  try { return new Date(v).toLocaleString() } catch { return v }
}

export function OrgReports() {
  const t = useT()
  const { contextId, organizations } = useContext_()
  const [type, setType] = useState<string>("security_posture")
  const [periodStart, setPeriodStart] = useState("")
  const [periodEnd, setPeriodEnd] = useState("")
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)
  const [err, setErr] = useState<string | null>(null)

  const role = (organizations ?? []).find((org) => org.id === contextId)?.role
  const canManage = role === "owner" || role === "admin"
  const isAdminView = role === "owner" || role === "admin"
  if (contextId && role && !isAdminView) {
    return <Navigate to="/org/employee-dashboard?denied=1" replace />
  }

  const reports = useAsync<{count:number; results:ReportRow[]}>(() =>
    contextId ? api.listOrgReports(contextId) : Promise.resolve({count:0, results:[]}),
    [contextId]
  )

  const rows = reports.data?.results ?? []

  async function generate() {
    if (!contextId) return
    setBusy(true); setMsg(null); setErr(null)
    try {
      await api.generateOrgReport(contextId, {
        type,
        ...(periodStart ? { period_start: periodStart } : {}),
        ...(periodEnd ? { period_end: periodEnd } : {}),
      })
      setMsg("Report generated successfully.")
      await reports.reload()
    } catch (e: any) {
      setErr(e?.message || "Failed to generate report")
    } finally {
      setBusy(false)
    }
  }

  async function download(reportId: number, fileName?: string) {
    if (!contextId) return
    setErr(null)
    try {
      const token = window.sessionStorage.getItem("amanak.access")
      const base = (import.meta.env as any).VITE_API_URL ?? "http://127.0.0.1:8080"
      const res = await fetch(`${base}/api/v1/organizations/${contextId}/reports/${reportId}/download/`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        credentials: "include",
      })
      if (!res.ok) throw new Error(`Download failed (${res.status})`)
      const blob = await res.blob()
      const url = URL.createObjectURL(blob)
      const a = document.createElement("a")
      a.href = url
      a.download = fileName || `report-${reportId}.pdf`
      document.body.appendChild(a)
      a.click()
      a.remove()
      URL.revokeObjectURL(url)
    } catch (e: any) {
      setErr(e?.message || "Download failed")
    }
  }

  if (!contextId) return <Navigate to="/organizations" replace />

  return (
    <div className="amk-page">
      <div className="amk-page-head">
        <div>
          <h1>Security Reports</h1>
          <p className="amk-muted">Generate and download organization security reports (PDF).</p>
        </div>
      </div>

      {msg && <div className="amk-alert amk-alert--info">{msg}</div>}
      {err && <div className="amk-alert amk-alert--error">{err}</div>}

      <div className="amk-grid amk-grid--two" style={{ alignItems: "start" }}>
        <Card padded elevated title="Generate report">
          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <div className="amk-field">
              <label className="amk-label">Report type</label>
              <select className="amk-input" value={type} onChange={(e) => setType(e.target.value)}>
                {REPORT_TYPES.map(r => <option key={r.id} value={r.id}>{r.label}</option>)}
              </select>
              <div className="amk-muted" style={{ fontSize: 12, marginTop: 6 }}>
                {REPORT_TYPES.find(r => r.id === type)?.desc}
              </div>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
              <div className="amk-field">
                <label className="amk-label">Period start</label>
                <input className="amk-input" type="date" value={periodStart} onChange={(e) => setPeriodStart(e.target.value)} />
              </div>
              <div className="amk-field">
                <label className="amk-label">Period end</label>
                <input className="amk-input" type="date" value={periodEnd} onChange={(e) => setPeriodEnd(e.target.value)} />
              </div>
            </div>
            <div>
              <Button variant="primary" onClick={() => void generate()} disabled={busy || !canManage}>
                {busy ? "Generating..." : "Generate PDF report"}
              </Button>
              {!canManage && <div className="amk-muted" style={{ fontSize: 12, marginTop: 8 }}>Only owner/admin can generate reports.</div>}
            </div>
          </div>
        </Card>

        <Card padded elevated title="What you get">
          <ul className="amk-feature-list">
            <li><strong>Security Posture</strong> — score, members, devices, open incidents.</li>
            <li><strong>Compliance</strong> — ISO 27001 readiness checklist.</li>
            <li><strong>Phishing</strong> — campaign targets, click/report rate.</li>
            <li><strong>Executive</strong> — one-page summary for leadership.</li>
          </ul>
          <p className="amk-muted" style={{ fontSize: 12, marginTop: 12 }}>PDFs are generated from live organization data.</p>
        </Card>
      </div>

      <Card padded elevated title={`Generated reports (${reports.data?.count ?? 0})`}>
        {reports.loading && !reports.data ? <Skeleton height={120} /> : null}
        {!!reports.error && (
          <ErrorState
            title={t("common.error")}
            message={errorMessage(reports.error, t("common.error"))}
            onRetry={reports.reload}
          />
        )}
        {!reports.loading && rows.length === 0 && <p className="amk-muted">No reports yet. Generate your first report.</p>}
        {rows.length > 0 && (
          <div className="amk-tablewrap">
            <table className="amk-table">
              <thead>
                <tr>
                  <th>Type</th>
                  <th>Period</th>
                  <th>Generated</th>
                  <th>Summary</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id}>
                    <td style={{ fontWeight: 600 }}>{REPORT_TYPES.find(x => x.id === r.report_type)?.label || r.report_type}</td>
                    <td className="amk-muted">{r.period_start || "—"} → {r.period_end || "—"}</td>
                    <td className="amk-muted">{fmtDate(r.generated_at)}</td>
                    <td className="amk-muted" style={{ fontSize: 12 }}>
                      {r.report_type === "security_posture" && r.summary ? `Score ${r.summary.score ?? "—"} · ${r.summary.open_incidents_count ?? 0} open incidents` : "—"}
                    </td>
                    <td>
                      <Button variant="secondary" size="sm" onClick={() => void download(r.id, r.file_name)}>Download PDF</Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  )
}
