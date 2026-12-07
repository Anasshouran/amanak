import { useCallback, useEffect, useMemo, useState } from "react"
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native"
import { api } from "../../lib/api"
import { useTokens } from "../../design/tokens"
import { useLocale } from "../../design/LocaleProvider"
import { useContext_ } from "../../design/ContextProvider"
import type { EmployeeProfile, EmployeeTrainingCourse, EmployeeCampaign } from "@amanak/shared-types"

export default function Awareness() {
  const tkn = useTokens()
  const { isRTL } = useLocale()
  const { contextId, contextName } = useContext_()
  const [loading, setLoading] = useState(false)
  const [busyCourse, setBusyCourse] = useState<number | null>(null)
  const [reportBusy, setReportBusy] = useState(false)
  const [profile, setProfile] = useState<EmployeeProfile | null>(null)
  const [courses, setCourses] = useState<EmployeeTrainingCourse[]>([])
  const [campaigns, setCampaigns] = useState<EmployeeCampaign[]>([])
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [report, setReport] = useState({ subject: "", suspicious_url: "", description: "" })

  const load = useCallback(async () => {
    if (!contextId) {
      setProfile(null); setCourses([]); setCampaigns([]); setError(null)
      return
    }
    setLoading(true)
    setError(null)
    try {
      const [p, t, c] = await Promise.all([
        api.getEmployeeProfile(contextId),
        api.getEmployeeTraining(contextId),
        api.getEmployeeCampaigns(contextId),
      ])
      setProfile(p)
      setCourses(t.results || [])
      setCampaigns(c.results || [])
    } catch (e: any) {
      setError(e?.message || (isRTL ? "تعذر تحميل بيانات الوعي." : "Could not load awareness data."))
    } finally {
      setLoading(false)
    }
  }, [contextId, isRTL])

  useEffect(() => { void load() }, [load])

  const score = profile?.awareness_score?.score ?? null
  const breakdown: any = profile?.awareness_score?.breakdown

  async function onStart(courseId: number) {
    if (!contextId || busyCourse !== null) return
    setBusyCourse(courseId); setNotice(null); setError(null)
    try {
      await api.startEmployeeTraining(contextId, courseId)
      await load()
    } catch (e: any) {
      setError(e?.message || "Failed")
    } finally {
      setBusyCourse(null)
    }
  }

  async function onComplete(courseId: number) {
    if (!contextId || busyCourse !== null) return
    setBusyCourse(courseId); setNotice(null); setError(null)
    try {
      await api.completeEmployeeTraining(contextId, courseId)
      setNotice(isRTL ? "تم إكمال الدورة." : "Course completed.")
      await load()
    } catch (e: any) {
      setError(e?.message || (isRTL ? "تعذر إكمال الدورة." : "Could not complete course."))
    } finally {
      setBusyCourse(null)
    }
  }

  async function submitReport() {
    if (!contextId || reportBusy) return
    const subject = report.subject.trim()
    const suspicious_url = report.suspicious_url.trim()
    const description = report.description.trim()
    if (!subject && !suspicious_url && !description) {
      setError(isRTL ? "أضف موضوعاً أو رابطاً أو وصفاً." : "Add subject, URL, or description.")
      return
    }
    if (suspicious_url) {
      try { new URL(suspicious_url) } catch { setError(isRTL ? "رابط غير صالح." : "Invalid URL."); return }
    }
    setReportBusy(true); setError(null); setNotice(null)
    try {
      await api.reportEmployeePhishing(contextId, {
        ...(subject ? { subject } : {}),
        ...(suspicious_url ? { suspicious_url } : {}),
        ...(description ? { description } : {}),
      })
      setReport({ subject: "", suspicious_url: "", description: "" })
      setNotice(isRTL ? "تم إرسال البلاغ بأمان." : "Report submitted securely.")
      await load()
    } catch (e: any) {
      setError(e?.message || (isRTL ? "تعذر إرسال البلاغ." : "Could not submit report."))
    } finally {
      setReportBusy(false)
    }
  }

  const dirStyle = isRTL ? { direction: "rtl" as const } : undefined
  const align = isRTL ? ({ textAlign: "right" as const }) : undefined

  return (
    <ScrollView style={[styles.container, { backgroundColor: tkn.c.bg }, dirStyle]} contentContainerStyle={styles.content}>
      <Text style={[styles.heading, { color: tkn.c.text }, align]}>{isRTL ? "بوابة الوعي للموظف" : "Employee Awareness"}</Text>
      <Text style={[styles.muted, { color: tkn.c.muted }, align]}>
        {contextId
          ? (isRTL ? `المؤسسة: ${contextName}` : `Organization: ${contextName}`)
          : (isRTL ? "اختر مؤسسة من مبدّل السياق لعرض بوابة الموظف." : "Select an organization context to view your employee portal.")}
      </Text>

      {error ? <Text style={{ color: tkn.c.danger, ...align }}>{error}</Text> : null}
      {notice ? <Text style={{ color: tkn.c.success, ...align }}>{notice}</Text> : null}

      <View style={[styles.card, { backgroundColor: tkn.c.surface, borderColor: tkn.c.border }]}>
        <Text style={[styles.cardTitle, { color: tkn.c.text }, align]}>{isRTL ? "درجة الوعي (من الخادم)" : "Awareness score (from backend)"}</Text>
        <Text style={[styles.score, { color: tkn.c.brand }]}>{score ?? "—"}<Text style={{ fontSize: 16, color: tkn.c.muted }}>/100</Text></Text>
        <Text style={[styles.muted, { color: tkn.c.muted }, align]}>
          {isRTL ? "مكتمل: " : "Completed: "}{profile?.training.completed_courses ?? 0} / {profile?.training.total_courses ?? 0}
          {" · "}
          {isRTL ? "معلق: " : "Pending: "}{profile?.training.pending_courses ?? 0}
        </Text>
        {breakdown ? (
          <Text style={[styles.muted, { color: tkn.c.muted }, align]}>
            {isRTL ? "تدريب/اختبار/تصيد: " : "Training/Quiz/Phishing: "}{breakdown.training?.score ?? 0}/40 · {breakdown.quiz?.score ?? 0}/40 · {breakdown.phishing_behavior?.score ?? 0}/20
          </Text>
        ) : null}
        <Pressable onPress={load} disabled={loading || !contextId} style={[styles.button, { backgroundColor: tkn.c.brand, opacity: (!contextId || loading) ? 0.5 : 1 }]}>
          <Text style={styles.buttonText}>{loading ? (isRTL ? "جاري..." : "Loading...") : (isRTL ? "تحديث" : "Refresh")}</Text>
        </Pressable>
      </View>

      <View style={[styles.card, { backgroundColor: tkn.c.surface, borderColor: tkn.c.border }]}>
        <Text style={[styles.cardTitle, { color: tkn.c.text }, align]}>{isRTL ? "الدورات التدريبية" : "Training courses"}</Text>
        {!loading && contextId && courses.length === 0 ? <Text style={[styles.muted, { color: tkn.c.muted }, align]}>{isRTL ? "لا توجد دورات متاحة." : "No courses available."}</Text> : null}
        {courses.map((c) => {
          const st = c.progress?.status ?? "not_started"
          const busy = busyCourse === c.id
          return (
            <View key={c.id} style={[styles.courseRow, { borderTopColor: tkn.c.border, flexDirection: isRTL ? "row-reverse" : "row" }]}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.body, { color: tkn.c.text, fontWeight: "600" }, align]}>{c.title}</Text>
                <Text style={[styles.muted, { color: tkn.c.muted }, align]}>{c.estimated_duration} min · {st}</Text>
              </View>
              {st !== "completed" ? (
                <View style={{ gap: 6 }}>
                  {st === "not_started" && (
                    <Pressable disabled={busy} onPress={() => void onStart(c.id)} style={[styles.smallBtn, { borderColor: tkn.c.border, opacity: busy ? 0.5 : 1 }]}>
                      <Text style={{ color: tkn.c.text, fontSize: 12 }}>{isRTL ? "بدء" : "Start"}</Text>
                    </Pressable>
                  )}
                  <Pressable disabled={busy} onPress={() => void onComplete(c.id)} style={[styles.smallBtn, { backgroundColor: tkn.c.brand, opacity: busy ? 0.5 : 1 }]}>
                    <Text style={{ color: "#fff", fontSize: 12, fontWeight: "700" }}>{isRTL ? "إكمال" : "Complete"}</Text>
                  </Pressable>
                </View>
              ) : (
                <Text style={{ color: tkn.c.success, fontSize: 12 }}>{isRTL ? "مكتملة" : "Done"}</Text>
              )}
            </View>
          )
        })}
      </View>

      <View style={[styles.card, { backgroundColor: tkn.c.surface, borderColor: tkn.c.border }]}>
        <Text style={[styles.cardTitle, { color: tkn.c.text }, align]}>{isRTL ? "حملات التوعية" : "Awareness campaigns"}</Text>
        {!loading && contextId && campaigns.length === 0 ? <Text style={[styles.muted, { color: tkn.c.muted }, align]}>{isRTL ? "لا توجد حملات بعد." : "No campaigns yet."}</Text> : null}
        {campaigns.map((c, idx) => (
          <View key={`${c.campaign_id}-${idx}`} style={[styles.courseRow, { borderTopColor: tkn.c.border }]}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.body, { color: tkn.c.text }, align]}>{c.campaign_name}</Text>
              <Text style={[styles.muted, { color: tkn.c.muted }, align]}>{c.my_status}</Text>
            </View>
          </View>
        ))}
      </View>

      <View style={[styles.card, { backgroundColor: tkn.c.surface, borderColor: tkn.c.border }]}>
        <Text style={[styles.cardTitle, { color: tkn.c.text }, align]}>{isRTL ? "الإبلاغ عن تصيد" : "Report phishing"}</Text>
        <Text style={[styles.muted, { color: tkn.c.muted }, align]}>{isRTL ? "أبلغ عن رسالة مشبوهة لفريق الأمن." : "Report a suspicious message to your security team."}</Text>
        <TextInput value={report.subject} onChangeText={(v) => setReport((r) => ({ ...r, subject: v }))} placeholder={isRTL ? "موضوع الرسالة" : "Email subject"} placeholderTextColor={tkn.c.muted} style={[styles.input, { color: tkn.c.text, borderColor: tkn.c.border, textAlign: isRTL ? "right" : "left" }]} />
        <TextInput value={report.suspicious_url} onChangeText={(v) => setReport((r) => ({ ...r, suspicious_url: v }))} placeholder={isRTL ? "الرابط المشبوه (https://...)" : "Suspicious URL (https://...)"} placeholderTextColor={tkn.c.muted} autoCapitalize="none" style={[styles.input, { color: tkn.c.text, borderColor: tkn.c.border, textAlign: isRTL ? "right" : "left" }]} />
        <TextInput value={report.description} onChangeText={(v) => setReport((r) => ({ ...r, description: v }))} placeholder={isRTL ? "وصف (اختياري)" : "Description (optional)"} placeholderTextColor={tkn.c.muted} multiline style={[styles.input, { color: tkn.c.text, borderColor: tkn.c.border, minHeight: 80, textAlign: isRTL ? "right" : "left" }]} />
        <Pressable onPress={submitReport} disabled={reportBusy || !contextId} style={[styles.button, { backgroundColor: tkn.c.brand, opacity: (reportBusy || !contextId) ? 0.5 : 1 }]}>
          <Text style={styles.buttonText}>{reportBusy ? (isRTL ? "جارٍ الإرسال..." : "Sending...") : (isRTL ? "إرسال البلاغ" : "Submit report")}</Text>
        </Pressable>
      </View>
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: 16, gap: 14, paddingBottom: 32 },
  heading: { fontSize: 28, fontWeight: "800" },
  muted: { fontSize: 14 },
  card: { borderRadius: 16, padding: 16, borderWidth: 1, gap: 8 },
  cardTitle: { fontSize: 16, fontWeight: "700" },
  score: { fontSize: 40, fontWeight: "800" },
  body: { fontSize: 14 },
  button: { marginTop: 8, paddingVertical: 12, borderRadius: 12, alignItems: "center" },
  buttonText: { color: "#fff", fontWeight: "700" },
  courseRow: { paddingTop: 10, marginTop: 2, borderTopWidth: 1, alignItems: "center", gap: 10 },
  smallBtn: { paddingHorizontal: 10, paddingVertical: 8, borderRadius: 8, borderWidth: 1, alignItems: "center" },
  input: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14 },
})
