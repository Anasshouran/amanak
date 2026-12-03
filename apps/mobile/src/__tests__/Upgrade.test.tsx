/** @vitest-environment jsdom */
import { beforeEach, describe, expect, it, vi } from "vitest"
import { act } from "react-dom/test-utils"

vi.mock("expo-web-browser", () => ({
  openBrowserAsync: vi.fn().mockResolvedValue({ type: "dismiss" }),
}))

vi.mock("../lib/api", () => ({
  api: {
    getPlans: vi.fn(),
    getSubscription: vi.fn(),
    createBillingPayment: vi.fn(),
  },
}))

import { render } from "../test/render"
import Upgrade from "../../src/app/upgrade"

async function flush() {
  await act(async () => {
    await Promise.resolve()
    await Promise.resolve()
    await Promise.resolve()
  })
}

function clickByText(container: HTMLElement, needle: string) {
  const nodes = Array.from(container.querySelectorAll('[role="button"]'))
  const target = nodes.find((n) => (n.textContent ?? "").includes(needle))
  if (!target) throw new Error(`no button containing ${needle}`)
  act(() => {
    ;(target as HTMLElement).click()
  })
}

const plans = [
  {
    id: "free",
    name_en: "Free",
    name_ar: "مجاني",
    price_monthly: 0,
    price_yearly: 0,
    currency: "USD",
    limits: {},
    is_active: true,
    is_available: true,
    price_note: "",
  },
  {
    id: "pro",
    name_en: "Pro",
    name_ar: "احترافي",
    price_monthly: 5,
    price_yearly: 50,
    currency: "USD",
    limits: {},
    is_active: true,
    is_available: true,
    price_note: "",
  },
  {
    id: "enterprise",
    name_en: "Enterprise",
    name_ar: "المؤسسات",
    price_monthly: null,
    price_yearly: null,
    currency: "USD",
    limits: {},
    is_active: true,
    is_available: false,
    price_note: "Contact sales",
  },
]

const freeSub = {
  id: 1,
  plan: plans[0],
  status: "active",
  period: "monthly",
  current_period_start: "2026-12-01T00:00:00Z",
  current_period_end: "2027-01-01T00:00:00Z",
  cancel_at_period_end: false,
  provider: "manual",
}

describe("Upgrade screen", () => {
  beforeEach(async () => {
    vi.clearAllMocks()
    const { api } = await import("../lib/api")
    ;(api.getPlans as any).mockResolvedValue(plans)
    ;(api.getSubscription as any).mockResolvedValue(freeSub)
    ;(api.createBillingPayment as any).mockResolvedValue({
      id: 10,
      status: "pending",
      plan_id: "pro",
      period: "monthly",
      amount: "5000",
      currency: "SDG",
      client_reference_id: "amanak-1-abc",
      payment_url: "https://checkout.yallapaysudan.com/pay/abc",
    })
  })

  it("renders available plans and hides unavailable ones", async () => {
    const rendered = render(<Upgrade />)
    await flush()
    expect(rendered.text()).toContain("Pro")
    expect(rendered.text()).not.toContain("Enterprise")
    rendered.unmount()
  })

  it("creates a payment and opens the checkout URL", async () => {
    const rendered = render(<Upgrade />)
    await flush()
    clickByText(rendered.container, "Subscribe")
    await flush()

    const { api } = await import("../lib/api")
    const browser = await import("expo-web-browser")
    expect(api.createBillingPayment).toHaveBeenCalledWith({
      plan_id: "pro",
      period: "monthly",
    })
    expect(browser.openBrowserAsync).toHaveBeenCalledWith(
      "https://checkout.yallapaysudan.com/pay/abc",
    )
    // Subscription is re-read from the server after checkout, never inferred
    // from the redirect itself.
    expect((api.getSubscription as any).mock.calls.length).toBeGreaterThan(1)
    rendered.unmount()
  })

  it("switches to the yearly period before creating the payment", async () => {
    const rendered = render(<Upgrade />)
    await flush()
    clickByText(rendered.container, "Yearly")
    await flush()
    clickByText(rendered.container, "Subscribe")
    await flush()

    const { api } = await import("../lib/api")
    expect(api.createBillingPayment).toHaveBeenCalledWith({
      plan_id: "pro",
      period: "yearly",
    })
    rendered.unmount()
  })

  it("shows an error when the gateway is not configured", async () => {
    const { api } = await import("../lib/api")
    ;(api.createBillingPayment as any).mockRejectedValue({
      code: "payment_disabled",
      message: "Payments are disabled",
    })
    const rendered = render(<Upgrade />)
    await flush()
    clickByText(rendered.container, "Subscribe")
    await flush()
    expect(rendered.text()).toContain("Payments are disabled")
    rendered.unmount()
  })
})
