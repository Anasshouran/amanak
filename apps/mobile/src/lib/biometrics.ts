/**
 * Opt-in biometric unlock for the app and the vault.
 *
 * Two separate things live here:
 *
 * 1. `isBiometricEnabled` — a user preference, stored as a normal preference.
 * 2. The vault's *derived key* — stored in the device keystore ONLY after the
 *    user has enabled biometrics and has successfully entered the master
 *    password once. The master password itself is never persisted, and the key
 *    is erased on logout / vault deletion / disabling the feature.
 *
 * A failed biometric prompt always leaves the master-password path available.
 */

import { Platform } from "react-native"
import { b64Decode, b64Encode } from "./vault/bytes"
import { loadStore, writeStore } from "../design/storage"

const ENABLED_KEY = "amanak.biometric.enabled"
const KEY_PREFIX = "amanak.biometric.vaultKey."

type StoreLike = {
  getItemAsync(key: string): Promise<string | null>
  setItemAsync(key: string, value: string): Promise<void>
  deleteItemAsync(key: string): Promise<void>
}

const memory = new Map<string, string>()
let storePromise: Promise<StoreLike | null> | null = null

function store(): Promise<StoreLike | null> {
  if (Platform.OS === "web") {
    if (typeof window === "undefined") return Promise.resolve(null)
    return Promise.resolve({
      async getItemAsync(key) {
        return window.localStorage.getItem(key)
      },
      async setItemAsync(key, value) {
        window.localStorage.setItem(key, value)
      },
      async deleteItemAsync(key) {
        window.localStorage.removeItem(key)
      },
    })
  }
  if (!storePromise) {
    storePromise = import("expo-secure-store")
      .then((mod) => mod as StoreLike)
      .catch(() => null)
  }
  return storePromise
}

async function secureGet(key: string): Promise<string | null> {
  const s = await store()
  if (!s) return memory.get(key) ?? null
  try {
    return (await s.getItemAsync(key)) ?? memory.get(key) ?? null
  } catch {
    return memory.get(key) ?? null
  }
}

async function secureSet(key: string, value: string): Promise<void> {
  memory.set(key, value)
  const s = await store()
  if (!s) return
  try {
    await s.setItemAsync(key, value)
  } catch {
    /* keystore full/unavailable — memory keeps this session working */
  }
}

async function secureDelete(key: string): Promise<void> {
  memory.delete(key)
  const s = await store()
  if (!s) return
  try {
    await s.deleteItemAsync(key)
  } catch {
    /* ignore */
  }
}

export async function isBiometricEnabled(): Promise<boolean> {
  return (await loadStore(ENABLED_KEY)) === "true"
}

export async function setBiometricEnabled(enabled: boolean): Promise<void> {
  await writeStore(ENABLED_KEY, enabled ? "true" : "false")
}

export type BiometricStatus = {
  available: boolean
  hardware: boolean
  enrolled: boolean
}

/** True when this device can actually perform a biometric prompt. */
export async function getBiometricStatus(): Promise<BiometricStatus> {
  if (Platform.OS === "web") return { available: false, hardware: false, enrolled: false }
  try {
    const LocalAuth = await import("expo-local-authentication")
    const hardware = await LocalAuth.hasHardwareAsync()
    const enrolled = await LocalAuth.isEnrolledAsync()
    return { available: hardware && enrolled, hardware, enrolled }
  } catch {
    return { available: false, hardware: false, enrolled: false }
  }
}

/**
 * Show the system Face ID / fingerprint prompt.
 * Returns false on cancellation, lockout, missing hardware or any error.
 */
export async function authenticateWithBiometrics(
  promptMessage: string,
  description?: string,
): Promise<boolean> {
  if (Platform.OS === "web") return false
  try {
    const LocalAuth = await import("expo-local-authentication")
    const result = await LocalAuth.authenticateAsync({
      promptMessage,
      ...(description ? { description } : {}),
      cancelLabel: "Cancel",
      disableDeviceFallback: true,
    })
    return result.success === true
  } catch {
    return false
  }
}

/** Persist a freshly derived vault key (only when the toggle is on). */
export async function rememberVaultKey(userId: number, key: Uint8Array): Promise<void> {
  if (!userId || !(await isBiometricEnabled())) return
  await secureSet(`${KEY_PREFIX}${userId}`, b64Encode(key))
}

/** Read the keystore-backed key after a successful biometric prompt. */
export async function loadVaultKey(userId: number): Promise<Uint8Array | null> {
  if (!userId) return null
  const value = await secureGet(`${KEY_PREFIX}${userId}`)
  if (!value) return null
  try {
    return b64Decode(value)
  } catch {
    return null
  }
}

export async function forgetVaultKey(userId: number): Promise<void> {
  if (!userId) return
  await secureDelete(`${KEY_PREFIX}${userId}`)
}
