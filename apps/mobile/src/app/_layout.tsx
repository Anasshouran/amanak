import { Stack } from "expo-router"
import { StatusBar } from "expo-status-bar"
import { SafeAreaProvider } from "react-native-safe-area-context"
import { LocaleProvider } from "../design/LocaleProvider"
import { ContextProvider } from "../design/ContextProvider"
import { ThemeProvider, useTheme } from "../design/ThemeProvider"
import { AuthProvider, useAuth } from "../state/AuthContext"
import { registerForPush, setupNotificationTapHandler } from "../lib/push"
import { AppLockGate } from "../components/AppLockGate"
import { useRouter } from "expo-router"
import { useEffect, useRef, useState } from "react"
import { useFonts } from "expo-font"
import {
  Cairo_400Regular,
  Cairo_600SemiBold,
  Cairo_700Bold,
} from "@expo-google-fonts/cairo"
import { loadApiOverride, API_OVERRIDE_ENABLED } from "../lib/apiSettings"

/** Status bar tint follows the active theme rather than a hardcoded colour. */
function ThemedStatusBar() {
  const { theme } = useTheme()
  return <StatusBar style={theme === "dark" ? "light" : "dark"} />
}


function PushRegistrar() {
  const { user } = useAuth()
  const router = useRouter()
  const registeredFor = useRef<number | null>(null)
  useEffect(() => {
    const unsubscribe = setupNotificationTapHandler((path: string) => router.push(path as any))
    return unsubscribe
  }, [router])
  useEffect(() => {
    if (!user || registeredFor.current === user.id) return
    registeredFor.current = user.id
    void registerForPush()
  }, [user])
  return null
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    Cairo_400Regular,
    Cairo_600SemiBold,
    Cairo_700Bold,
  })
  const [fontTimeout, setFontTimeout] = useState(false)

  // When the runtime API override is enabled (test builds), load any saved
  // override before rendering children so the first request already points at
  // the right host. Store builds skip this entirely (API_OVERRIDE_ENABLED=false).
  const [apiReady, setApiReady] = useState(!API_OVERRIDE_ENABLED)
  useEffect(() => {
    if (!API_OVERRIDE_ENABLED) return
    let cancelled = false
    void loadApiOverride().finally(() => {
      if (!cancelled) setApiReady(true)
    })
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    const t = setTimeout(() => setFontTimeout(true), 3000)
    return () => clearTimeout(t)
  }, [])

  const fontsReady = fontsLoaded || !!fontError || fontTimeout

  if (!fontsReady || !apiReady) return null
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <LocaleProvider>
          <AuthProvider>
            <ContextProvider>
              <ThemedStatusBar />
              <PushRegistrar />
              <AppLockGate>
                <Stack>
                  {/* `/` is only an auth-aware redirect — no header over it. */}
                  <Stack.Screen name="index" options={{ headerShown: false }} />
                  <Stack.Screen name="welcome" options={{ title: "AMANAK أمانك" }} />
                  <Stack.Screen name="login" options={{ title: "Sign in" }} />
                  <Stack.Screen name="register" options={{ title: "Register" }} />
                  <Stack.Screen name="upgrade" options={{ title: "Upgrade" }} />
                  <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
                  {/* Legacy `/vault` deep link → `/2fa` (P17.6b rename). */}
                  <Stack.Screen name="vault" options={{ headerShown: false }} />
                </Stack>
              </AppLockGate>
            </ContextProvider>
          </AuthProvider>
        </LocaleProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  )
}
