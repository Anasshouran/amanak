import { describe, it, expect, vi, beforeEach } from "vitest"
import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import type { ReactNode } from "react"
import { OrgReports } from "../OrgReports"

const state = vi.hoisted(() => ({
  contextId: "org-1" as string | null,
  listOrgReports: vi.fn(),
  generateOrgReport: vi.fn(),
}))

vi.mock("react-router-dom", () => ({
  Navigate: ({ to }: { to: string }) => <div data-testid="navigate">{to}</div>,
}))

vi.mock("../../lib/api", () => ({
  api: {
    listOrgReports: state.listOrgReports,
    generateOrgReport: state.generateOrgReport,
  },
}))

vi.mock("../../state/ContextProvider", () => ({
  useContext_: () => ({
    contextId: state.contextId,
    organizations: [{ id: "org-1", name: "Acme", role: "owner" }],
  }),
}))

vi.mock("../../design/i18n", () => ({
  useT: () => (key: string) => key,
}))

vi.mock("../../design/components", () => ({
  Button: ({ children, onClick, disabled }: { children?: ReactNode; onClick?: () => void; disabled?: boolean }) => (
    <button onClick={onClick} disabled={disabled}>
      {children}
    </button>
  ),
  Card: ({ title, children }: { title?: ReactNode; children?: ReactNode }) => (
    <section>
      <h2>{title}</h2>
      {children}
    </section>
  ),
  ErrorState: ({ title, message }: { title?: ReactNode; message?: ReactNode }) => (
    <div role="alert">
      {title}
      {message}
    </div>
  ),
  Skeleton: () => <div data-testid="skeleton" />,
}))

describe("OrgReports", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    state.contextId = "org-1"
    state.listOrgReports.mockResolvedValue({
      count: 1,
      results: [
        {
          id: 7,
          report_type: "security_posture",
          period_start: null,
          period_end: null,
          generated_at: "2026-12-06T10:00:00Z",
          file_name: "report-7.pdf",
          summary: { score: 72, open_incidents_count: 3 },
        },
      ],
    })
    state.generateOrgReport.mockResolvedValue({ id: 8 })
  })

  it("renders the report list and generates a new PDF report", async () => {
    render(<OrgReports />)

    await waitFor(() => expect(screen.getByText("Download PDF")).toBeTruthy())
    expect(screen.getAllByText("Security Posture").length).toBeGreaterThan(0)
    expect(screen.getByText("Score 72 · 3 open incidents")).toBeTruthy()

    fireEvent.click(screen.getByRole("button", { name: "Generate PDF report" }))

    await waitFor(() =>
      expect(state.generateOrgReport).toHaveBeenCalledWith("org-1", {
        type: "security_posture",
      }),
    )
  })
})
