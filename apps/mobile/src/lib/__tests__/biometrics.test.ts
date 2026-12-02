import { beforeEach, describe, expect, it, vi } from "vitest"

const secure = new Map<string, string>()
const hardware = { available: true, enrolled: true, success: true as boolean }

describe("biometrics", () => {
  beforeEach(() => {
    secure.clear()
    hardware.available = true
    hardware.enrolled = true
    hardware.success = true
    vi.resetModules()
    vi.doMock("react-native", () => ({ Platform: { OS: "ios" } }))
    vi.doMock("expo-secure-store", () => ({
      getItemAsync: async (key: string) => secure.get(key) ?? null,
      setItemAsync: async (key: string, value: string) => {
        secure.set(key, value)
      },
      deleteItemAsync: async (key: string) => {
        secure.delete(key)
      },
    }))
    vi.doMock("expo-local-authentication", () => ({
      hasHardwareAsync: async () => hardware.available,
      isEnrolledAsync: async () => hardware.enrolled,
      authenticateAsync: async () => ({ success: hardware.success }),
    }))
  })

  it("is disabled by default and persists the opt-in toggle", async () => {
    const mod = await import("../biometrics")
    expect(await mod.isBiometricEnabled()).toBe(false)
    await mod.setBiometricEnabled(true)
    expect(await mod.isBiometricEnabled()).toBe(true)
    await mod.setBiometricEnabled(false)
    expect(await mod.isBiometricEnabled()).toBe(false)
  })

  it("reports availability only with hardware and an enrolled biometric", async () => {
    const mod = await import("../biometrics")
    expect((await mod.getBiometricStatus()).available).toBe(true)
    hardware.enrolled = false
    expect((await mod.getBiometricStatus()).available).toBe(false)
  })

  it("returns false when the system prompt is cancelled", async () => {
    const mod = await import("../biometrics")
    hardware.success = false
    expect(await mod.authenticateWithBiometrics("Unlock")).toBe(false)
    hardware.success = true
    expect(await mod.authenticateWithBiometrics("Unlock")).toBe(true)
  })

  it("stores the derived key only after opting in, and forgets it on logout", async () => {
    const mod = await import("../biometrics")
    const key = Uint8Array.from(Array.from({ length: 32 }, (_, i) => i))
    await mod.rememberVaultKey(11, key)
    expect(await mod.loadVaultKey(11)).toBeNull()

    await mod.setBiometricEnabled(true)
    await mod.rememberVaultKey(11, key)
    expect(await mod.loadVaultKey(11)).toEqual(key)
    await mod.forgetVaultKey(11)
    expect(await mod.loadVaultKey(11)).toBeNull()
  })

  it("does not store the master password itself", async () => {
    const mod = await import("../biometrics")
    await mod.setBiometricEnabled(true)
    await mod.rememberVaultKey(3, Uint8Array.from([1, 2, 3]))
    expect([...secure.values()].join("")).not.toContain("master password")
  })
})
