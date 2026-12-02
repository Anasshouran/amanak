import { useEffect, useRef, useState, type ReactNode } from "react"
import { ActivityIndicator, AppState, Pressable, ScrollView, Text, TextInput, View } from "react-native"
import type { PasswordVaultProfile } from "@amanak/shared-types"
import {
  authenticateWithBiometrics,
  forgetVaultKey,
  isBiometricEnabled,
  rememberVaultKey,
} from "../lib/biometrics"
import { readCached } from "../lib/offlineCache"
import { b64Decode } from "../lib/vault/bytes"
import { deriveKeyBytes } from "../lib/vault/vault"
import { verifyKey } from "../lib/vault/verification"
import { useAuth } from "../state/AuthContext"
import { useLocale } from "../design/LocaleProvider"
import { useTokens } from "../design/tokens"

/**
 * App-start lock screen. When the user opts into biometrics, the app requires
 * Face ID / fingerprint once per foreground session before any screen is
 * rendered. A cached vault master password can always unlock instead; without
 * one, the fallback is a fresh sign-in.
 */
export function AppLockGate({ children }: { children: ReactNode }) {
  const { user, logout } = useAuth()
  const { t } = useLocale()
  const tokens = useTokens()

  const [enabled, setEnabled] = useState(false)
  const [unlocked, setUnlocked] = useState(false)
  const [prompting, setPrompting] = useState(false)
  const [passwordMode, setPasswordMode] = useState(false)
  const [password, setPassword] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [profile, setProfile] = useState<PasswordVaultProfile | null>(null)
  const [appActive, setAppActive] = useState(AppState.currentState === "active")
  const promptedFor = useRef<number | null>(null)
  const appActiveRef = useRef(appActive)
  const userId = user?.id ?? null

  useEffect(() => {
    let active = true
    void isBiometricEnabled().then((value) => {
      if (active) setEnabled(value)
    })
    return () => {
      active = false
    }
  }, [])

  // A new account (or logout) must never inherit the previous session's lock.
  useEffect(() => {
    promptedFor.current = null
    setUnlocked(false)
    setPasswordMode(false)
    setPassword("")
    setError(null)
    setProfile(null)
    if (userId) {
      void readCached<PasswordVaultProfile>("passwordProfile", userId).then(setProfile)
    }
  }, [userId])

  async function prompt() {
    if (!userId || prompting || unlocked) return
    promptedFor.current = userId
    setPrompting(true)
    setError(null)
    const ok = await authenticateWithBiometrics(t("biometric.prompt.startup"))
    // If the app was backgrounded while the system prompt was open, never
    // carry that success back into an unlocked foreground session.
    const stillActive = appActiveRef.current
    setUnlocked(ok && stillActive)
    if (!ok) setError(t("biometric.failed"))
    setPrompting(false)
  }

  useEffect(() => {
    if (!appActive || !enabled || !userId || unlocked || prompting || promptedFor.current === userId) return
    void prompt()
  }, [appActive, enabled, userId, unlocked, prompting])

  // Re-lock when the app goes to the background, prompt again on foreground.
  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      const active = state === "active"
      appActiveRef.current = active
      setAppActive(active)
      promptedFor.current = null
      if (!active) {
        setUnlocked(false)
        setPasswordMode(false)
      }
    })
    return () => subscription.remove()
  }, [])

  async function submitPassword() {
    if (!userId || !profile || busy) return
    setBusy(true)
    setError(null)
    try {
      const key = deriveKeyBytes(password, b64Decode(profile.kdf_salt), profile.kdf_iterations)
      if (!verifyKey(key, b64Decode(profile.verification_iv), b64Decode(profile.verification_ciphertext))) {
        throw new Error("wrong_password")
      }
      await rememberVaultKey(userId, key)
      setPassword("")
      setUnlocked(true)
    } catch {
      setError(t("passwords.unlock.err.wrong", { attempts: 5 }))
    } finally {
      setBusy(false)
    }
  }

  async function signInAgain() {
    if (userId) await forgetVaultKey(userId)
    await logout()
  }

  if (!user || !enabled || unlocked) return <>{children}</>

  return (
    <ScrollView
      contentContainerStyle={{
        flexGrow: 1,
        justifyContent: "center",
        alignItems: "center",
        padding: tokens.space[6],
        gap: tokens.space[4],
        backgroundColor: "#0B1E3A",
      }}
    >
      <View style={{ width: 72, height: 72, borderRadius: 36, backgroundColor: "rgba(46,204,113,0.15)", borderWidth: 2, borderColor: "rgba(46,204,113,0.5)", alignItems: "center", justifyContent: "center" }}>
        <Text style={{ fontSize: 36 }}>🛡️</Text>
      </View>
      <Text style={{ color: tokens.c.textStrong, fontSize: tokens.size.xl, fontWeight: "700" }}>
        {t("biometric.gate.title")}
      </Text>
      <Text style={{ color: tokens.c.muted, textAlign: "center" }}>
        {t("biometric.gate.description")}
      </Text>
      {error ? (
        <Text accessibilityRole="alert" style={{ color: tokens.c.warning, textAlign: "center" }}>
          {error}
        </Text>
      ) : null}

      {passwordMode ? (
        <View style={{ width: "100%", gap: tokens.space[3], maxWidth: 360 }}>
          <TextInput
            accessibilityLabel={t("passwords.unlock.label")}
            placeholder={t("passwords.unlock.label")}
            placeholderTextColor={tokens.c.muted}
            secureTextEntry
            autoCapitalize="none"
            value={password}
            onChangeText={setPassword}
            style={{
              backgroundColor: tokens.c.surface2,
              borderWidth: 1,
              borderColor: tokens.c.border,
              borderRadius: tokens.radius.md,
              paddingHorizontal: tokens.space[3],
              paddingVertical: tokens.space[2],
              color: tokens.c.text,
            }}
          />
          <Pressable
            accessibilityRole="button"
            disabled={busy}
            onPress={() => void submitPassword()}
            style={{ backgroundColor: tokens.c.brand, borderRadius: tokens.radius.md, paddingVertical: tokens.space[3], alignItems: "center", opacity: busy ? 0.6 : 1 }}
          >
            <Text style={{ color: tokens.c.brandContrast, fontWeight: "700" }}>
              {busy ? t("passwords.unlock.working") : t("vault.unlock")}
            </Text>
          </Pressable>
        </View>
      ) : (
        <View style={{ gap: tokens.space[3], alignItems: "center" }}>
          <Pressable
            accessibilityRole="button"
            disabled={prompting}
            onPress={() => void prompt()}
            style={{ backgroundColor: tokens.c.brand, borderRadius: tokens.radius.md, paddingHorizontal: tokens.space[5], paddingVertical: tokens.space[3], opacity: prompting ? 0.6 : 1 }}
          >
            {prompting ? (
              <ActivityIndicator color={tokens.c.brandContrast} />
            ) : (
              <Text style={{ color: tokens.c.brandContrast, fontWeight: "700" }}>{t("biometric.unlock")}</Text>
            )}
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              if (profile) setPasswordMode(true)
              else void signInAgain()
            }}
            style={{ padding: tokens.space[2] }}
          >
            <Text style={{ color: tokens.c.brand }}>
              {profile ? t("biometric.fallback") : t("biometric.signin_again")}
            </Text>
          </Pressable>
        </View>
      )}
    </ScrollView>
  )
}
