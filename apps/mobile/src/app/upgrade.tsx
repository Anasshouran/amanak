import { useCallback, useEffect, useState } from "react"
import { Button, ScrollView, StyleSheet, Text, View } from "react-native"
import * as WebBrowser from "expo-web-browser"
import type {
  BillingPeriod,
  Payment,
  Plan,
  Subscription,
} from "@amanak/shared-types"
import { api } from "../lib/api"

/**
 * Upgrade / local checkout entry point.
 *
 * This screen only wires the flow: it asks the backend for a YallaPaySudan
 * hosted-checkout URL and opens it in the in-app browser. The redirect is not
 * treated as proof of payment — the subscription is re-read from the backend,
 * which is updated by the gateway webhook.
 *
 * Visual design is intentionally minimal and will be replaced later.
 */

function priceLabel(plan: Plan, period: BillingPeriod): string {
  const sdg = (plan as any)?.price_sdg?.[period]
  const usd = period === "yearly" ? plan.price_yearly : plan.price_monthly
  if (sdg !== null && sdg !== undefined && sdg !== "") {
    const n = Number(sdg)
    if (Number.isFinite(n) && n > 0) {
      const usdNum = Number(usd)
      const usdRef = Number.isFinite(usdNum) && usdNum > 0 ? ` (≈ $${usdNum.toFixed(2)})` : ""
      return `${n.toLocaleString("en-US")} SDG / ${period === "yearly" ? "yr" : "mo"}${usdRef}`
    }
  }
  if (usd === null || usd === undefined) return "Contact sales"
  const num = Number(usd)
  if (num === 0) return plan.price_note || "Free"
  return `$${num.toFixed(2)} list / ${period === "yearly" ? "yr" : "mo"}`
}

export default function Upgrade() {
  const [plans, setPlans] = useState<Plan[]>([])
  const [sub, setSub] = useState<Subscription | null>(null)
  const [period, setPeriod] = useState<BillingPeriod>("monthly")
  const [loading, setLoading] = useState(false)
  const [busy, setBusy] = useState<string | null>(null)
  const [payment, setPayment] = useState<Payment | null>(null)
  const [message, setMessage] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const [p, s] = await Promise.all([api.getPlans(), api.getSubscription()])
      setPlans(p.filter((plan) => plan.id !== "free" && plan.is_available !== false))
      setSub(s)
      return s
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  async function subscribe(plan: Plan) {
    setBusy(plan.id)
    setMessage(null)
    setPayment(null)
    try {
      const created = await api.createBillingPayment({
        plan_id: plan.id,
        period,
      })
      setPayment(created)
      if (!created.payment_url) {
        setMessage("The gateway did not return a checkout URL.")
        return
      }
      await WebBrowser.openBrowserAsync(created.payment_url)
      // The webhook may land slightly after the browser closes; refresh the
      // server-side subscription instead of trusting the redirect.
      await load()
      setMessage("Payment submitted. Subscription status refreshed from the server.")
    } catch (err: any) {
      setMessage(err?.message || err?.code || "Could not start checkout.")
    } finally {
      setBusy(null)
    }
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.heading}>Upgrade</Text>
      <Text style={styles.body}>
        Local payments are processed by YallaPaySudan in SDG. The subscription
        is upgraded only after the gateway confirms the payment.
      </Text>

      <View style={styles.row}>
        <Button
          title="Monthly"
          onPress={() => setPeriod("monthly")}
          disabled={period === "monthly"}
        />
        <Button
          title="Yearly"
          onPress={() => setPeriod("yearly")}
          disabled={period === "yearly"}
        />
      </View>

      <Button
        title={loading ? "Loading…" : "Refresh"}
        onPress={() => void load()}
        disabled={loading}
      />

      {sub && (
        <View style={styles.card}>
          <Text style={styles.title}>Current plan: {sub.plan.name_en}</Text>
          <Text style={styles.body}>Status: {sub.status}</Text>
          <Text style={styles.body}>Provider: {sub.provider}</Text>
        </View>
      )}

      {plans.map((plan) => (
        <View key={plan.id} style={styles.card}>
          <Text style={styles.title}>{plan.name_en}</Text>
          <Text style={styles.body}>{priceLabel(plan, period)}</Text>
          {plan.price_note ? (
            <Text style={styles.muted}>{plan.price_note}</Text>
          ) : null}
          <Button
            title={busy === plan.id ? "Opening…" : "Subscribe"}
            onPress={() => void subscribe(plan)}
            disabled={busy !== null || sub?.plan.id === plan.id}
          />
        </View>
      ))}

      {payment && (
        <View style={styles.card}>
          <Text style={styles.title}>Payment created</Text>
          <Text style={styles.body}>
            {payment.amount} {payment.currency} · {payment.status}
          </Text>
          <Text style={styles.muted}>{payment.client_reference_id}</Text>
        </View>
      )}

      {message ? <Text style={styles.warn}>{message}</Text> : null}
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#0f172a" },
  content: { padding: 16, gap: 12 },
  heading: { color: "#e2e8f0", fontSize: 22, fontWeight: "700" },
  card: { backgroundColor: "#1e293b", borderRadius: 12, padding: 14, gap: 6 },
  row: { flexDirection: "row", gap: 12 },
  title: { color: "#e2e8f0", fontSize: 16, fontWeight: "600" },
  body: { color: "#e2e8f0" },
  muted: { color: "#94a3b8", fontSize: 12 },
  warn: { color: "#fbbf24" },
})
