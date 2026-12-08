import { Breadcrumb as DSBreadcrumb } from "@studio_b04/ds/uikit";
import type { ComponentProps, MouseEvent } from "react";
import { useLocation, useNavigate } from "react-router";
import { useI18n } from "@/i18n";
import { findRoute } from "@/router";
import { getBreadcrumbTrail } from "./breadcrumbTrail";

export type BreadcrumbProps = Omit<ComponentProps<typeof DSBreadcrumb>, "items" | "currentPageLabel">;

export default function Breadcrumb({ onClick, ...restProps }: BreadcrumbProps) {
  const { locale, t } = useI18n();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const route = findRoute(pathname);
  const trail = route ? getBreadcrumbTrail(route, locale) : null;

  if (!trail) return null;

  const items = trail.items.map(({ label, to }) => ({ label, href: to }));

  function handleClick(event: MouseEvent<HTMLElement>) {
    onClick?.(event);
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.altKey || event.ctrlKey || event.shiftKey) return;

    const href = (event.target as Element).closest("a")?.getAttribute("href");
    if (!href) return;

    event.preventDefault();
    navigate(href);
  }

  return (
    <DSBreadcrumb aria-label={t("common.breadcrumb.title")} {...restProps} items={items} currentPageLabel={trail.currentPageLabel} onClick={handleClick} />
  );
}
