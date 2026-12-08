import { useEffect, useRef } from "react";
import { setHTMLCustomProp } from "@studio_b04/ds/utils";
import { useI18n } from "@/i18n";
import { Routes } from "@/router";
import { InternalLink } from "@/components";

import "./SubFooter.css";

export default function SubFooter() {
  const subFooterRef = useRef<HTMLElement>(null);
  const { t } = useI18n();

  useEffect(() => {
    setHTMLCustomProp(subFooterRef.current, "clientHeight", "--subfooter-height");
  }, [subFooterRef]);

  return (
    <aside id="sub-footer" ref={subFooterRef} className="sub-footer">
      StudioB04 | {t("common.copyright", { year: new Date().getFullYear() })} | <InternalLink href={Routes.Legal} label={t("pages.legal.link")} variant="neutral" />
    </aside>
  );
}
