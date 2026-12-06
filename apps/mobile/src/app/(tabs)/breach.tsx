import { useCallback, useEffect, useState } from "react"
import { Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from "react-native"
import { api } from "../../lib/api"
import type { BreachHit, CheckSummary, MonitoredEmail } from "@amanak/shared-types"

function errorCode(err: unknown): string | undefined {
  return (err as { code?: string } | undefined)?.code
}

export default function BreachMonitor() {
  const [emails, setEmails] = useState<MonitoredEmail[]>([])
  const [hits, setHits] = useState<BreachHit[]>([])
  const [email, setEmail] = useState("")
  const [label, setLabel] = useState("")
  const [consent, setConsent] = useState(false)
  const [summary, setSummary] = useState<CheckSummary | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [disabled, setDisabled] = useState(false)
  const [busy, setBusy] = useState(false)

  const [quickEmail, setQuickEmail] = useState("")
  const [quickLoading, setQuickLoading] = useState(false)
  const [quickError, setQuickError] = useState<string | null>(null)
  const [quickResult, setQuickResult] = useState<any | null>(null)

  const refresh = useCallback(async () => {
    const [list, allHits] = await Promise.all([api.listMonitoredEmails(), api.listHits()])
    setEmails(list)
    setHits(allHits)
  }, [])

  useEffect(() => {
    void refresh().catch(() => setError("Could not load breach monitor data."))
  }, [refresh])

  function handleError(err: unknown) {
    const code = errorCode(err)
    if (code === "breach_monitor_disabled") setDisabled(true)
    else if (code === "consent_required") setError("Explicit consent is required to monitor an email.")
    else if (code === "max_emails_reached") setError("You have reached the maximum number of monitored emails.")
    else if (code === "already_monitored") setError("That email is already being monitored.")
    else setError("The breach monitor is unavailable right now.")
  }

  async function onAdd() {
    if (busy) return
    setBusy(true)
    setError(null)
    try {
      await api.addMonitoredEmail({ email, label: label || undefined, consent })
      setEmail("")
      setLabel("")
      setConsent(false)
      await refresh()
    } catch (err) {
      handleError(err)
    } finally {
      setBusy(false)
    }
  }

  async function onCheck() {
    if (busy) return
    setBusy(true)
    setError(null)
    try {
      setSummary(await api.checkBreaches())
      await refresh()
    } catch (err) {
      handleError(err)
    } finally {
      setBusy(false)
    }
  }

  async function onRemove(id: number) {
    try {
      await api.removeMonitoredEmail(id)
      await refresh()
    } catch (err) {
      handleError(err)
    }
  }

  async function onQuickCheck() {
    const value = quickEmail.trim()
    if (!value || quickLoading) return
    setQuickLoading(true)
    setQuickError(null)
    setQuickResult(null)
    try {
      const res = await api.checkThreatIntelEmail(value)
      setQuickResult(res)
    } catch (err: any) {
      const code = err?.code || err?.data?.code
      if (code === "no_providers_configured") setQuickError("خدمة الفحص غير متاحة حالياً، يرجى المحاولة لاحقاً")
      else setQuickError(err?.message || "The breach check is unavailable right now.")
    } finally {
      setQuickLoading(false)
    }
  }

  if (disabled) {
    return (
      <View style={styles.container}>
        <Text style={styles.muted}>Breach monitoring is disabled by configuration.</Text>
      </View>
    )
  }

  const grouped = hits.reduce<Record<string, BreachHit[]>>((acc, hit) => {
    ;(acc[hit.email] ??= []).push(hit)
    return acc
  }, {})

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.heading}>Email breach check</Text>
      <Text style={styles.muted}>Check an email against breach intelligence.</Text>
      <TextInput
        style={styles.input}
        placeholder="name@example.com"
        placeholderTextColor="#64748b"
        autoCapitalize="none"
        keyboardType="email-address"
        value={quickEmail}
        onChangeText={setQuickEmail}
      />
      <Pressable style={[styles.button, quickLoading && styles.buttonDisabled]} onPress={() => void onQuickCheck()}>
        <Text style={styles.buttonText}>{quickLoading ? "Checking…" : "Check email"}</Text>
      </Pressable>
      {quickError ? <Text style={styles.error}>{quickError}</Text> : null}
      {quickResult ? (
        <View style={styles.card}>
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={quickResult.breached ? styles.breachName : styles.meta}>
              {quickResult.breached ? `Breached (${(quickResult.breaches || []).length})` : "No breaches found"}
            </Text>
            {(quickResult.breaches || []).slice(0, 10).map((b: any, idx: number) => (
              <Text key={`${b.name || idx}-${idx}`} style={styles.body}>
                • {b.name || "Unknown"}{b.domain ? ` (${b.domain})` : ""}{b.exposed_date ? ` — ${b.exposed_date}` : ""}
              </Text>
            ))}
          </View>
        </View>
      ) : null}

      <Text style={styles.heading}>Monitored emails</Text>
      <Text style={styles.muted}>
        Opt-in only: an email is checked against the breach provider only while monitoring is enabled and after you
        explicitly consent.
      </Text>

      <TextInput
        style={styles.input}
        placeholder="name@example.com"
        placeholderTextColor="#64748b"
        autoCapitalize="none"
        keyboardType="email-address"
        value={email}
        onChangeText={setEmail}
      />
      <TextInput
        style={styles.input}
        placeholder="Label (optional)"
        placeholderTextColor="#64748b"
        value={label}
        onChangeText={setLabel}
      />
      <View style={styles.consentRow}>
        <Switch value={consent} onValueChange={setConsent} />
        <Text style={styles.consentText}>I consent to monitoring this email</Text>
      </View>
      <Pressable style={[styles.button, busy && styles.buttonDisabled]} onPress={() => void onAdd()}>
        <Text style={styles.buttonText}>Add email</Text>
      </Pressable>

      <Pressable style={[styles.button, busy && styles.buttonDisabled]} onPress={() => void onCheck()}>
        <Text style={styles.buttonText}>{busy ? "Working…" : "Check now"}</Text>
      </Pressable>

      {summary && (
        <Text style={styles.meta}>
          Checked {summary.checked} · new {summary.hits_new} · total {summary.hits_total}
        </Text>
      )}
      {error && <Text style={styles.error}>{error}</Text>}

      <Text style={styles.heading}>Monitored emails</Text>
      {emails.length === 0 ? (
        <Text style={styles.muted}>No emails are being monitored.</Text>
      ) : (
        emails.map((m) => (
          <View key={m.id} style={styles.card}>
            <Text style={styles.body}>
              {m.email}
              {m.label ? ` · ${m.label}` : ""}
            </Text>
            <Pressable onPress={() => void onRemove(m.id)}>
              <Text style={styles.remove}>Remove</Text>
            </Pressable>
          </View>
        ))
      )}

      <Text style={styles.heading}>Breach hits</Text>
      {hits.length === 0 ? (
        <Text style={styles.muted}>No breaches found.</Text>
      ) : (
        Object.entries(grouped).map(([address, group]) => (
          <View key={address} style={styles.group}>
            <Text style={styles.meta}>{address}</Text>
            {group.map((h) => (
              <View key={h.id} style={styles.card}>
                <Text style={styles.breachName}>
                  {h.name}
                  {h.domain ? ` (${h.domain})` : ""}
                </Text>
                <Text style={styles.muted}>{h.breach_date}</Text>
                <Text style={styles.body}>
                  {h.data_classes.join(", ")}
                  {h.is_verified ? " · verified" : " · unverified"}
                </Text>
              </View>
            ))}
          </View>
        ))
      )}
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#0B1E3A" },
  content: { padding: 16, gap: 12 },
  heading: { color: "#E2E8F0", fontSize: 16, fontWeight: "700", fontFamily: "Cairo_700Bold" },
  input: { backgroundColor: "rgba(255,255,255,0.06)", color: "#E2E8F0", borderRadius: 12, padding: 14, fontFamily: "Cairo_400Regular" },
  consentRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  consentText: { color: "#E2E8F0", fontFamily: "Cairo_400Regular" },
  button: { backgroundColor: "#1D4ED8", borderRadius: 12, padding: 14, alignItems: "center" },
  buttonDisabled: { opacity: 0.6 },
  buttonText: { color: "#FFFFFF", fontWeight: "700", fontFamily: "Cairo_700Bold" },
  meta: { color: "#2ECC71", fontWeight: "600", fontFamily: "Cairo_600SemiBold" },
  muted: { color: "#94A3B8", fontFamily: "Cairo_400Regular" },
  error: { color: "#F87171", fontFamily: "Cairo_400Regular" },
  group: { gap: 8 },
  card: {
    backgroundColor: "rgba(255,255,255,0.06)",
    borderRadius: 12,
    padding: 14,
    gap: 4,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.12)",
  },
  breachName: { color: "#F87171", fontWeight: "600", fontFamily: "Cairo_600SemiBold" },
  remove: { color: "#2ECC71", fontWeight: "600", fontFamily: "Cairo_600SemiBold" },
  body: { color: "#E2E8F0", fontFamily: "Cairo_400Regular" },
})
