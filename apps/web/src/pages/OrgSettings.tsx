import { useState } from "react"
import { Navigate } from "react-router-dom"
import { useT } from "../design/i18n"
import { api } from "../lib/api"
import { errorMessage, useAsync } from "../lib/useAsync"
import { useContext_ } from "../state/ContextProvider"
import { Button, Card, ErrorState, Skeleton } from "../design/components"

type LegalDoc = {
  id: number
  title: string
  doc_type: string
  language: string
  content_markdown: string
  version: string
  is_active: boolean
  updated_at: string
}

const DOC_LABELS: Record<string, string> = {
  tos: "Terms of Service (ToS)",
  dpa: "Data Processing Agreement (DPA)",
  sla: "Service Level Agreement (SLA)",
  msa: "Master Service Agreement (MSA)",
}

export function OrgSettings() {
  const t = useT()
  const { contextId, organizations } = useContext_()
  const [viewDoc, setViewDoc] = useState<LegalDoc | null>(null)
  const [busyId, setBusyId] = useState<number | null>(null)
  const [accepted, setAccepted] = useState<Record<number, boolean>>({})
  const [msg, setMsg] = useState<string | null>(null)
  const [err, setErr] = useState<string | null>(null)

  const docs = useAsync<LegalDoc[]>(() => api.listLegalDocuments(), [])

  async function accept(doc: LegalDoc) {
    if (!contextId) { setErr("Select an organization first."); return }
    setBusyId(doc.id); setMsg(null); setErr(null)
    try {
      await api.acceptLegalDocument(contextId, doc.id)
      setAccepted((p) => ({ ...p, [doc.id]: true }))
      setMsg(`Accepted: ${doc.title}`)
    } catch (e: any) {
      setErr(e?.message || "Failed to accept document")
    } finally {
      setBusyId(null)
    }
  }

  if (!contextId) return <Navigate to="/organizations" replace />
  const role = (organizations ?? []).find((org) => org.id === contextId)?.role
  const isAdminView = role === "owner" || role === "admin"
  if (role && !isAdminView) {
    return <Navigate to="/org/employee-dashboard?denied=1" replace />
  }

  const list = docs.data ?? []

  return (
    <div className="amk-page">
      <div className="amk-page-head">
        <div>
          <h1>Organization Settings</h1>
          <p className="amk-muted">Manage organization legal and compliance settings.</p>
        </div>
      </div>

      {msg && <div className="amk-alert amk-alert--info">{msg}</div>}
      {err && <div className="amk-alert amk-alert--error">{err}</div>}

      <Card padded elevated title="Legal Documents">
        <p className="amk-muted" style={{ marginTop: 0 }}>
          Review and accept the legal documents required for your organization (B2B).
        </p>
        {docs.loading && <Skeleton height={120} />}
        {!!docs.error && (
          <ErrorState
            title={t("common.error")}
            message={errorMessage(docs.error, t("common.error"))}
            onRetry={docs.reload}
          />
        )}
        {!docs.loading && list.length === 0 && <p className="amk-muted">No legal documents available.</p>}
        {list.length > 0 && (
          <div className="amk-tablewrap">
            <table className="amk-table">
              <thead>
                <tr>
                  <th>Document</th>
                  <th>Type</th>
                  <th>Language</th>
                  <th>Version</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {list.map((d) => (
                  <tr key={d.id}>
                    <td style={{ fontWeight: 600 }}>{d.title}</td>
                    <td><span className="amk-muted">{DOC_LABELS[d.doc_type] || d.doc_type.toUpperCase()}</span></td>
                    <td>{d.language.toUpperCase()}</td>
                    <td className="amk-muted">v{d.version}</td>
                    <td>
                      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                        <Button variant="secondary" size="sm" onClick={() => setViewDoc(d)}>View</Button>
                        <Button variant="primary" size="sm" onClick={() => void accept(d)} disabled={busyId === d.id || accepted[d.id]}>
                          {accepted[d.id] ? "Accepted ✓" : (busyId === d.id ? "Accepting..." : "Accept")}
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {viewDoc && (
        <div role="dialog" aria-modal="true" aria-label={viewDoc.title} style={{ position: "fixed", inset: 0, zIndex: 90 }}>
          <div onClick={() => setViewDoc(null)} style={{ position: "absolute", inset: 0, background: "rgba(0,0,0,0.55)", backdropFilter: "blur(4px)" }} />
          <div style={{ position: "absolute", inset: "5% 8%", background: "var(--amk-bg, #0f172a)", border: "1px solid rgba(255,255,255,0.08)", borderRadius: 16, boxShadow: "0 20px 80px rgba(0,0,0,0.45)", display: "flex", flexDirection: "column", overflow: "hidden" }}>
            <div style={{ padding: "16px 20px", borderBottom: "1px solid rgba(255,255,255,0.08)", display: "flex", justifyContent: "space-between", gap: 12, alignItems: "center" }}>
              <div>
                <div style={{ fontWeight: 800, fontSize: 18 }}>{viewDoc.title}</div>
                <div className="amk-muted" style={{ fontSize: 12 }}>{DOC_LABELS[viewDoc.doc_type] || viewDoc.doc_type} · {viewDoc.language.toUpperCase()} · v{viewDoc.version}</div>
              </div>
              <div style={{ display: "flex", gap: 8 }}>
                {!accepted[viewDoc.id] && (
                  <Button variant="primary" size="sm" onClick={() => void accept(viewDoc)} disabled={busyId === viewDoc.id}>
                    {busyId === viewDoc.id ? "Accepting..." : "Accept"}
                  </Button>
                )}
                <button className="amk-btn amk-btn--ghost amk-btn--sm" onClick={() => setViewDoc(null)}>✕</button>
              </div>
            </div>
            <div style={{ padding: 24, overflowY: "auto", flex: 1 }}>
              <pre style={{ whiteSpace: "pre-wrap", fontFamily: "inherit", lineHeight: 1.75, margin: 0, fontSize: 14 }}>{viewDoc.content_markdown}</pre>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
