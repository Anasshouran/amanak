import * as Notifications from "expo-notifications"
import * as Device from "expo-device"
import { Platform } from "react-native"
import { api } from "./api"

const CHANNEL_ID = "default"

/**
 * Foreground notifications must be handled explicitly on both platforms; the
 * native notification is only displayed when `shouldShowAlert` is true.
 */
export function configureNotificationHandler(): void {
  try {
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowAlert: true,
        shouldPlaySound: true,
        shouldSetBadge: true,
      }),
    })
  } catch {
    /* notification module unavailable */
  }
}

/** Android 8+ will not display notifications without a channel. */
export function configureAndroidChannel(): void {
  if (Platform.OS !== "android") return
  try {
    const importance = (Notifications as unknown as { AndroidImportance?: { HIGH: number } })
      .AndroidImportance?.HIGH ?? 4
    void Notifications.setNotificationChannelAsync(CHANNEL_ID, {
      name: "Security alerts",
      description: "Breaches, risky links and account activity",
      importance,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: "#1D4ED8",
      sound: "default",
    })
  } catch {
    /* channel setup is best-effort */
  }
}

/**
 * Ask for notification permission once and register the Expo push token with
 * the backend. The backend already owns token storage and the Expo Push API
 * sender (`apps/notifications/push.py`).
 */
export async function registerForPush(): Promise<string | null> {
  if (Platform.OS === "web") return null
  if (!Device.isDevice) return null

  try {
    configureNotificationHandler()
    configureAndroidChannel()

    const { status: existing } = await Notifications.getPermissionsAsync()
    let status = existing
    if (status !== "granted") {
      const { status: requested } = await Notifications.requestPermissionsAsync()
      status = requested
    }
    if (status !== "granted") return null

    // EAS projects provide a projectId in the generated config. Standalone
    // builds without one still call the legacy overload.
    let projectId: string | undefined
    try {
      const Constants = await import("expo-constants")
      const raw = (Constants as unknown as {
        expoConfig?: { extra?: { eas?: { projectId?: unknown } } }
      }).expoConfig?.extra?.eas?.projectId
      if (typeof raw === "string" && raw) projectId = raw
    } catch {
      /* expo-constants unavailable */
    }

    const tokenData = projectId
      ? await Notifications.getExpoPushTokenAsync({ projectId })
      : await Notifications.getExpoPushTokenAsync()
    const token = tokenData.data
    if (!token) return null

    let deviceId: string | undefined
    try {
      const deviceInfo = Device as unknown as Record<string, unknown>
      const raw = deviceInfo.osInternalBuildId ?? deviceInfo.modelId
      if (typeof raw === "string") deviceId = raw.slice(0, 64)
    } catch {
      /* optional device identifiers are not available in every environment */
    }

    await api.registerPushToken(
      deviceId ? { token, platform: Platform.OS, device_id: deviceId } : { token, platform: Platform.OS },
    )
    return token
  } catch {
    return null
  }
}

/** Deep-link a notification tap to the relevant screen; returns a cleanup fn. */
export function setupNotificationTapHandler(navigate: (path: string) => void): () => void {
  try {
    const subscription = Notifications.addNotificationResponseReceivedListener((response: any) => {
      const data = (response?.notification?.request?.content?.data ?? {}) as Record<string, any>
      const type = typeof data.type === "string" ? data.type : ""
      if (type === "breach") navigate("/breach")
      else if (type === "family") navigate("/family")
      else if (type === "session" || type === "login") navigate("/devices")
      else if (type === "vault" || type === "2fa") navigate("/passwords")
      else if (type === "scan") navigate("/scanner")
      else navigate("/notifications")
    })
    return () => {
      try {
        subscription.remove()
      } catch {
        /* ignore */
      }
    }
  } catch {
    return () => undefined
  }
}
