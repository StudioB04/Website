import clsx from "clsx";
import { useRef, type ComponentRef } from "react";
import { useI18n } from "@/i18n";
import { Link, useLocation } from "react-router";
import { getPageKey, isCurrentPage, Routes } from "@/router";
import { useWindowSize } from "@studio_b04/ds/hooks";
import { Button, Dialog } from "@studio_b04/ds/uikit";
import { InternalLink } from "@/components";

import "./MainNavigation.css";

function MainNavigationInner({ variant = "mobile", onChange }: { variant?: "desktop" | "mobile"; onChange?: () => void }) {
  const { t } = useI18n();
  const { pathname } = useLocation();
  const { isMd } = useWindowSize();

  return (
    <nav className={clsx("main-navigation__inner", `main-navigation__inner--${variant}`)} role="navigation" aria-label={t("common.main-menu.title")}>
      <ul className="main-navigation__inner__list">
        {[Routes.Web, Routes.Print, Routes.Enseignes, Routes.Salons, Routes.Blog].map(page => (
          <li key={page} className="main-navigation__inner__list__item">
            <Link
              to={page}
              className="main-navigation__inner__list__item__link"
              aria-current={isCurrentPage(page, pathname) ? "page" : undefined}
              onClick={() => onChange?.()}>
              {t(`pages.${getPageKey(page)}.link`)}
            </Link>
          </li>
        ))}

        <li className="main-navigation__inner__list__item">
          <InternalLink
            as="button"
            className="main-navigation__inner__list__item__button"
            label={t("common.main-menu.cta")}
            iconStart="phone-call"
            shape="pill"
            variant="neutral"
            href={Routes.Contact}
            size={isMd ? "sm" : "lg"}
          />
        </li>
      </ul>
    </nav>
  );
}

export default function MainNavigation() {
  const dialogRef = useRef<ComponentRef<typeof Dialog>>(null);
  const { isLg } = useWindowSize();
  const { t } = useI18n();

  return (
    <div className="main-navigation">
      {isLg ? (
        <MainNavigationInner variant="desktop" />
      ) : (
        <>
          <Button
            label="Open main menu"
            popoverTarget="modal-main-navigation"
            iconOnly="menu"
            shape="pill"
            variant="neutral"
            size="sm"
            className="shadow-none!"
          />

          <Dialog
            ref={dialogRef}
            id="modal-main-navigation"
            title={t("common.main-menu.title")}
            position="end"
            size="lg"
            className="[&_.ds-dialog\_\_header]:opacity-0">
            <MainNavigationInner variant="mobile" onChange={() => dialogRef.current?.close()} />
          </Dialog>
        </>
      )}
    </div>
  );
}
