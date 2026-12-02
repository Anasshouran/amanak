import { beforeEach, describe, expect, it, vi } from "vitest"

const secure = new Map<string, string>()

describe("offlineCache", () => {
  beforeEach(() => {
    secure.clear()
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
  })

  it("returns null when nothing has been cached", async () => {
    const { readCached } = await import("../offlineCache")
    expect(await readCached("passwordProfile", 42)).toBeNull()
  })

  it("round-trips a profile JSON object", async () => {
    const { readCached, writeCached } = await import("../offlineCache")
    const profile = { id: 1, kdf_salt: "c2FsdA==", kdf_iterations: 310000 }
    await writeCached("passwordProfile", 42, profile)
    expect(await readCached("passwordProfile", 42)).toEqual(profile)
  })

  it("chunks large encrypted entry lists so Android's 2 KB limit is respected", async () => {
    const { readCached, writeCached } = await import("../offlineCache")
    const entries = Array.from({ length: 100 }, (_, i) => ({
      id: i,
      label: `Entry ${i}`,
      ciphertext: "A".repeat(180),
      iv: "B".repeat(16),
    }))
    await writeCached("passwordEntries", 7, entries)
    expect([...secure.values()].every((v) => v.length <= 1400)).toBe(true)
    expect(await readCached("passwordEntries", 7)).toEqual(entries)
  })

  it("clears only the requested kind, then clears all kinds for a user", async () => {
    const { clearCached, clearCachedUser, readCached, writeCached } = await import("../offlineCache")
    await writeCached("passwordProfile", 9, { id: 1 })
    await writeCached("twofaProfile", 9, { id: 2 })
    await clearCached("passwordProfile", 9)
    expect(await readCached("passwordProfile", 9)).toBeNull()
    expect(await readCached("twofaProfile", 9)).toEqual({ id: 2 })
    await clearCachedUser(9)
    expect(await readCached("twofaProfile", 9)).toBeNull()
  })

  it("scopes cached data per user", async () => {
    const { readCached, writeCached } = await import("../offlineCache")
    await writeCached("passwordProfile", 1, { id: 1 })
    expect(await readCached("passwordProfile", 2)).toBeNull()
  })
})
