import { useI18n } from "@/i18n";
import { getPath } from "@/router";
import { Button, Markdown } from "@studio_b04/ds/uikit";

const textKeys = { 404: "notFound", 500: "serverError" } as const;

export type ErrorStatus = keyof typeof textKeys;

export default function ErrorPage({ status = 404 }: { status?: ErrorStatus }) {
  const { locale, t } = useI18n();

  return (
    <section className="container mx-auto flex flex-col gap-xl items-center justify-center py-10xl">
      <h1 tabIndex={-1} className="text-title-xl leading-title-xl font-extrabold">
        {t("pages.error.title", { status })}
      </h1>

      <Markdown className="text-xl text-secondary text-center mbe-3xl">{t("pages.error.text")}</Markdown>

      <Button href={getPath("home", locale)} label={t("common.buttons.back-to-home")} />
    </section>
  );
}
