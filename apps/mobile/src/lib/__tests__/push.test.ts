/** @vitest-environment jsdom */
import { beforeEach, describe, expect, it, vi } from "vitest"

// Web case: Platform.OS === "web" → returns null without touching notifications
describe("registerForPush (web)", () => {
  beforeEach(() => {
    vi.resetModules()
  })

  it("returns null on web", async () => {
    vi.doMock("react-native", () => ({ Platform: { OS: "web" } }))
    vi.doMock("expo-notifications", () => ({}))
    vi.doMock("expo-device", () => ({ isDevice: true }))
    vi.doMock("../api", () => ({ api: { registerPushToken: vi.fn() } }))

    const { registerForPush } = await import("../push")
    const result = await registerForPush()
    expect(result).toBeNull()
  })
})

// Native case: mocked native modules → returns a token
describe("registerForPush (native)", () => {
  beforeEach(() => {
    vi.resetModules()
  })

  it("registers and returns the token on a device", async () => {
    const registerPushToken = vi.fn(async () => ({ id: 1, token: "ExpoPushToken[test]" }))
    vi.doMock("react-native", () => ({ Platform: { OS: "ios" } }))
    vi.doMock("expo-notifications", () => ({
      getPermissionsAsync: vi.fn(async () => ({ status: "granted" })),
      requestPermissionsAsync: vi.fn(async () => ({ status: "granted" })),
      getExpoPushTokenAsync: vi.fn(async () => ({ data: "ExpoPushToken[test]" })),
      setNotificationHandler: vi.fn(),
      addNotificationResponseReceivedListener: vi.fn(),
    }))
    vi.doMock("expo-device", () => ({ isDevice: true }))
    vi.doMock("expo-constants", () => ({ expoConfig: { extra: { eas: { projectId: "test-project" } } } }))
    vi.doMock("../api", () => ({ api: { registerPushToken } }))

    const { registerForPush } = await import("../push")
    const result = await registerForPush()
    expect(result).toBe("ExpoPushToken[test]")
    expect(registerPushToken).toHaveBeenCalledWith({ token: "ExpoPushToken[test]", platform: "ios" })
  })
})

describe("push permissions and channels", () => {
  beforeEach(() => {
    vi.resetModules()
  })

  it("requests permission when it has not been granted yet", async () => {
    const requestPermissionsAsync = vi.fn(async () => ({ status: "granted" }))
    const registerPushToken = vi.fn(async () => ({ id: 1, token: "t" }))
    vi.doMock("react-native", () => ({ Platform: { OS: "ios" } }))
    vi.doMock("expo-device", () => ({ isDevice: true }))
    vi.doMock("expo-constants", () => ({ expoConfig: undefined }))
    vi.doMock("expo-notifications", () => ({
      getPermissionsAsync: vi.fn(async () => ({ status: "undetermined" })),
      requestPermissionsAsync,
      getExpoPushTokenAsync: vi.fn(async () => ({ data: "ExpoPushToken[test]" })),
      setNotificationHandler: vi.fn(),
      setNotificationChannelAsync: vi.fn(),
      addNotificationResponseReceivedListener: vi.fn(),
    }))
    vi.doMock("../api", () => ({ api: { registerPushToken } }))

    const { registerForPush } = await import("../push")
    expect(await registerForPush()).toBe("ExpoPushToken[test]")
    expect(requestPermissionsAsync).toHaveBeenCalledOnce()
  })

  it("never registers a token when the user denies permission", async () => {
    const registerPushToken = vi.fn(async () => ({ id: 1, token: "t" }))
    vi.doMock("react-native", () => ({ Platform: { OS: "android" } }))
    vi.doMock("expo-device", () => ({ isDevice: true }))
    vi.doMock("expo-constants", () => ({ expoConfig: undefined }))
    vi.doMock("expo-notifications", () => ({
      getPermissionsAsync: vi.fn(async () => ({ status: "denied" })),
      requestPermissionsAsync: vi.fn(async () => ({ status: "denied" })),
      getExpoPushTokenAsync: vi.fn(async () => ({ data: "ExpoPushToken[test]" })),
      setNotificationHandler: vi.fn(),
      setNotificationChannelAsync: vi.fn(),
      addNotificationResponseReceivedListener: vi.fn(),
      AndroidImportance: { HIGH: 4 },
    }))
    vi.doMock("../api", () => ({ api: { registerPushToken } }))

    const { registerForPush } = await import("../push")
    expect(await registerForPush()).toBeNull()
    expect(registerPushToken).not.toHaveBeenCalled()
  })

  it("creates the Android notification channel", async () => {
    const setNotificationChannelAsync = vi.fn(async () => undefined)
    vi.doMock("react-native", () => ({ Platform: { OS: "android" } }))
    vi.doMock("expo-device", () => ({ isDevice: true }))
    vi.doMock("expo-constants", () => ({ expoConfig: undefined }))
    vi.doMock("expo-notifications", () => ({
      getPermissionsAsync: vi.fn(async () => ({ status: "granted" })),
      requestPermissionsAsync: vi.fn(),
      getExpoPushTokenAsync: vi.fn(async () => ({ data: "ExpoPushToken[test]" })),
      setNotificationHandler: vi.fn(),
      setNotificationChannelAsync,
      addNotificationResponseReceivedListener: vi.fn(),
      AndroidImportance: { HIGH: 4 },
    }))
    vi.doMock("../api", () => ({ api: { registerPushToken: vi.fn() } }))

    const { registerForPush } = await import("../push")
    await registerForPush()
    expect(setNotificationChannelAsync).toHaveBeenCalledWith(
      "default",
      expect.objectContaining({ importance: 4, sound: "default" }),
    )
  })

  it("deep-links notification taps to valid screens", async () => {
    let listener: ((response: any) => void) | undefined
    const remove = vi.fn()
    vi.doMock("react-native", () => ({ Platform: { OS: "ios" } }))
    vi.doMock("expo-device", () => ({ isDevice: true }))
    vi.doMock("../api", () => ({ api: { registerPushToken: vi.fn() } }))
    vi.doMock("expo-notifications", () => ({
      addNotificationResponseReceivedListener: vi.fn((cb: (response: any) => void) => {
        listener = cb
        return { remove }
      }),
    }))
    const { setupNotificationTapHandler } = await import("../push")
    const navigate = vi.fn()
    const unsubscribe = setupNotificationTapHandler(navigate)
    const tap = (type: string) =>
      listener?.({ notification: { request: { content: { data: { type } } } } })
    tap("breach")
    tap("session")
    tap("scan")
    expect(navigate.mock.calls.map((call) => call[0])).toEqual(["/breach", "/devices", "/scanner"])
    unsubscribe()
    expect(remove).toHaveBeenCalledOnce()
  })
})
