import { useState } from "react"
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native"
import { Ionicons } from "@expo/vector-icons"
import { api } from "../../lib/api"
import type { AIResponse, AITopic } from "@amanak/shared-types"

const TOPICS: { id: AITopic; label: string }[] = [
  { id: "phishing", label: "Phishing" },
  { id: "passwords", label: "Passwords" },
  { id: "2fa", label: "2FA" },
  { id: "general", label: "General" },
]

function errorCode(err: unknown): string | undefined {
  return (err as { code?: string } | undefined)?.code
}

export default function AIAssistant() {
  const [topic, setTopic] = useState<AITopic>("phishing")
  const [scanId, setScanId] = useState("")
  const [result, setResult] = useState<AIResponse | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function run(fn: () => Promise<AIResponse>) {
    if (busy) return
    setBusy(true)
    setError(null)
    try {
      setResult(await fn())
    } catch (e) {
      setResult(null)
      setError(
        errorCode(e) === "ai_disabled"
          ? "AI is disabled by configuration."
          : "The AI assistant is unavailable right now.",
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      {/* Robot avatar + greeting */}
      <View style={styles.avatarSection}>
        <View style={styles.avatarCircle}>
          <Ionicons name="hardware-chip-outline" size={40} color="#FFFFFF" />
        </View>
        <Text style={styles.greeting}>
          Hello! How can I help you with cybersecurity today?
        </Text>
      </View>

      <Text style={styles.heading}>Safety guidance</Text>

      {/* Quick topic chips */}
      <View style={styles.topicRow}>
        {TOPICS.map((t) => (
          <Pressable
            key={t.id}
            style={[styles.chip, topic === t.id && styles.chipActive]}
            onPress={() => setTopic(t.id)}
          >
            <Text style={[styles.chipText, topic === t.id && styles.chipTextActive]}>{t.label}</Text>
          </Pressable>
        ))}
      </View>

      {/* User bubble */}
      <View style={styles.userBubbleRow}>
        <View style={styles.userBubble}>
          <Text style={styles.userBubbleText}>Get safety guidance</Text>
        </View>
      </View>

      <Pressable
        style={[styles.button, busy && styles.buttonDisabled]}
        onPress={() => void run(() => api.aiGuidance(topic))}
      >
        <Text style={styles.buttonText}>{busy ? "Working…" : "Get guidance"}</Text>
      </Pressable>

      {/* AI result bubble */}
      {result && (
        <View style={styles.aiBubbleRow}>
          <View style={styles.aiAvatarSmall}>
            <Ionicons name="hardware-chip-outline" size={16} color="#FFFFFF" />
          </View>
          <View style={styles.aiBubble}>
            <Text style={styles.meta}>
              {result.provider} · {result.model} · {result.tokens_used} tokens
            </Text>
            <Text style={styles.body}>{result.text}</Text>
          </View>
        </View>
      )}

      {error && (
        <View style={styles.aiBubbleRow}>
          <View style={styles.aiAvatarSmall}>
            <Ionicons name="hardware-chip-outline" size={16} color="#FFFFFF" />
          </View>
          <View style={styles.aiBubble}>
            <Text style={styles.error}>{error}</Text>
          </View>
        </View>
      )}

      <Text style={styles.heading}>Explain a scan</Text>
      <TextInput
        style={styles.input}
        placeholder="Scan ID"
        placeholderTextColor="#64748b"
        value={scanId}
        onChangeText={setScanId}
        keyboardType="number-pad"
      />
      <Pressable
        style={[styles.button, busy && styles.buttonDisabled]}
        onPress={() => void run(() => api.aiExplainScan(scanId))}
      >
        <Text style={styles.buttonText}>Explain scan</Text>
      </Pressable>

      {/* Input bar at bottom */}
      <View style={styles.inputBar}>
        <TextInput
          style={styles.inputBarField}
          placeholder="Type a message…"
          placeholderTextColor="#64748b"
        />
        <Pressable style={styles.sendButton}>
          <Ionicons name="send" size={18} color="#FFFFFF" />
        </Pressable>
      </View>
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#0B1E3A" },
  content: { padding: 16, gap: 12 },
  avatarSection: { alignItems: "center", gap: 12, marginBottom: 8 },
  avatarCircle: {
    width: 80,
    height: 80,
    borderRadius: 40,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderColor: "#3B82F6",
  },
  greeting: { color: "#E2E8F0", fontSize: 15, fontFamily: "Cairo_600SemiBold", lineHeight: 22, textAlign: "center" },
  userBubbleRow: { flexDirection: "row", justifyContent: "flex-end" },
  userBubble: { backgroundColor: "#1D4ED8", borderRadius: 16, padding: 12, maxWidth: "80%" },
  userBubbleText: { color: "#FFFFFF", fontFamily: "Cairo_400Regular", fontSize: 14 },
  aiBubbleRow: { flexDirection: "row", alignItems: "flex-start", gap: 8 },
  aiAvatarSmall: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: "#1D4ED8",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "#3B82F6",
  },
  aiBubble: { flex: 1, backgroundColor: "rgba(255,255,255,0.06)", borderRadius: 16, padding: 12, gap: 8, borderWidth: 1, borderColor: "rgba(255,255,255,0.12)" },
  heading: { color: "#E2E8F0", fontSize: 16, fontWeight: "700", fontFamily: "Cairo_700Bold" },
  topicRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: { paddingVertical: 8, paddingHorizontal: 14, borderRadius: 999, backgroundColor: "rgba(255,255,255,0.06)", borderWidth: 1, borderColor: "rgba(255,255,255,0.2)" },
  chipActive: { backgroundColor: "#1D4ED8", borderColor: "#3B82F6" },
  chipText: { color: "#94A3B8", fontWeight: "600", fontFamily: "Cairo_600SemiBold" },
  chipTextActive: { color: "#FFFFFF" },
  input: { backgroundColor: "rgba(255,255,255,0.06)", color: "#E2E8F0", borderRadius: 12, padding: 14, fontFamily: "Cairo_400Regular" },
  button: { backgroundColor: "#1D4ED8", borderRadius: 12, padding: 14, alignItems: "center" },
  buttonDisabled: { opacity: 0.6 },
  buttonText: { color: "#FFFFFF", fontWeight: "700", fontFamily: "Cairo_700Bold" },
  error: { color: "#F87171", fontFamily: "Cairo_400Regular" },
  meta: { color: "#2ECC71", fontWeight: "600", fontFamily: "Cairo_600SemiBold", fontSize: 12 },
  body: { color: "#E2E8F0", lineHeight: 20, fontFamily: "Cairo_400Regular" },
  inputBar: { flexDirection: "row", gap: 8, alignItems: "center", marginTop: 8 },
  inputBarField: { flex: 1, backgroundColor: "rgba(255,255,255,0.06)", color: "#E2E8F0", borderRadius: 24, paddingHorizontal: 16, paddingVertical: 12, fontFamily: "Cairo_400Regular", borderWidth: 1, borderColor: "rgba(255,255,255,0.12)" },
  sendButton: { width: 44, height: 44, borderRadius: 22, backgroundColor: "#1D4ED8", alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: "#3B82F6" },
})
