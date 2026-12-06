import { useEffect, useRef, useState } from "react"
import { api } from "../lib/api"
import { useT } from "../design/i18n"
import type { AIConversation, AIConversationDetail, AIMessage } from "@amanak/shared-types"
import { Button, ErrorState } from "../design/components"
import { IconAI } from "../design/icons"

const QUICK_PROMPTS = [
  "كيف أحمي حسابي؟",
  "ما هو التصيد الاحتيالي؟",
  "كيف أختار كلمة مرور قوية؟",
]

export default function Chat() {
  const t = useT()
  const [conversations, setConversations] = useState<AIConversation[]>([])
  const [activeId, setActiveId] = useState<number | null>(null)
  const [detail, setDetail] = useState<AIConversationDetail | null>(null)
  const [input, setInput] = useState("")
  const [sending, setSending] = useState(false)
  const [loadingList, setLoadingList] = useState(true)
  const [loadingDetail, setLoadingDetail] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const endRef = useRef<HTMLDivElement>(null)

  async function loadList(selectFirst = false) {
    setLoadingList(true)
    try {
      const list = await api.listConversations()
      const arr = Array.isArray(list) ? list : ((list as any)?.results ?? [])
      setConversations(arr)
      if (selectFirst && arr.length > 0) setActiveId(arr[0].id)
    } catch (e: any) {
      setError(e?.message || t("ai.unavailable"))
    } finally {
      setLoadingList(false)
    }
  }

  useEffect(() => { void loadList(true) }, [])

  useEffect(() => {
    if (!activeId) { setDetail(null); return }
    setLoadingDetail(true)
    api.getConversation(activeId)
      .then(setDetail)
      .catch((e: any) => setError(e?.message || t("ai.unavailable")))
      .finally(() => setLoadingDetail(false))
  }, [activeId])

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth" }) }, [detail?.messages?.length, sending])

  async function newConversation() {
    setError(null)
    try {
      const c = await api.createConversation()
      setConversations((prev) => [c, ...prev])
      setActiveId(c.id)
      setDetail({ ...(c as any), messages: [] })
      return c
    } catch (e: any) {
      setError(e?.message || t("common.error"))
      return null
    }
  }

  async function sendText(raw: string) {
    const text = raw.trim()
    if (!text || sending) return
    setError(null)
    let convId = activeId
    if (!convId) {
      const c = await newConversation()
      if (!c) return
      convId = c.id
    }
    setInput("")
    setSending(true)
    try {
      const { user, assistant } = await api.sendChatMessage(convId, text)
      setDetail((prev) => prev ? { ...prev, messages: [...(prev.messages || []), user, assistant], message_count: (prev.message_count || 0) + 2 } : prev)
      setConversations((prev) => prev.map((c) => c.id === convId ? { ...c, title: c.title || text.slice(0, 60), last_message_at: new Date().toISOString(), message_count: (c.message_count || 0) + 2 } : c))
    } catch (e: any) {
      setError(e?.message || t("ai.unavailable"))
      setInput(text)
    } finally {
      setSending(false)
    }
  }

  async function removeConversation(id: number) {
    try {
      await api.deleteConversation(id)
      const next = conversations.filter((c) => c.id !== id)
      setConversations(next)
      if (activeId === id) { setActiveId(next[0]?.id ?? null); setDetail(null) }
    } catch (e: any) {
      setError(e?.message || t("common.error"))
    }
  }

  const messages = detail?.messages || []
  const showEmpty = !loadingDetail && messages.length === 0

  return (
    <div className="amk-page" style={{ paddingBottom: 0 }}>
      <div className="amk-page-head">
        <div>
          <h1 style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <span style={{ width: 36, height: 36, borderRadius: 12, background: "linear-gradient(135deg,#1D4ED8,#7c3aed)", display: "inline-flex", alignItems: "center", justifyContent: "center", boxShadow: "0 0 24px rgba(29,78,216,0.45)" }}>
              <IconAI size={18} />
            </span>
            {t("ai.chat.title")}
          </h1>
          <p>{t("ai.chat.subtitle")}</p>
        </div>
        <button
          onClick={() => void newConversation()}
          style={{ border: "none", color: "#fff", padding: "10px 18px", borderRadius: 12, fontWeight: 700, cursor: "pointer",
            background: "linear-gradient(135deg,#1D4ED8,#7c3aed)", boxShadow: "0 8px 24px rgba(29,78,216,0.35)" }}
        >
          + {t("ai.chat.new")}
        </button>
      </div>

      {error && <ErrorState title={t("common.error")} message={error} />}

      <div style={{ display: "grid", gridTemplateColumns: "minmax(240px, 320px) minmax(0, 1fr)", gap: 16, minHeight: "calc(100vh - 220px)" }}>
        <aside className="amk-card" style={{ padding: 0, overflow: "hidden", background: "linear-gradient(180deg, rgba(255,255,255,0.04), rgba(255,255,255,0.01))", border: "1px solid rgba(255,255,255,0.08)" }}>
          <div style={{ padding: "14px 16px", fontWeight: 700, borderBottom: "1px solid rgba(255,255,255,0.06)", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span>{t("ai.chat.history")}</span>
            <span className="amk-muted" style={{ fontSize: 12 }}>{conversations.length}</span>
          </div>
          {loadingList && <div className="amk-muted" style={{ padding: 16 }}>{t("common.loading")}</div>}
          {!loadingList && conversations.length === 0 && <div className="amk-muted" style={{ padding: 16 }}>{t("ai.chat.empty_history")}</div>}
          <div style={{ overflowY: "auto", maxHeight: "calc(100vh - 320px)" }}>
            {conversations.map((c) => (
              <div key={c.id} style={{ display: "flex", alignItems: "center", gap: 6, padding: "6px 8px", borderBottom: "1px solid rgba(255,255,255,0.04)", background: activeId === c.id ? "rgba(29,78,216,0.18)" : "transparent" }}>
                <button onClick={() => setActiveId(c.id)} style={{ flex: 1, textAlign: "start", background: "none", border: "none", color: "inherit", padding: "8px 6px", cursor: "pointer", minWidth: 0 }}>
                  <div style={{ fontWeight: activeId === c.id ? 700 : 500, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", fontSize: 14 }}>
                    {c.title || `${t("ai.chat.conversation")} #${c.id}`}
                  </div>
                  <div className="amk-muted" style={{ fontSize: 11, marginTop: 2 }}>{c.message_count ?? 0} {t("ai.chat.messages")}</div>
                </button>
                <button onClick={() => void removeConversation(c.id)} aria-label={t("common.delete")}
                  style={{ background: "none", border: "none", color: "rgba(255,255,255,0.45)", cursor: "pointer", padding: "6px 8px", borderRadius: 8, fontSize: 16 }}>×</button>
              </div>
            ))}
          </div>
        </aside>

        <section className="amk-card" style={{ padding: 0, display: "flex", flexDirection: "column", minHeight: 520, background: "linear-gradient(180deg, rgba(255,255,255,0.03), rgba(255,255,255,0.01))", border: "1px solid rgba(255,255,255,0.08)", overflow: "hidden" }}>
          <div style={{ flex: 1, overflowY: "auto", padding: 20, display: "flex", flexDirection: "column", gap: 14 }}>
            {showEmpty && (
              <div style={{ margin: "auto", textAlign: "center", maxWidth: 520, padding: "40px 16px" }}>
                <div style={{ width: 84, height: 84, borderRadius: 28, margin: "0 auto 18px", background: "linear-gradient(135deg,#1D4ED8,#7c3aed)", display: "flex", alignItems: "center", justifyContent: "center", boxShadow: "0 0 40px rgba(29,78,216,0.45)" }}>
                  <IconAI size={38} />
                </div>
                <h2 style={{ margin: "0 0 8px", fontSize: 24 }}>مرحباً 👋</h2>
                <p className="amk-muted" style={{ margin: "0 0 20px", fontSize: 15 }}>كيف يمكنني مساعدتك في الأمان السيبراني اليوم؟</p>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 10, justifyContent: "center" }}>
                  {QUICK_PROMPTS.map((q) => (
                    <button key={q} onClick={() => void sendText(q)}
                      style={{ background: "rgba(29,78,216,0.12)", border: "1px solid rgba(29,78,216,0.35)", color: "#c7d7ff", padding: "10px 14px", borderRadius: 999, cursor: "pointer", fontSize: 13 }}>
                      {q}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {messages.map((m: AIMessage) => {
              const isUser = m.role === "user"
              return (
                <div key={m.id} style={{ display: "flex", justifyContent: isUser ? "flex-end" : "flex-start", gap: 10, alignItems: "flex-start" }}>
                  {!isUser && (
                    <div aria-hidden="true" style={{ width: 34, height: 34, borderRadius: 12, flexShrink: 0, background: "linear-gradient(135deg,#1D4ED8,#7c3aed)", display: "flex", alignItems: "center", justifyContent: "center", boxShadow: "0 0 18px rgba(124,58,237,0.45)" }}>
                      <IconAI size={16} />
                    </div>
                  )}
                  <div style={{
                    maxWidth: "min(78%, 760px)",
                    padding: "12px 14px",
                    borderRadius: isUser ? "18px 18px 4px 18px" : "18px 18px 18px 4px",
                    background: isUser ? "#1D4ED8" : "rgba(255,255,255,0.06)",
                    border: isUser ? "1px solid rgba(96,165,250,0.35)" : "1px solid rgba(255,255,255,0.08)",
                    color: "#fff",
                    boxShadow: isUser ? "0 8px 24px rgba(29,78,216,0.25)" : "0 8px 24px rgba(0,0,0,0.18)",
                    backdropFilter: isUser ? undefined : "blur(8px)",
                  }}>
                    <div style={{ fontSize: 11, opacity: 0.7, marginBottom: 6, fontWeight: 700 }}>
                      {isUser ? t("ai.chat.you") : t("ai.chat.assistant")}
                    </div>
                    <div style={{ whiteSpace: "pre-wrap", lineHeight: 1.7, fontSize: 14 }}>{m.content || (m as any).snippet || ""}</div>
                  </div>
                </div>
              )
            })}

            {sending && (
              <div style={{ display: "flex", justifyContent: "flex-start", gap: 10, alignItems: "flex-start" }}>
                <div aria-hidden="true" style={{ width: 34, height: 34, borderRadius: 12, flexShrink: 0, background: "linear-gradient(135deg,#1D4ED8,#7c3aed)", display: "flex", alignItems: "center", justifyContent: "center", boxShadow: "0 0 18px rgba(124,58,237,0.45)" }}>
                  <IconAI size={16} />
                </div>
                <div style={{ padding: "12px 16px", borderRadius: "18px 18px 18px 4px", background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.08)" }}>
                  <span className="amk-muted" style={{ fontSize: 14 }}>{t("ai.chat.thinking")}<span style={{ display: "inline-block", width: 18, textAlign: "left" }}>...</span></span>
                </div>
              </div>
            )}
            <div ref={endRef} />
          </div>

          <div style={{ padding: 14, borderTop: "1px solid rgba(255,255,255,0.08)", background: "rgba(0,0,0,0.18)", display: "flex", gap: 10, alignItems: "flex-end" }}>
            <textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void sendText(input) } }}
              placeholder={t("ai.chat.placeholder")}
              rows={2}
              disabled={sending}
              style={{ flex: 1, resize: "none", borderRadius: 16, padding: "12px 14px", background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.1)", color: "#fff", outline: "none", fontSize: 14, lineHeight: 1.5 }}
            />
            <button
              onClick={() => void sendText(input)}
              disabled={sending || !input.trim()}
              aria-label={t("ai.chat.send")}
              style={{ width: 48, height: 48, borderRadius: "50%", border: "none", cursor: sending || !input.trim() ? "not-allowed" : "pointer",
                background: "linear-gradient(135deg,#1D4ED8,#7c3aed)", color: "#fff", fontSize: 18, fontWeight: 700,
                boxShadow: sending || !input.trim() ? "none" : "0 0 22px rgba(29,78,216,0.5)", opacity: sending || !input.trim() ? 0.55 : 1 }}
            >
              ➤
            </button>
          </div>
        </section>
      </div>
    </div>
  )
}
