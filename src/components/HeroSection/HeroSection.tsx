import { GlassBlock } from "@/components";
import { Badge } from "@studio_b04/ds/uikit";
import type { GlassBlockProps } from "../GlassBlock/GlassBlock.type";

export default function HeroSection({ background }: { background?: GlassBlockProps["background"] }) {
  return (
    <div className="relative">
      <GlassBlock as="section" className="py-0!" background={background}>
        <div className="flex flex-col @xl/glass-block:flex-row gap-3xl items-center justify-around">
          <div className="flex flex-col gap-3xl items-center xl:items-start justify-around max-w-xl">
            <h1 className="font-bold leading-[1.15] text-title-sm text-center xl:text-start @3xl/glass-block:text-title-md">
              <span className="font-extrabold">StudioB04</span> est née d'une idée simple : <br className="hidden @xl/glass-block:inline" /> vous accompagner
              dans tous vos projets de communication.
            </h1>

            <p className="text-lg text-secondary text-center xl:text-start">
              Depuis 2009, StudioB04 aide les PME et les ETI à se démarquer sur leur marché, en physique et en ligne, avec une promesse :
              <br className="hidden @xl/glass-block:inline" />
              un interlocuteur unique pour vous aider de A à Z dans toutes vos démarches créatives, techniques et administratives.
            </p>

            <div className="flex gap-xl">
              <Badge variant="alt" size="md" label="#NoBullshit" />
              <Badge variant="purple" size="md" label="#MadeInLille" />
            </div>
          </div>

          <img src="/images/moi.png" alt="" className="shrink-0" />
        </div>
      </GlassBlock>
    </div>
  );
}
