import { useCallback, useEffect, useState } from "react"
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native"
import { api } from "../../lib/api"
import { useTokens } from "../../design/tokens"
import { useLocale } from "../../design/LocaleProvider"

const COURSES = [
  { id: "phishing-basics", title: "How to detect phishing?", titleAr: "كيف تكتشف التصيد؟", minutes: 3 },
  { id: "passwords", title: "Strong passwords & MFA", titleAr: "كلمات مرور قوية والمصادقة الثنائية", minutes: 4 },
  { id: "social-engineering", title: "Social engineering red flags", titleAr: "علامات الهندسة الاجتماعية", minutes: 3 },
]

export default function Awareness() {
  const tkn = useTokens()
  const { isRTL } = useLocale()
  const [loading, setLoading] = useState(false)
  const [prog, setProg] = useState<any>(null)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const p = await api.getAwarenessProgress()
      setProg(p)
    } catch (e: any) {
      setError(e?.message || "Could not load awareness progress.")
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { void load() }, [load])

  const accuracy = typeof prog?.accuracy === "number" ? prog.accuracy : (prog?.accuracy ? Number(prog.accuracy) : 0)
  const score = Math.max(0, Math.min(100, Math.round((accuracy <= 1 ? accuracy * 100 : accuracy))))
  const streak = prog?.streak_current ?? 0
  const badges = Array.isArray(prog?.badges) ? prog.badges : []

  return (
    <ScrollView style={[styles.container, { backgroundColor: tkn.c.bg }]} contentContainerStyle={styles.content}>
      <Text style={[styles.heading, { color: tkn.c.text, textAlign: isRTL ? "right" : "left" }]}>
        {isRTL ? "التوعية الأمنية" : "Security Awareness"}
      </Text>
      <Text style={[styles.muted, { color: tkn.c.muted, textAlign: isRTL ? "right" : "left" }]}>
        {isRTL ? "تدرّب على اكتشاف التصيد واحمِ حساباتك." : "Practice spotting phishing and protect your accounts."}
      </Text>

      <View style={[styles.card, { backgroundColor: tkn.c.surface, borderColor: tkn.c.border }]}>
        <Text style={[styles.cardTitle, { color: tkn.c.text }]}>{isRTL ? "درجة الوعي الأمني" : "Security awareness score"}</Text>
        <Text style={[styles.score, { color: tkn.c.brand }]}>{score}%</Text>
        <Text style={[styles.body, { color: tkn.c.muted }]}>
          {isRTL ? `الدقة: ${score}% · السلسلة: ${streak}` : `Accuracy: ${score}% · Streak: ${streak}`}
        </Text>
        <Text style={[styles.body, { color: tkn.c.muted }]}>
          {isRTL ? `الشارات: ${badges.length ? badges.join(", ") : "لا يوجد بعد"}` : `Badges: ${badges.length ? badges.join(", ") : "None yet"}`}
        </Text>
        <Pressable style={[styles.button, { backgroundColor: tkn.c.brand }]} onPress={() => void load()} disabled={loading}>
          <Text style={styles.buttonText}>{loading ? (isRTL ? "جارٍ التحميل..." : "Loading...") : (isRTL ? "تحديث" : "Refresh")}</Text>
        </Pressable>
        {error ? <Text style={{ color: tkn.c.danger, marginTop: 8 }}>{error}</Text> : null}
      </View>

      <View style={[styles.card, { backgroundColor: tkn.c.surface, borderColor: tkn.c.border }]}>
        <Text style={[styles.cardTitle, { color: tkn.c.text }]}>{isRTL ? "دورات تدريبية قصيرة" : "Short training courses"}</Text>
        {COURSES.map((c) => (
          <View key={c.id} style={[styles.courseRow, { borderTopColor: tkn.c.border }]}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.body, { color: tkn.c.text, fontWeight: "600" }]}>{isRTL ? c.titleAr : c.title}</Text>
              <Text style={[styles.muted, { color: tkn.c.muted }]}>{isRTL ? `${c.minutes} دقائق` : `${c.minutes} min`}</Text>
            </View>
            <Text style={{ color: tkn.c.success, fontWeight: "700" }}>{isRTL ? "موصى به" : "Recommended"}</Text>
          </View>
        ))}
      </View>

      <View style={[styles.card, { backgroundColor: tkn.c.elevated, borderColor: tkn.c.border }]}>
        <Text style={[styles.cardTitle, { color: tkn.c.text }]}>{isRTL ? "نصيحة سريعة" : "Quick tip"}</Text>
        <Text style={[styles.body, { color: tkn.c.muted, lineHeight: 22 }]}>
          {isRTL
            ? "إذا ضغطت على رابط تصيد في محاكاة، لا تقلق — هذا تدريب. تحقق دائماً من المرسل والرابط قبل إدخال كلمة المرور."
            : "If you clicked a simulated phishing link, don't worry — it's training. Always verify sender and URL before entering passwords."}
        </Text>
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
  courseRow: { paddingTop: 10, marginTop: 2, borderTopWidth: 1, flexDirection: "row", alignItems: "center", gap: 10 },
})
