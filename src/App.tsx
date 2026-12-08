import { useCallback, useState } from "react";
import { PageDataProvider, type PageData } from "@/pageData";
import { I18nProvider, type Locale } from "@/i18n";
import { resolveLocale, saveLocale } from "@/i18n/preference";
import { Router } from "@/router";
import { StudioB04Provider } from "@studio_b04/ds";

import "@/styles/global.css";

export default function App({ pageData }: { pageData?: PageData }) {
  /** The language of the server (it read the cookie and the browser's language), then the visitor's choice. Without server (dev server): the cookie. */
  const [locale, setLocale] = useState<Locale>(() => pageData?.locale ?? resolveLocale({ cookie: globalThis.document?.cookie }));

  const chooseLocale = useCallback((chosen: Locale) => {
    saveLocale(chosen);
    setLocale(chosen);
  }, []);

  return (
    <PageDataProvider data={pageData}>
      <I18nProvider locale={locale} onLocaleChange={chooseLocale}>
        <StudioB04Provider>
          <Router />
        </StudioB04Provider>
      </I18nProvider>
    </PageDataProvider>
  );
}
