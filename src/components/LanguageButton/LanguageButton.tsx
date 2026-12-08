import { useId } from "react";
import { Button } from "@studio_b04/ds/uikit";
import { localeNames, locales, useI18n } from "@/i18n";

/**
 * One button per other language of the site (a single one while there are two). The pages have the same address in every language: the button does not
 * navigate, it changes the language of the page where it is and remembers the choice.
 */
export default function LanguageButton() {
  const { locale, setLocale, t } = useI18n();
  const titleId = useId();

  return (
    <div role="group" aria-labelledby={titleId} className="flex flex-col gap-md">
      <p id={titleId} className="text-sm font-semibold">
        {t("common.languageSwitcher")}
      </p>

      <div className="flex flex-wrap gap-sm">
        {/** The key is the place in the list, not the language: the button stays the same element when the language changes, so the focus stays on it. */}
        {locales
          .filter(alt => alt !== locale)
          .map((alt, place) => (
            <Button
              key={place}
              onClick={() => setLocale(alt)}
              lang={alt}
              label={localeNames[alt]}
              iconStart="languages"
              shape="pill"
              size="sm"
              variant="neutral"
            />
          ))}
      </div>
    </div>
  );
}
