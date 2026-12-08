import { PageHeader, GlassBlock } from "@/components";
import { useI18n } from "@/i18n";
import { Markdown, Link, Divider } from "@studio_b04/ds/uikit";
import { formatDate } from "@studio_b04/ds/utils";

export default function Legal() {
  const { locale, t } = useI18n();

  return (
    <div className="grid gap-x-8xl gap-y-3xl desktop:grid-cols-[3fr_1fr] items-start">
      <div className="flex flex-col gap-3xl max-w-2xl">
        <PageHeader title={t("pages.legal.title")} />

        <Markdown>{t("pages.legal.date", { date: formatDate("2026-11-24", locale) })}</Markdown>

        {["brand", "responsability", "edition", "hosting"].map(section => (
          <div key={section}>
            <h2 className="text-title-md font-bold">{t(`pages.legal.${section}.title`)}</h2>
            <Markdown>{t(`pages.legal.${section}.content`)}</Markdown>
          </div>
        ))}
      </div>

      <GlassBlock className="sticky! inset-bs-[calc(var(--header-height)+var(--ds-spacing-3xl))]">
        <div className="shrink-0 flex flex-col inline-full w-full desktop:w-auto">
          <img src="/images/moi.png" alt="" className="w-xs mx-auto" />

          <Divider size="0" className="mbe-3xl border-b-4 border-inverse-tertiary" />

          <p className="italic flex flex-col items-center">
            <span className="font-extrabold text-title-xs text-brand-primary">StudioB04</span>
            <span className="text-sm">(Entreprise Individuelle)</span>
            <span>Allée des Cerisiers</span>
            <span>59200 TOURCOING</span>
          </p>

          <Divider size="sm" className="w-2xs mx-auto" />

          <p className="italic flex flex-col items-center">
            <Link href={t("common.contact.phone.href")} label={t("common.contact.phone.label")} variant="neutral" iconStart="phone" />
            <Link href={t("common.contact.email.href")} label={t("common.contact.email.label")} variant="neutral" iconStart="mail" />
          </p>

          <Divider size="sm" className="w-2xs mx-auto" />

          <p className="italic flex flex-col items-center">
            <span>N° Siret : 51473264300028</span>
            <span>TVA : FR39514732643</span>
            <span>Code NAF : 6201Z</span>
          </p>
        </div>
      </GlassBlock>
    </div>
  );
}
