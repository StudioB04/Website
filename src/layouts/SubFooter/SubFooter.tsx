import { useEffect, useRef } from "react";
import { setHTMLCustomProp } from "@studio_b04/ds/utils";
import { useI18n } from "@/i18n";

import "./SubFooter.css";

export default function SubFooter() {
  const subFooterRef = useRef<HTMLElement>(null);
  const { t } = useI18n();

  useEffect(() => {
    setHTMLCustomProp(subFooterRef.current, "clientHeight", "--subfooter-height");
  }, [subFooterRef]);

  return (
    <footer id="sub-footer" ref={subFooterRef} className="sub-footer" role="complementary">
      StudioB04 | {t("common.copyright", { year: new Date().getFullYear() })}
    </footer>
  );
}
