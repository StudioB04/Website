import clsx from "clsx";
import { Button } from "@studio_b04/ds/uikit";
import { useI18n } from "@/i18n";
import { getCommentaryText } from "@/linkedin/commentary";
import type { LinkedinAsset, LinkedinBatch, LinkedinData, LinkedinPost as LinkedinPostData } from "@/linkedin";

import "./LinkedinPost.css";

/** A post as LinkedIn sends it, with what else LinkedIn answered (`images`, `videos`, `socialMetadata`) for the same page. */
interface LinkedinPostProps extends Partial<Omit<LinkedinData, "posts">> {
  data: LinkedinPostData;
}

interface Picture {
  src: string;
  alt: string;
}

const LINKEDIN_URL = "https://www.linkedin.com/feed/update";

/** LinkedIn dates are in UTC: the time zone is fixed so the server and the browser write the same date (otherwise hydration fails). */
const TIME_ZONE = "Europe/Paris";

function findAsset(assets: LinkedinBatch<LinkedinAsset> | null | undefined, urn: string | undefined): LinkedinAsset | undefined {
  return urn ? assets?.results[urn] : undefined;
}

/**
 * The first image of the post: that of an image post, a multi-image post or a link, or the thumbnail of a video. Images and videos are in the
 * post only by their URN: their URLs are in the supplementary responses. Without a URL (call refused, image removed), no image.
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
