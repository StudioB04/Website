import { GlassBlock } from "@/components";
import { useI18n } from "@/i18n";
import { Routes } from "@/router/Routes.enum";
import { Block, PriceCard, Section } from "@studio_b04/ds/layout";
import { Badge, Button, Divider, Markdown, Timeline } from "@studio_b04/ds/uikit";

export default function Web() {
  const { t } = useI18n();

  return (
    <div className="flex flex-col gap-8xl p-xl">
      <GlassBlock as="section">
        <div className="flex flex-col items-start gap-3xl">
          <div className="grid @xl/glass-block:grid-cols-2 @2xl/glass-block:grid-cols-[3fr_2fr] gap-7xl items-stretch">
            <div className="flex flex-col gap-3xl">
              <h1 className="text-title-md @2xl/glass-block:text-title-lg font-extrabold text-balance max-w-lg mbs-5xl">
                <Markdown inline>{t("pages.web.intro.title")}</Markdown>
              </h1>

              <p className="text-md @2xl/glass-block:text-lg">
                <Markdown inline>{t("pages.web.intro.description")}</Markdown>
              </p>

              <div className="flex flex-wrap gap-x-3xl gap-y-xl items-center mbs-auto">
                <Button label={t("pages.web.intro.cta.contact")} href={Routes.Contact} />
                <Button label={t("pages.web.intro.cta.prices")} shape="outline" href="#prices" />
              </div>
            </div>

            <div className="relative is-full">
              <img src="/images/numerique.png" alt="" className="is-full" />

              <ul className="flex flex-wrap gap-xl">
                <li className="absolute inset-s-[60%] inset-bs-[-5%]">
                  <Badge size="sm" label="Accessibilité" variant="alt" />
                </li>
                <li className="absolute inset-e-[-5%] inset-bs-[60%]">
                  <Badge size="sm" label="Simplicité" variant="purple" />
                </li>
                <li className="absolute inset-s-[-5%] inset-bs-[80%]">
                  <Badge size="sm" label="#Efficacité" variant="blue" />
                </li>
              </ul>
            </div>
          </div>
        </div>
      </GlassBlock>

      <Section
        subtitle="Ce que nous pouvons faire pour vous"
        title="Un outil pour chaque besoin"
        description="Chaque site est dessiné pour votre marque, de la maquette à la mise en ligne.">
        <div className="inline-full grid gap-3xl grid-cols-[repeat(auto-fit,minmax(20rem,1fr))]">
          <Block
            size="md"
            variant="brand"
            icon="monitor"
            title="Site vitrine"
            description="Votre activité, vos services et vos réalisations en quelques pages claires, rapides et fidèles à votre image."
          />
          <Block
            size="md"
            variant="brand"
            icon="shopping-cart"
            title="E-commerce"
            description="Une boutique qui garde l'univers de votre marque, de la fiche produit jusqu'au paiement."
          />
          <Block
            size="md"
            variant="brand"
            icon="target"
            title="Landing page"
            description="Une page, une offre, une action. Idéale pour une campagne, un salon ou un lancement de produit."
          />
          <Block
            size="md"
            variant="brand"
            icon="smartphone"
            title="Application mobile"
            description="Une application mobile qui reflète votre marque et offre une expérience utilisateur optimale."
          />
        </div>
      </Section>

      <Divider variant="secondary" size="0" />

      <Section
        subtitle="La methode StudioB04"
        title="Comment se déroule votre projet ?"
        description="Tout est clair dès le début, pas de mauvaise surprise, pas d'abonnements ou de frais cachés">
        <Timeline
          className="mbs-3xl"
          steps={[
            {
              title: "1er échange et cadrage",
              description: "Nous discutons de vos besoins et objectifs pour définir le cadre du projet, vos attentes et votre budget.",
            },
            {
              title: "Conception et design",
              description: "Nous créons ensemble des maquettes et prototypes pour visualiser votre futur site. Nous mettons en valeur vogtre charte graphique",
            },
            {
              title: "Développement",
              description:
                "Nous transformons les maquettes en un site fonctionnel et optimisé. Chaque page et composant du site est conçu pour garantir la performance et l'accéssibilité.",
            },
            {
              title: "Phase de test",
              description:
                "Nous lançons une phase de test rigoureuse pour identifier et corriger les éventuels bugs et garantir que le site fonctionne parfaitement sur tous les navigateurs et appareils.",
            },
            {
              title: "Lancement",
              description:
                "Nous mettons votre site en ligne et assurons un suivi pendant les semaines suivant le lancement. Nous formons vos équipes aux outils pour la mise à jour et la maintenance du site. ",
            },
          ]}
        />
      </Section>

      <Divider variant="secondary" size="0" />

      <Section subtitle="Et le budget ?" title="Combien ça coûte ?" description="Trois formules simples pour démarrer, adaptées ensuite à votre projet.">
        <div className="inline-full grid gap-3xl  grid-cols-[repeat(auto-fit,minmax(20rem,1fr))] mbs-3xl">
          <PriceCard
            title="Landing Page"
            variant="inverse"
            subtitle="Idéal pour une campagne marketing"
            description="Une page unique pour présenter rapidement et efficacement votre produit ou service."
            price={990}
            priceDetails="HT, hors frais annexes*"
            footer={<Button block label="demander un devis" href={Routes.Contact} variant="neutral" />}>
            lorem ipsum dolor sit amet, consectetur adipiscing elit.
          </PriceCard>

          <PriceCard
            title="Site vitrine"
            variant="brand"
            subtitle="Idéal pour une PME"
            description="Quelques pages pour présenter votre activité et recueillir des contacts."
            price={2990}
            priceDetails="HT, hors frais annexes*"
            footer={<Button block label="demander un devis" href={Routes.Contact} variant="neutral" />}>
            lorem ipsum dolor sit amet, consectetur adipiscing elit.
          </PriceCard>

          <PriceCard
            title="Site E-commerce"
            variant="alt"
            subtitle="Votre boutique en ligne"
            description="Un site marchand complet pour vendre vos produits en ligne et gérer vos commandes, vos stocks et vos expéditions."
            price={4990}
            priceDetails="HT, hors frais annexes*"
            footer={<Button block label="demander un devis" href={Routes.Contact} variant="neutral" />}>
            lorem ipsum dolor sit amet, consectetur adipiscing elit.
          </PriceCard>
        </div>

        <p className="italic mbs-3xl text-sm">
          *Les prix indiqués sont des tarifs de base et peuvent varier en fonction des spécificités de votre projet. Un devis sera systématiquement fourni avant
          toute prestation.
        </p>
      </Section>
    </div>
  );
}
