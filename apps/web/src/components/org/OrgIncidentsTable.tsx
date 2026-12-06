import { useState } from "react"
import { useT } from "../../design/i18n"
import type { OrgIncidentSummary } from "@amanak/shared-types"
import { api } from "../../lib/api"

const severityColor: Record<string, string> = {
  critical: "#ef4444",
  high: "#f59e0b",
  medium: "#eab308",
  low: "#22c55e",
}

/**
 * Recent org incidents (P18.2). The severity is shown as a coloured dot; the
 * "View all" link is a plain anchor so the component renders without a router.
 */
export function OrgIncidentsTable({
  incidents,
  canManage = false,
  onChanged,
}: {
  incidents: OrgIncidentSummary[]
  canManage?: boolean
  onChanged?: () => void
}) {
  const t = useT()
  const [busyId, setBusyId] = useState<string | number | null>(null)

  async function resolveIncident(id: string | number) {
    setBusyId(id)
    try {
      await api.patch(`/incidents/${id}/`, { resolved: true })
      onChanged?.()
    } catch {
      // keep UI stable; overview refresh will show latest state
    } finally {
      setBusyId(null)
    }
  }

  return (
    <section className="amk-org-section">
      <div className="amk-org-section__header">
        <h2 className="amk-org-section__title">
          {t("org.dashboard.recent_incidents")}
        </h2>
        <a className="amk-org-section__link" href="/incidents">
          {t("org.dashboard.view_all")} →
        </a>
      </div>
      <div className="amk-org-table">
        {incidents.length === 0 ? (
          <div className="amk-org-table__empty">—</div>
        ) : (
          incidents.map((i) => {
            const status = (i as any).status ?? ((i as any).resolved ? "resolved" : "open")
            const isResolved = status === "resolved" || status === "closed" || (i as any).resolved === true
            return (
              <div className="amk-org-table__row" key={i.id}>
                <div className="amk-org-table__main">
                  <div className="amk-org-table__title">
                    <span
                      className="amk-org-dot"
                      style={{ backgroundColor: severityColor[i.severity] || "#9ca3af" }}
                    />
                    {i.title}
                  </div>
                  <div className="amk-org-table__meta">
                    {i.severity} · {status}
                  </div>
                </div>
                <div className="amk-org-table__time">
                  {i.created_at ? new Date(i.created_at).toLocaleString() : "—"}
                </div>
                {canManage && !isResolved && (
                  <div className="amk-org-table__actions">
                    <button disabled={busyId === i.id} onClick={() => void resolveIncident(i.id)}>
                      {busyId === i.id ? t("common.loading") : t("org.incidents.resolve")}
                    </button>
                  </div>
                )}
              </div>
            )
          })
        )}
      </div>
    </section>
  )
}
