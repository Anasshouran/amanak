import { useCallback, useEffect, useState } from "react"
import { Modal, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from "react-native"
import { Ionicons } from "@expo/vector-icons"
import { LinearGradient } from "expo-linear-gradient"
import { api } from "../../lib/api"

const GL = LinearGradient as any

export default function Family() {
  const [loading, setLoading] = useState(true)
  const [family, setFamily] = useState<any>(null)
  const [members, setMembers] = useState<any[]>([])
  const [email, setEmail] = useState("")
  const [inviting, setInviting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [me, setMe] = useState<any>(null)
  const [inviteOpen, setInviteOpen] = useState(false)

  const refresh = useCallback(async () => {
    setLoading(true)
    try {
      const f = await api.getFamily()
      setFamily(f)
      const m = await api.listMembers()
      setMembers(m)
      const meData = await api.getMe()
      setMe(meData)
    } catch (e: any) {
      if (e?.code === "not_found") setFamily(null)
      else setError(e?.message || "Error loading family.")
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { void refresh() }, [refresh])

  async function onInvite() {
    if (!email.trim()) return
    setInviting(true)
    try {
      await api.createInvitation({ invited_email: email.trim() })
      setEmail("")
      setInviteOpen(false)
      await refresh()
    } catch (e: any) {
      setError(e?.message || "Could not invite.")
    } finally {
      setInviting(false)
    }
  }

  if (loading) {
    return (
      <View style={styles.container}>
        <Text style={styles.muted}>Loading family…</Text>
      </View>
    )
  }

  if (family === null) {
    return (
      <ScrollView style={styles.container} contentContainerStyle={styles.content}>
        <View style={styles.emptyState}>
          <View style={styles.shieldCircle}>
            <Ionicons name="people-outline" size={48} color="#FFFFFF" />
          </View>
          <Text style={styles.heading}>Family Protection</Text>
          <Text style={styles.muted}>Family-level privacy controls. Default: aggregate score only.</Text>
          <Pressable
            style={styles.gradientButton}
            onPress={async () => { await api.createFamily("My Family"); await refresh(); }}
          >
            <GL colors={["#1D4ED8", "#3B82F6"]} style={styles.gradientButtonInner}>
              <Ionicons name="add" size={20} color="#FFFFFF" />
              <Text style={styles.gradientButtonText}>Create family</Text>
            </GL>
          </Pressable>
        </View>
        {error && <Text style={styles.error}>{error}</Text>}
      </ScrollView>
    )
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.heading}>Family: {family.name}</Text>
      <Text style={styles.muted}>Guardian: {(family as any).guardian?.display_name || "—"}</Text>

      <Text style={styles.subheading}>Members</Text>
      {members.map((m: any) => (
        <View key={m.user_id} style={styles.card}>
          <View style={styles.memberRow}>
            <View style={styles.scoreCircle}>
              <Text style={styles.scoreText}>{m.security_score ?? 0}</Text>
            </View>
            <View style={styles.memberInfo}>
              <Text style={styles.body}>{m.display_name || "—"}</Text>
              <Text style={styles.muted}>{m.role === "guardian" ? "Guardian" : "Member"} · Score {m.security_score}</Text>
            </View>
          </View>
        </View>
      ))}

      {me && (
        <>
          <Text style={styles.subheading}>Sharing preferences</Text>
          <Text style={styles.muted}>You control what the guardian sees. Nothing is shared by default.</Text>
          <View style={styles.row}>
            <Text style={styles.body}>Share high-severity incidents</Text>
            <Switch value={!!me.share_incidents} onValueChange={async (v) => { await api.updateMe({ share_incidents: v }); await refresh(); }} />
          </View>
          <View style={styles.row}>
            <Text style={styles.body}>Share device count</Text>
            <Switch value={!!me.share_devices} onValueChange={async (v) => { await api.updateMe({ share_devices: v }); await refresh(); }} />
          </View>
          <View style={styles.row}>
            <Text style={styles.body}>Share breach hits</Text>
            <Switch value={!!me.share_breach} onValueChange={async (v) => { await api.updateMe({ share_breach: v }); await refresh(); }} />
          </View>
          <View style={styles.row}>
            <Text style={styles.body}>Share scans</Text>
            <Switch value={!!me.share_scans} onValueChange={async (v) => { await api.updateMe({ share_scans: v }); await refresh(); }} />
          </View>
        </>
      )}

      <Pressable style={styles.inviteButton} onPress={() => setInviteOpen(true)}>
        <GL colors={["#1D4ED8", "#3B82F6"]} style={styles.inviteButtonInner}>
          <Ionicons name="person-add-outline" size={20} color="#FFFFFF" />
          <Text style={styles.inviteButtonText}>Invite member</Text>
        </GL>
      </Pressable>

      {error && <Text style={styles.error}>{error}</Text>}

      {/* Invite Modal */}
      <Modal visible={inviteOpen} transparent animationType="fade" onRequestClose={() => setInviteOpen(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Invite a member</Text>
            <TextInput
              style={styles.input}
              placeholder="invited@email.com"
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
              autoCapitalize="none"
              placeholderTextColor="#64748b"
            />
            <View style={styles.modalActions}>
              <Pressable style={styles.modalCancel} onPress={() => setInviteOpen(false)}>
                <Text style={styles.modalCancelText}>Cancel</Text>
              </Pressable>
              <Pressable style={styles.modalSend} onPress={() => void onInvite()} disabled={inviting || !email.trim()}>
                <Text style={styles.modalSendText}>{inviting ? "Working…" : "Send"}</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#0B1E3A" },
  content: { padding: 16, gap: 12 },
  emptyState: { alignItems: "center", gap: 16, marginTop: 40 },
  shieldCircle: {
    width: 80,
    height: 80,
    borderRadius: 40,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#1D4ED8",
    borderWidth: 2,
    borderColor: "#3B82F6",
  },
  heading: { color: "#E2E8F0", fontSize: 22, fontWeight: "700", fontFamily: "Cairo_700Bold" },
  subheading: { color: "#E2E8F0", fontSize: 16, fontWeight: "600", fontFamily: "Cairo_600SemiBold", marginTop: 12 },
  muted: { color: "#94A3B8", fontFamily: "Cairo_400Regular" },
  body: { color: "#E2E8F0", fontFamily: "Cairo_400Regular" },
  card: { backgroundColor: "rgba(255,255,255,0.06)", borderRadius: 12, padding: 14, gap: 4, borderWidth: 1, borderColor: "rgba(255,255,255,0.12)" },
  memberRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  scoreCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#1D4ED8",
    borderWidth: 1,
    borderColor: "#3B82F6",
  },
  scoreText: { color: "#FFFFFF", fontWeight: "700", fontSize: 14, fontFamily: "Cairo_700Bold" },
  memberInfo: { flex: 1, gap: 2 },
  row: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingVertical: 8 },
  input: { backgroundColor: "rgba(255,255,255,0.06)", color: "#E2E8F0", borderRadius: 12, padding: 14, fontFamily: "Cairo_400Regular", borderWidth: 1, borderColor: "rgba(255,255,255,0.12)" },
  error: { color: "#F87171", fontFamily: "Cairo_400Regular", marginTop: 8 },
  gradientButton: { borderRadius: 12, overflow: "hidden" },
  gradientButtonInner: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, paddingVertical: 14, paddingHorizontal: 24 },
  gradientButtonText: { color: "#FFFFFF", fontWeight: "700", fontFamily: "Cairo_700Bold" },
  inviteButton: { borderRadius: 12, overflow: "hidden", marginTop: 8 },
  inviteButtonInner: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, paddingVertical: 14, paddingHorizontal: 24 },
  inviteButtonText: { color: "#FFFFFF", fontWeight: "700", fontFamily: "Cairo_700Bold" },
  modalOverlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.6)", justifyContent: "center", padding: 24 },
  modalCard: { backgroundColor: "#0B1E3A", borderRadius: 16, padding: 24, gap: 12, borderWidth: 1, borderColor: "rgba(255,255,255,0.12)" },
  modalTitle: { color: "#E2E8F0", fontSize: 18, fontWeight: "700", fontFamily: "Cairo_700Bold" },
  modalActions: { flexDirection: "row", gap: 12, justifyContent: "flex-end" },
  modalCancel: { paddingVertical: 10, paddingHorizontal: 16 },
  modalCancelText: { color: "#94A3B8", fontFamily: "Cairo_600SemiBold" },
  modalSend: { backgroundColor: "#1D4ED8", borderRadius: 8, paddingVertical: 10, paddingHorizontal: 20 },
  modalSendText: { color: "#FFFFFF", fontWeight: "700", fontFamily: "Cairo_700Bold" },
})
