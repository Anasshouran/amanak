import { render } from "@testing-library/react"
import type { ReactNode } from "react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { ThemeProvider } from "../../ThemeProvider"
import { Nav } from "../Nav"

const router = vi.hoisted(() => ({ path: "/dashboard" }))

vi.mock("react-router-dom", () => ({
  useLocation: () => ({ pathname: router.path }),
  useNavigate: () => vi.fn(),
  Link: ({ to, children, ...rest }: { to: string; children: ReactNode }) => (
    <a href={to} {...rest}>{children}</a>
  ),
  NavLink: ({
    to, children, className, end, onClick, ...rest
  }: { to: string; children: ReactNode; className?: (s: { isActive: boolean }) => string; end?: boolean; onClick?: () => void; [key: string]: unknown }) => {
    const isActive = end ? router.path === to : router.path === to || router.path.startsWith(`${to}/`)
    return <a href={to} onClick={onClick} aria-current={isActive ? "page" : undefined} className={typeof className === "function" ? className({ isActive }) : className} {...rest}>{children}</a>
  },
}))

function renderNav(props: Partial<Parameters<typeof Nav>[0]> = {}) {
  return render(<ThemeProvider><Nav {...props} /></ThemeProvider>)
}

beforeEach(() => {
  window.localStorage.clear()
  window.localStorage.setItem("amanak.locale", "en")
  router.path = "/dashboard"
})

describe("Nav — org RBAC visibility", () => {
  it("employee sees employee portal and personal links, not admin org links", () => {
    const { container } = renderNav({ inOrgContext: true, orgRole: "employee" })
    expect(container.querySelector('a[href="/org/employee-dashboard"]')).toBeTruthy()
    expect(container.querySelector('a[href="/dashboard"]')).toBeTruthy() // personal
    expect(container.querySelector('a[href="/billing"]')).toBeTruthy() // personal billing
    expect(container.querySelector('a[href="/org"]')).toBeNull()
    expect(container.querySelector('a[href="/org/reports"]')).toBeNull()
    expect(container.querySelector('a[href="/org/settings"]')).toBeNull()
    expect(container.querySelector('a[href="/org/audit"]')).toBeNull()
  })

  it("analyst sees employee portal + audit log (view_audit) but not admin reports/settings", () => {
    const { container } = renderNav({ inOrgContext: true, orgRole: "analyst" })
    expect(container.querySelector('a[href="/org/employee-dashboard"]')).toBeTruthy()
    expect(container.querySelector('a[href="/org/audit"]')).toBeTruthy()
    expect(container.querySelector('a[href="/org"]')).toBeNull()
    expect(container.querySelector('a[href="/org/reports"]')).toBeNull()
    expect(container.querySelector('a[href="/org/settings"]')).toBeNull()
  })

  it("auditor sees dashboard + employee portal + audit but not reports/settings", () => {
    const { container } = renderNav({ inOrgContext: true, orgRole: "auditor" })
    expect(container.querySelector('a[href="/org"]')).toBeTruthy()
    expect(container.querySelector('a[href="/org/employee-dashboard"]')).toBeTruthy()
    expect(container.querySelector('a[href="/org/audit"]')).toBeTruthy()
    expect(container.querySelector('a[href="/org/reports"]')).toBeNull()
    expect(container.querySelector('a[href="/org/settings"]')).toBeNull()
  })

  it("admin sees admin links and employee portal", () => {
    const { container } = renderNav({ inOrgContext: true, orgRole: "admin" })
    for (const path of ["/org", "/org/employee-dashboard", "/org/reports", "/org/settings", "/org/audit"]) {
      expect(container.querySelector(`a[href="${path}"]`)).toBeTruthy()
    }
  })

  it("owner sees admin links and employee portal", () => {
    const { container } = renderNav({ inOrgContext: true, orgRole: "owner" })
    for (const path of ["/org", "/org/employee-dashboard", "/org/reports", "/org/settings", "/org/audit"]) {
      expect(container.querySelector(`a[href="${path}"]`)).toBeTruthy()
    }
  })

  it("no org context hides org section but keeps personal links", () => {
    const { container } = renderNav({ inOrgContext: false, orgRole: null })
    expect(container.querySelector('a[href="/org/employee-dashboard"]')).toBeNull()
    expect(container.querySelector('a[href="/org"]')).toBeNull()
    expect(container.querySelector('a[href="/dashboard"]')).toBeTruthy()
  })
})
