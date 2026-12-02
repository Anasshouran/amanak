/**
 * Offline cache for the server-blind vault screens.
 *
 * Only data the client already holds is cached: vault profiles (KDF salt +
 * verification blob) and encrypted entries (ciphertext + IV). The derived key
 * and the master password are **never** written here — see `./biometrics` for
 * the separate, opt-in keystore-backed key used by biometric unlock.
 *
 * Android's SecureStore has a ~2 KB limit per value, so lists are chunked into
 * small ASCII parts with a small manifest. Web uses localStorage but takes the
 * same path, keeping one code path for all platforms.
 */

import { Platform } from "react-native"

export type CacheKind =
  | "passwordProfile"
  | "passwordEntries"
  | "twofaProfile"
  | "twofaEntries"

type StoreLike = {
  getItemAsync(key: string): Promise<string | null>
  setItemAsync(key: string, value: string): Promise<void>
  deleteItemAsync(key: string): Promise<void>
}

const CHUNK_SIZE = 1400
const memory = new Map<string, string>()
let storePromise: Promise<StoreLike | null> | null = null

function webStore(): StoreLike | null {
  if (Platform.OS !== "web" || typeof window === "undefined") return null
  return {
    async getItemAsync(key) {
      return window.localStorage.getItem(key)
    },
    async setItemAsync(key, value) {
      window.localStorage.setItem(key, value)
    },
    async deleteItemAsync(key) {
      window.localStorage.removeItem(key)
    },
  }
}

function store(): Promise<StoreLike | null> {
  const web = webStore()
  if (web) return Promise.resolve(web)
  if (!storePromise) {
    storePromise = import("expo-secure-store")
      .then((mod) => mod as StoreLike)
      .catch(() => null)
  }
  return storePromise
}

async function getValue(key: string): Promise<string | null> {
  const s = await store()
  if (!s) return memory.get(key) ?? null
  try {
    const value = await s.getItemAsync(key)
    return value ?? memory.get(key) ?? null
  } catch {
    return memory.get(key) ?? null
  }
}

async function setValue(key: string, value: string): Promise<void> {
  memory.set(key, value)
  const s = await store()
  if (!s) return
  try {
    await s.setItemAsync(key, value)
  } catch {
    /* full keystore / web storage disabled — memory still serves this session */
  }
}

async function removeValue(key: string): Promise<void> {
  memory.delete(key)
  const s = await store()
  if (!s) return
  try {
    await s.deleteItemAsync(key)
  } catch {
    /* ignore */
  }
}

function keyFor(kind: CacheKind, userId: number): string {
  return `amanak.offline.${kind}.${userId}`
}

/** Read a cached value. Returns null when nothing usable was cached. */
export async function readCached<T>(kind: CacheKind, userId: number): Promise<T | null> {
  if (!userId) return null
  const key = keyFor(kind, userId)
  try {
    const raw = await getValue(key)
    if (!raw) return null
    const parsed = JSON.parse(raw) as { __offlineCache?: number; parts?: number }
    // A small payload is stored as plain JSON. Only chunked values carry the
    // manifest marker, which also distinguishes them from ordinary objects.
    if (parsed?.__offlineCache !== 1) return parsed as T
    if (!Number.isInteger(parsed.parts) || (parsed.parts ?? 0) < 1) return null
    let json = ""
    for (let i = 0; i < (parsed.parts ?? 0); i += 1) {
      const part = await getValue(`${key}.${i}`)
      if (part === null) return null
      json += part
    }
    return JSON.parse(json) as T
  } catch {
    return null
  }
}

/** Cache a value; lists are split so each SecureStore value stays small. */
export async function writeCached<T>(kind: CacheKind, userId: number, value: T): Promise<void> {
  if (!userId) return
  const key = keyFor(kind, userId)
  const json = JSON.stringify(value)
  const parts = Math.max(1, Math.ceil(json.length / CHUNK_SIZE))
  if (parts === 1) {
    await setValue(key, json)
    return
  }
  for (let i = 0; i < parts; i += 1) {
    await setValue(`${key}.${i}`, json.slice(i * CHUNK_SIZE, (i + 1) * CHUNK_SIZE))
  }
  await setValue(key, JSON.stringify({ __offlineCache: 1, parts, version: 1 }))
  // A previous, smaller value may have left trailing chunks behind.
  for (let i = parts; i < parts + 32; i += 1) await removeValue(`${key}.${i}`)
}

/** Remove one cached kind for a user (used when the server says it is gone). */
export async function clearCached(kind: CacheKind, userId: number): Promise<void> {
  if (!userId) return
  const key = keyFor(kind, userId)
  try {
    const raw = await getValue(key)
    if (raw?.startsWith("{")) {
      const manifest = JSON.parse(raw) as { parts?: number }
      for (let i = 0; i < (manifest.parts ?? 0); i += 1) await removeValue(`${key}.${i}`)
    }
  } catch {
    /* ignore malformed manifests */
  }
  await removeValue(key)
}

/** Clear every offline vault cache for a user (logout / vault deletion). */
export async function clearCachedUser(userId: number): Promise<void> {
  const kinds: CacheKind[] = ["passwordProfile", "passwordEntries", "twofaProfile", "twofaEntries"]
  for (const kind of kinds) await clearCached(kind, userId)
}
