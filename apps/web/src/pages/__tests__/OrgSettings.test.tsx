import { describe, it, expect, vi, beforeEach } from "vitest"
import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import type { ReactNode } from "react"
import { OrgSettings } from "../OrgSettings"

const state = vi.hoisted(() => ({
  contextId: "org-1" as string | null,
  listLegalDocuments: vi.fn(),
  acceptLegalDocument: vi.fn(),
}))

vi.mock("react-router-dom", () => ({
  Navigate: ({ to }: { to: string }) => <div data-testid="navigate">{to}</div>,
}))

vi.mock("../../lib/api", () => ({
  api: {
    listLegalDocuments: state.listLegalDocuments,
    acceptLegalDocument: state.acceptLegalDocument,
  },
}))

vi.mock("../../state/ContextProvider", () => ({
  useContext_: () => ({ contextId: state.contextId }),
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

describe("OrgSettings", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    state.contextId = "org-1"
    state.listLegalDocuments.mockResolvedValue([
      {
        id: 5,
        title: "Terms of Service",
        doc_type: "tos",
        language: "en",
        content_markdown: "# Terms",
        version: "1.0",
        is_active: true,
        updated_at: "2026-12-01T09:00:00Z",
      },
    ])
    state.acceptLegalDocument.mockResolvedValue({ id: 1 })
  })

  it("lists legal documents and accepts one for the active organization", async () => {
    render(<OrgSettings />)

    await waitFor(() => expect(screen.getByText("Terms of Service")).toBeTruthy())
    expect(screen.getByText("Terms of Service (ToS)")).toBeTruthy()
    expect(screen.getByText("v1.0")).toBeTruthy()

    fireEvent.click(screen.getByRole("button", { name: "Accept" }))

    await waitFor(() =>
      expect(state.acceptLegalDocument).toHaveBeenCalledWith("org-1", 5),
    )
    await waitFor(() => expect(screen.getByText("Accepted ✓")).toBeTruthy())
  })
})
