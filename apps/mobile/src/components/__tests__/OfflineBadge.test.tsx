/** @vitest-environment jsdom */
import { beforeEach, describe, expect, it, vi } from "vitest"
import { renderWithProviders } from "../../test/render"
import { OfflineBadge } from "../OfflineBadge"

const network = vi.hoisted(() => ({
  state: { isConnected: true as boolean | null, isInternetReachable: true as boolean | null },
}))

vi.mock("expo-network", () => ({ useNetworkState: () => network.state }))

beforeEach(() => {
  window.localStorage.setItem("amanak.locale", "en")
})

describe("OfflineBadge", () => {
  it("shows an alert when connectivity is lost", () => {
    network.state.isConnected = false
    network.state.isInternetReachable = false
    const rendered = renderWithProviders(<OfflineBadge />)
    expect(rendered.text()).toContain("Offline — local data")
    expect(rendered.container.querySelector('[role="alert"]')).not.toBeNull()
    rendered.unmount()
  })

  it("stays hidden while online", () => {
    network.state.isConnected = true
    network.state.isInternetReachable = true
    const rendered = renderWithProviders(<OfflineBadge />)
    expect(rendered.text()).toBe("")
    rendered.unmount()
  })
})
