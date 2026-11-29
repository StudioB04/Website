import { Breadcrumb as DSBreadcrumb } from "@studio_b04/ds/uikit";
import type { ComponentProps, MouseEvent } from "react";
import { useHref, useLocation, useNavigate } from "react-router";
import { useI18n } from "@/i18n";
import { findPage, getBreadcrumbTrail } from "@/router";

export type BreadcrumbProps = Omit<ComponentProps<typeof DSBreadcrumb>, "items" | "currentPageLabel">;

export default function Breadcrumb({ onClick, ...restProps }: BreadcrumbProps) {
  const { locale, t } = useI18n();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const root = useHref("/");
  const pageId = findPage(pathname)?.pageId;
  const trail = pageId ? getBreadcrumbTrail(pageId, locale) : null;

  if (!trail) return null;

  const prefix = root.replace(/\/$/, "");
  const destinations = new Map<string, string>();
  const items = trail.items.map(({ label, to }) => {
    if (to === undefined) return { label };

    const href = `${prefix}${to}`;
    destinations.set(href, to);
    return { label, href };
  });

  function handleClick(event: MouseEvent<HTMLElement>) {
    onClick?.(event);
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.altKey || event.ctrlKey || event.shiftKey) return;

    const href = (event.target as Element).closest("a")?.getAttribute("href");
    const to = href ? destinations.get(href) : undefined;
    if (to === undefined) return;

    event.preventDefault();
    navigate(to);
  }

  return (
    <DSBreadcrumb aria-label={t("common.breadcrumb.title")} {...restProps} items={items} currentPageLabel={trail.currentPageLabel} onClick={handleClick} />
  );
}
