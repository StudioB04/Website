import { useI18n } from "@/i18n";
import { Routes } from "@/router";
import { Markdown } from "@studio_b04/ds/uikit";
import InternalLink from "../InternalLink/InternalLink";

export default function ErrorPage({ status = 404 }: { status?: number }) {
  const { t } = useI18n();

  return (
    <section className="container mx-auto flex flex-col gap-xl items-center justify-center py-10xl">
      <h1 tabIndex={-1} className="text-title-xl leading-title-xl font-extrabold">
        {t("pages.error.title", { status })}
      </h1>

      <Markdown className="text-xl text-secondary text-center mbe-3xl">{t("pages.error.text")}</Markdown>

      <InternalLink as="button" href={Routes.Home} label={t("common.buttons.back-to-home")} />
    </section>
  );
}
