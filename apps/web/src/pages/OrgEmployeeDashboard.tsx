import { useState } from "react"
import { useSearchParams } from "react-router-dom"
import { useT } from "../design/i18n"
import { api } from "../lib/api"
import { errorMessage, useAsync } from "../lib/useAsync"
import { useContext_ } from "../state/ContextProvider"
import { Button, Card, ErrorState, Skeleton } from "../design/components"
import type { EmployeeProfile, EmployeeTrainingListResponse, EmployeeCampaignsResponse } from "@amanak/shared-types"

function fmtDate(v?: string | null) {
  if (!v) return "—"
  try { return new Date(v).toLocaleString() } catch { return v }
}

function statusTone(status: string): "green" | "amber" | "gray" {
  if (status === "completed" || status === "reported") return "green"
  if (status === "in_progress" || status === "sent" || status === "opened") return "amber"
  return "gray"
}

export function OrgEmployeeDashboard() {
  const t = useT()
  const { contextId, organizations } = useContext_()
  const [params] = useSearchParams()
  const denied = params.get("denied") === "1"
  const [busyCourse, setBusyCourse] = useState<number | null>(null)
  const [reportBusy, setReportBusy] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [report, setReport] = useState({ subject: "", suspicious_url: "", description: "" })
  const [reportMsg, setReportMsg] = useState<string | null>(null)
  const [reportErr, setReportErr] = useState<string | null>(null)

  const orgName = (organizations ?? []).find((o) => o.id === contextId)?.name

  const profile = useAsync<EmployeeProfile>(
    () => (contextId ? api.getEmployeeProfile(contextId) : Promise.reject(new Error("no_org"))),
    [contextId],
  )
  const training = useAsync<EmployeeTrainingListResponse>(
    () => (contextId ? api.getEmployeeTraining(contextId) : Promise.resolve({ count: 0, results: [] })),
    [contextId],
  )
  const campaigns = useAsync<EmployeeCampaignsResponse>(
    () => (contextId ? api.getEmployeeCampaigns(contextId) : Promise.resolve({ count: 0, results: [] })),
    [contextId],
  )

  async function refreshAll() {
    await Promise.all([profile.reload(), training.reload(), campaigns.reload()])
  }

  async function onComplete(courseId: number) {
    if (!contextId || busyCourse !== null) return
    setBusyCourse(courseId)
    setMsg(null); setErr(null)
    try {
      await api.completeEmployeeTraining(contextId, courseId)
      setMsg(t("employee_portal.completed_label"))
      await refreshAll()
    } catch (e: unknown) {
      // If server requires start/min time, try start then show friendly error.
      const m = errorMessage(e, t("employee_portal.error"))
      setErr(m)
    } finally {
      setBusyCourse(null)
    }
  }

  async function onStart(courseId: number) {
    if (!contextId || busyCourse !== null) return
    setBusyCourse(courseId)
    setMsg(null); setErr(null)
    try {
      await api.startEmployeeTraining(contextId, courseId)
      await refreshAll()
    } catch (e: unknown) {
      setErr(errorMessage(e, t("employee_portal.error")))
    } finally {
      setBusyCourse(null)
    }
  }

  async function submitReport(e: React.FormEvent) {
    e.preventDefault()
    if (!contextId || reportBusy) return
    setReportMsg(null); setReportErr(null)
    const subject = report.subject.trim()
    const suspicious_url = report.suspicious_url.trim()
    const description = report.description.trim()
    if (!subject && !suspicious_url && !description) {
      setReportErr(t("employee_portal.report_validation"))
      return
    }
    if (suspicious_url) {
      try { new URL(suspicious_url) } catch { setReportErr("Invalid URL"); return }
    }
    setReportBusy(true)
    try {
      await api.reportEmployeePhishing(contextId, {
        ...(subject ? { subject } : {}),
        ...(suspicious_url ? { suspicious_url } : {}),
        ...(description ? { description } : {}),
      })
      setReportMsg(t("employee_portal.report_success"))
      setReport({ subject: "", suspicious_url: "", description: "" })
      await profile.reload()
    } catch (e2: unknown) {
      setReportErr(errorMessage(e2, t("employee_portal.report_error")))
    } finally {
      setReportBusy(false)
    }
  }

  if (!contextId) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold">{t("employee_portal.title")}</h1>
          <p className="text-sm text-slate-400 mt-1">{t("employee_portal.subtitle")}</p>
        </div>
        <Card><p className="text-slate-300">{t("employee_portal.no_org")}</p></Card>
      </div>
    )
  }

  const p = profile.data ?? null
  const score = (p?.awareness_score?.score ?? null) as number | null
  const breakdown = (p?.awareness_score?.breakdown ?? null) as any
  const insufficient = Boolean(breakdown?.training?.neutral_insufficient_data && breakdown?.quiz?.neutral_insufficient_data)
  const courses = Array.isArray(training.data?.results) ? training.data!.results : []
  const campaignRows = Array.isArray(campaigns.data?.results) ? campaigns.data!.results : []

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold">{t("employee_portal.title")}</h1>
          <p className="text-sm text-slate-400 mt-1">{orgName ? `${orgName} — ` : ""}{t("employee_portal.subtitle")}</p>
        </div>
        <Button variant="secondary" onClick={() => void refreshAll()} disabled={profile.loading}>{t("employee_portal.refresh")}</Button>
      </div>

      {denied && <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-200">ليس لديك صلاحية للوصول إلى هذه الصفحة. / You do not have permission to access that page.</div>}
      {profile.error ? <ErrorState title={t("common.error")} message={errorMessage(profile.error, t("employee_portal.error"))} onRetry={profile.reload} /> : null}
      {err && <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-200">{err}</div>}
      {msg && <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200">{msg}</div>}

      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <div className="text-sm text-slate-400">{t("employee_portal.score")}</div>
          {profile.loading && !p ? <Skeleton width={96} height={40} /> : (
            <>
              <div className="mt-2 text-4xl font-bold text-white">{score ?? "—"}<span className="text-lg text-slate-400">/100</span></div>
              <div className="mt-2 text-xs text-slate-400">{t("employee_portal.score_version")}: {p?.awareness_score?.scoring_version ?? "—"}</div>
              {insufficient && <div className="mt-2 text-xs text-amber-300">{t("employee_portal.score_neutral")}</div>}
            </>
          )}
        </Card>
        <Card>
          <div className="text-sm text-slate-400">{t("employee_portal.training_stats")}</div>
          <div className="mt-3 grid grid-cols-3 gap-2 text-center">
            <div><div className="text-2xl font-semibold text-emerald-300">{p?.training.completed_courses ?? 0}</div><div className="text-xs text-slate-400">{t("employee_portal.completed")}</div></div>
            <div><div className="text-2xl font-semibold text-amber-300">{p?.training.in_progress_courses ?? 0}</div><div className="text-xs text-slate-400">{t("employee_portal.in_progress")}</div></div>
            <div><div className="text-2xl font-semibold text-slate-200">{p?.training.pending_courses ?? 0}</div><div className="text-xs text-slate-400">{t("employee_portal.pending")}</div></div>
          </div>
        </Card>
        <Card>
          <div className="text-sm text-slate-400">{t("employee_portal.role")}</div>
          <div className="mt-2 text-xl font-semibold text-white capitalize">{p?.membership.role ?? "—"}</div>
          <div className="mt-2 text-sm text-slate-400">{p?.employee.email ?? ""}</div>
          <div className="mt-1 text-xs text-slate-500">{orgName ?? ""}</div>
        </Card>
      </div>

      {breakdown && (
        <Card>
          <h2 className="text-lg font-semibold mb-3">{t("employee_portal.score")} — breakdown</h2>
          <div className="grid gap-3 md:grid-cols-3 text-sm">
            <div className="rounded-lg bg-slate-900/40 p-3 border border-slate-700/50">
              <div className="text-slate-400">Training</div>
              <div className="text-white font-semibold">{breakdown.training?.score ?? 0} / 40</div>
              <div className="text-xs text-slate-500">{breakdown.training?.completed_courses ?? 0}/{breakdown.training?.total_courses ?? 0} courses</div>
            </div>
            <div className="rounded-lg bg-slate-900/40 p-3 border border-slate-700/50">
              <div className="text-slate-400">Quiz</div>
              <div className="text-white font-semibold">{breakdown.quiz?.score ?? 0} / 40</div>
              <div className="text-xs text-slate-500">{breakdown.quiz?.correct ?? 0}/{breakdown.quiz?.attempts ?? 0} correct</div>
            </div>
            <div className="rounded-lg bg-slate-900/40 p-3 border border-slate-700/50">
              <div className="text-slate-400">Phishing behavior</div>
              <div className="text-white font-semibold">{breakdown.phishing_behavior?.score ?? 0} / 20</div>
              <div className="text-xs text-slate-500">reported: {breakdown.phishing_behavior?.simulated_reported ?? 0} / clicked: {breakdown.phishing_behavior?.simulated_clicked ?? 0}</div>
            </div>
          </div>
        </Card>
      )}

      <Card>
        <div className="flex items-center justify-between gap-3 mb-4">
          <h2 className="text-lg font-semibold">{t("employee_portal.available_courses")}</h2>
        </div>
        {training.loading && !training.data ? <Skeleton height={80} /> : null}
        {training.error ? <ErrorState title={t("common.error")} message={errorMessage(training.error, t("employee_portal.error"))} onRetry={training.reload} /> : null}
        {courses.length === 0 && !training.loading && (
          <p className="text-sm text-slate-400">{t("employee_portal.no_courses")}</p>
        )}
        <div className="space-y-3">
          {courses.map((course) => {
            const st = course.progress?.status ?? "not_started"
            const busy = busyCourse === course.id
            return (
              <div key={course.id} className="rounded-lg border border-slate-700/50 bg-slate-900/30 p-4 flex flex-col md:flex-row md:items-center gap-3 justify-between">
                <div>
                  <div className="font-medium text-white">{course.title}</div>
                  <div className="text-sm text-slate-400 mt-1">{course.description}</div>
                  <div className="text-xs text-slate-500 mt-2">{course.estimated_duration} {t("employee_portal.duration_min")} · {t("employee_portal.status")}: {st}</div>
                </div>
                <div className="flex items-center gap-2">
                  {st === "completed" ? (
                    <span className="text-xs px-2 py-1 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">{t("employee_portal.completed_label")}</span>
                  ) : (
                    <>
                      {st === "not_started" && (
                        <Button variant="secondary" disabled={busy} onClick={() => void onStart(course.id)}>{busy ? "..." : t("employee_portal.start_course")}</Button>
                      )}
                      <Button disabled={busy} onClick={() => void onComplete(course.id)}>{busy ? "..." : t("employee_portal.complete_course")}</Button>
                    </>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <h2 className="text-lg font-semibold mb-3">{t("employee_portal.campaigns")}</h2>
          {campaigns.loading && !campaigns.data ? <Skeleton height={64} /> : null}
          {campaignRows.length === 0 && !campaigns.loading && (
            <p className="text-sm text-slate-400">{t("employee_portal.no_campaigns")}</p>
          )}
          <div className="space-y-2">
            {campaignRows.map((c) => (
              <div key={`${c.campaign_id}-${c.my_status}-${c.sent_at ?? ""}`} className="rounded-lg border border-slate-700/50 bg-slate-900/30 p-3 text-sm">
                <div className="flex items-center justify-between gap-2">
                  <div className="font-medium text-white">{c.campaign_name}</div>
                  <span className={`text-xs px-2 py-0.5 rounded border ${statusTone(c.my_status)==='green' ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30' : statusTone(c.my_status)==='amber' ? 'bg-amber-500/10 text-amber-300 border-amber-500/30' : 'bg-slate-500/10 text-slate-300 border-slate-500/30'}`}>{c.my_status}</span>
                </div>
                <div className="text-xs text-slate-400 mt-1">{c.template} · {fmtDate(c.sent_at || c.created_at)}</div>
              </div>
            ))}
          </div>
        </Card>

        <Card>
          <h2 className="text-lg font-semibold mb-3">{t("employee_portal.report_phishing")}</h2>
          <form onSubmit={submitReport} className="space-y-3">
            <div>
              <label className="block text-sm text-slate-300 mb-1">{t("employee_portal.report_subject")}</label>
              <input className="w-full rounded-lg bg-slate-900/60 border border-slate-700 px-3 py-2 text-sm text-white" value={report.subject} onChange={(e) => setReport({ ...report, subject: e.target.value })} maxLength={255} />
            </div>
            <div>
              <label className="block text-sm text-slate-300 mb-1">{t("employee_portal.report_url")}</label>
              <input className="w-full rounded-lg bg-slate-900/60 border border-slate-700 px-3 py-2 text-sm text-white" value={report.suspicious_url} onChange={(e) => setReport({ ...report, suspicious_url: e.target.value })} placeholder="https://..." maxLength={2048} />
            </div>
            <div>
              <label className="block text-sm text-slate-300 mb-1">{t("employee_portal.report_desc")}</label>
              <textarea className="w-full rounded-lg bg-slate-900/60 border border-slate-700 px-3 py-2 text-sm text-white min-h-[90px]" value={report.description} onChange={(e) => setReport({ ...report, description: e.target.value })} maxLength={5000} />
            </div>
            {reportErr && <div className="text-sm text-red-300">{reportErr}</div>}
            {reportMsg && <div className="text-sm text-emerald-300">{reportMsg}</div>}
            <Button type="submit" disabled={reportBusy}>{reportBusy ? "..." : t("employee_portal.report_submit")}</Button>
          </form>
        </Card>
      </div>
    </div>
  )
}
