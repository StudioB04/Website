import { Button, Markdown } from "@studio_b04/ds/uikit";

export default function LinkedinPost({ data }: { data: any }) {
  console.log(data);
  return (
    <article id={data.id} className="whitespace-pre-line p-xl bg-primary border border-primary rounded-xl overflow-hidden flex flex-col gap-xl">
      {data.images?.map((image: { id: string; url: string; alt: string; aspectRatio: string }, index: number) => (
        <img key={index} src={image.url} alt={image.alt} className="inline-full rounded-sm" style={{ aspectRatio: image.aspectRatio }} />
      ))}
      <Markdown>{data.text}</Markdown>
      <Button href={data.url} external label="View on LinkedIn" />
    </article>
  );
}
