import clsx from "clsx";
import { Button } from "@studio_b04/ds/uikit";
import { useI18n } from "@/i18n";
import { getCommentaryText } from "@/linkedin/commentary";
import type { LinkedinAsset, LinkedinBatch, LinkedinData, LinkedinPost as LinkedinPostData } from "@/linkedin";

import "./LinkedinPost.css";

/** Un post comme LinkedIn l'envoie, avec ce que LinkedIn a répondu d'autre (`images`, `videos`, `socialMetadata`) pour la même page. */
interface LinkedinPostProps extends Partial<Omit<LinkedinData, "posts">> {
  data: LinkedinPostData;
}

interface Picture {
  src: string;
  alt: string;
}

const LINKEDIN_URL = "https://www.linkedin.com/feed/update";

/** Les dates de LinkedIn sont en UTC : le fuseau est fixé pour que le serveur et le navigateur écrivent la même date (sinon l'hydratation échoue). */
const TIME_ZONE = "Europe/Paris";

function findAsset(assets: LinkedinBatch<LinkedinAsset> | null | undefined, urn: string | undefined): LinkedinAsset | undefined {
  return urn ? assets?.results[urn] : undefined;
}

/**
 * La première image du post : celle d'un post image, d'un diaporama ou d'un lien, ou la vignette d'une vidéo. Les images et les vidéos ne sont
 * dans le post que par leur URN : leurs adresses sont dans les réponses de complément. Sans adresse (appel refusé, image retirée), pas d'image.
 */
function findPicture({ content }: LinkedinPostData, { images, videos }: Pick<LinkedinData, "images" | "videos">): Picture | undefined {
  const candidates = [content?.media, content?.multiImage?.images?.[0], { id: content?.article?.thumbnail, altText: content?.article?.title }];

  for (const candidate of candidates) {
    const id = candidate?.id;
    const isVideo = id?.startsWith("urn:li:video:") === true;
    const asset = findAsset(isVideo ? videos : images, id);
    const src = isVideo ? asset?.thumbnail : asset?.downloadUrl;

    if (src) return { src, alt: candidate?.altText ?? asset?.altText ?? "" };
  }

  return undefined;
}

export default function LinkedinPost({ data, images = null, videos = null }: LinkedinPostProps) {
  const { locale, t } = useI18n();
  const { id, commentary, createdAt, publishedAt, content, reshareContext } = data;
  const picture = findPicture(data, { images, videos });
  const text = commentary ? getCommentaryText(commentary) : "";
  const time = publishedAt ?? createdAt;
  const date = new Intl.DateTimeFormat(locale, { dateStyle: "long", timeZone: TIME_ZONE }).format(time);

  return (
    <article
      id={id}
      className={clsx(
        "linkedin-post",
        reshareContext && "linkedin-post--repost",
        content?.article && "linkedin-post--article",
        picture && "linkedin-post--image",
        content?.media?.id?.startsWith("urn:li:video:") && "linkedin-post--video",
      )}>
      {picture && <img className="linkedin-post__image" src={picture.src} alt={picture.alt} loading="lazy" />}

      <div className="linkedin-post__body">
        <p className="text-sm text-secondary">
          <time dateTime={new Date(time).toISOString()}>{date}</time>
        </p>

        {text && <p className="whitespace-pre-line">{text}</p>}

        <Button
          href={`${LINKEDIN_URL}/${id}/`}
          external
          variant="neutral"
          shape="outline"
          size="sm"
          label={t("pages.blog.read")}
          aria-label={t("pages.blog.read-label", { date })}
        />
      </div>
    </article>
  );
}
