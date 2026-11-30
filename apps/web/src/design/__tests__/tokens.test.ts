import { describe, expect, it } from "vitest"
import { tokens } from "../tokens"

describe("tokens — unified dark identity", () => {
  it("uses the shared primary blue", () => {
    expect(tokens.color.brand[600]).toBe("#1d4ed8")
    expect(tokens.color.brand[700]).toBe("#1e40af")
    expect(tokens.color.brand.gradient).toContain("#1d4ed8")
  })

  it("defines the navy scale shared with the mobile app", () => {
    expect(tokens.color.navy[900]).toBe("#0b1e3a")
    expect(tokens.color.navy[950]).toBe("#06132a")
  })

  it("keeps burnt orange solely in the high-severity semantic", () => {
    expect(tokens.color.severity.high.light).toBe("#ea580c")
    // Brand must not carry the old orange values.
    expect(JSON.stringify(tokens.color.brand)).not.toContain("ea580c")
    expect(JSON.stringify(tokens.color.brand)).not.toContain("f97316")
  })

  it("exposes the mobile success green and refined semantic colours", () => {
    expect(tokens.color.success.light).toBe("#2ecc71")
    expect(tokens.color.success.dark).toBe("#2ecc71")
    expect(tokens.color.warning.light).toBe("#f5b642")
    expect(tokens.color.danger.light).toBe("#dc2626")
    expect(tokens.color.info.light).toBe("#1d4ed8")
  })

  it("aligns the focus ring with the brand blue", () => {
    expect(tokens.color.focus.light).toBe("#1d4ed8")
    expect(tokens.color.focus.dark).toBe("#6ea8ff")
    expect(tokens.ring).toContain("29,78,216")
  })
})
