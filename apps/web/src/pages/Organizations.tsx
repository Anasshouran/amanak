import { Link } from "react-router-dom"
import type { Organization } from "@amanak/shared-types"
import { api } from "../lib/api"
import { errorMessage, useAsync } from "../lib/useAsync"
import { useT } from "../design/i18n"
import { useContext_ } from "../state/ContextProvider"
import { Button } from "../design/components/Button"
import { Badge } from "../design/components/Badge"
import { EmptyState } from "../design/components/EmptyState"
import { ErrorState } from "../design/components/ErrorState"
import { Skeleton } from "../design/components/Skeleton"

/**
 * Organization directory. Unlike `/org` (the active-workspace dashboard),
 * this screen always renders — even in the personal context — so a user with
 * no organization sees a proper empty state instead of a blank page.
 */
export function Organizations() {
  const t = useT()
  const { contextId, switchContext } = useContext_()
  const orgs = useAsync<Organization[]>(() => api.listOrganizations(), [])

  const roleLabel = (role?: string) =>
    role ? t(`org.members.role.${role}`) : t("common.user")

  return (
    <div className="amk-page organizations-page">
      <div className="amk-page-head">
        <div>
          <h1>{t("org.list.title")}</h1>
          <p>{t("org.list.subtitle")}</p>
        </div>
      </div>

      <div className="amk-card amk-card--padded org-list-card">
        {orgs.loading && (
          <div className="org-list" aria-busy="true" aria-label={t("org.list.loading")}>
            {[0, 1, 2].map((i) => (
              <div className="org-list__item" key={i}>
                <div className="org-list__info">
                  <Skeleton width={180} height={18} />
                  <Skeleton width={120} height={12} />
                </div>
                <Skeleton width={96} height={36} radius={10} />
              </div>
            ))}
          </div>
        )}

        {!orgs.loading && !!orgs.error && (
          <ErrorState
            title={t("org.list.error")}
            message={errorMessage(orgs.error, t("common.error"))}
            onRetry={orgs.reload}
            retryLabel={t("actions.retry")}
          />
        )}

        {!orgs.loading && !orgs.error && (orgs.data?.length ?? 0) === 0 && (
          <EmptyState
            title={t("org.list.empty")}
            description={t("org.list.empty_hint")}
            action={
              <Link className="amk-btn amk-btn--secondary amk-btn--md" to="/invitations">
                {t("org.invitations.title")}
              </Link>
            }
          />
        )}

        {!orgs.loading && !orgs.error && (orgs.data?.length ?? 0) > 0 && (
          <ul className="org-list">
            {orgs.data!.map((org) => {
              const active = contextId === org.id
              return (
                <li className="org-list__item" key={org.id}>
                  <div className="org-list__info">
                    <span className="org-list__name">{org.name}</span>
                    <span className="org-list__meta">
                      <span dir="ltr">{org.slug}</span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {t("org.list.role")}: {roleLabel(org.role)}
                      </span>
                    </span>
                  </div>
                  <div className="org-list__actions">
                    {active && (
                      <Badge variant="success">{t("org.list.active")}</Badge>
                    )}
                    {active ? (
                      <Link
                        className="amk-btn amk-btn--secondary amk-btn--md"
                        to="/org"
                      >
                        {t("org.list.open")}
                      </Link>
                    ) : (
                      <Button size="md" onClick={() => switchContext(org.id)}>
                        {t("org.list.open")}
                      </Button>
                    )}
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </div>
  )
}
