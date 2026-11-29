import { GlassBlock } from "@/components";
import { Badge } from "@studio_b04/ds/uikit";

export default function HeroSection() {
  return (
    <div className="relative">
      <GlassBlock as="section" className="inline-full mbs-5xl! shadow-[0_1rem_1rem_-1rem_rgba(0,0,0,0.35)] px-5xl! pbs-5xl! xl:pbs-xl!">
        <div className="absolute -z-1 inset-none rounded-inherit bg-linear-135 from-(--ds-bg-brand-solid) to-(--ds-bg-alt-solid) opacity-5" />

        <div className="flex flex-col @xl/glass-block:flex-row gap-3xl items-center justify-around">
          <div className="flex flex-col gap-3xl items-center xl:items-start justify-around max-w-xl">
            <h1 tabIndex={-1} className="font-bold leading-[1.15] text-title-sm text-center xl:text-start @3xl/glass-block:text-title-md">
              <span className="font-extrabold">StudioB04</span> est née d'une idée simple : <br className="hidden @xl/glass-block:inline" /> vous accompagner
              dans tous vos projets de communication.
            </h1>

            <p className="text-lg text-secondary text-center xl:text-start">
              Depuis 2009, le studio s’est développé en aidant les PME et les ETI à se démarquer sur leur marché, en physique et en ligne avec une promesse :{" "}
              <br className="hidden @xl/glass-block:inline" />
              un interlocuteur unique pour vous aider de A à Z dans toutes vos démarches.
            </p>

            <div className="flex gap-xl">
              <Badge variant="alt" size="md" label="#NoBullshit" />
              <Badge variant="purple" size="md" label="#MadeInLille" />
            </div>
          </div>

          <img src={`${import.meta.env.BASE_URL}images/moi.png`} alt="" className="translate-y-lg shrink-0" />
        </div>
      </GlassBlock>
    </div>
  );
}
