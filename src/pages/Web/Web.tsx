import { GlassBlock } from "@/components";
import { Badge, Button, Logo, Markdown } from "@studio_b04/ds/uikit";

export default function Web() {
  return (
    <div className="flex flex-col gap-5xl p-xl">
      <GlassBlock as="section">
        <div className="flex flex-col items-start gap-3xl">
          <div className="grid @xl/glass-block:grid-cols-2 @2xl/glass-block:grid-cols-[3fr_2fr] gap-7xl items-center">
            <div className="flex flex-col gap-3xl">
              <h1 className="text-title-md @2xl/glass-block:text-title-lg font-bold">
                <Logo variant="brand" type="full" className="inline-block me-sm" />
                <Markdown inline>{`c'est d'abord une agence web.`}</Markdown>
              </h1>

              <p className="text-md @2xl/glass-block:text-lg">
                <Markdown inline>
                  {`Sites vitrine, boutiques en ligne, landing pages, pages événementielles… des sites statiques ultra-rapides, accessibles et bien référencés, conçus
              dans la métropole lilloise. \n\n Pas de modèle repeint à vos couleurs : chaque site est dessiné pour votre marque et développé sur mesure. Un seul interlocuteur, de la maquette à la mise en ligne, comme pour tous vos supports de communication depuis 2009.`}
                </Markdown>
              </p>

              <div className="flex flex-wrap gap-x-3xl gap-y-xl items-center">
                <Button label="Parlons de votre projet" />
                <Button label="Voir les tarifs" shape="outline" />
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
    </div>
  );
}
