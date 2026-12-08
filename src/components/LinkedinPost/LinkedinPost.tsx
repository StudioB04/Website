import clsx from "clsx";
import { Badge, Button, Markdown } from "@studio_b04/ds/uikit";
import { useI18n } from "@/i18n";
import { formatDate } from "@studio_b04/ds/utils";
import type { LinkedinPost as LinkedinPostData } from "@/api/Linkedin";

import "./LinkedinPost.css";

export default function LinkedinPost({ data }: { data: LinkedinPostData }) {
  const { locale, t } = useI18n();
  const { id, type, createdAt, image, text, originalPost, linkToPost, hashtags } = data;

  const date = formatDate(createdAt, locale);

  return (
    <article id={id} className={clsx("linkedin-post", `linkedin-post--${type}`)}>
      {type === "image" && image && <img className="linkedin-post__image" src={image.url} alt={image.alt} loading="lazy" />}

      {type === "repost" && originalPost && (
        <div className="linkedin-post__repost">
          <div className="linkedin-post__repost__author">
            <img
              className="linkedin-post__repost__author__image"
              src={originalPost.author?.image ?? "https://placehold.co/100"}
              alt={originalPost.author.name ?? ""}
              loading="lazy"
            />
            <p className="linkedin-post__repost__author__name">{originalPost.author.name}</p>
          </div>

          <img className="linkedin-post__repost__image" src={originalPost.image?.url} alt={originalPost.image?.alt} loading="lazy" />
          <Markdown className="whitespace-pre-line line-clamp-4">{originalPost.text}</Markdown>
        </div>
      )}

      <div className="linkedin-post__body">
        <time className="linkedin-post__body__date" dateTime={createdAt.toISOString()}>
          {t("pages.blog.posted-at", { date })}
        </time>

        {Boolean(hashtags.length) && (
          <div className="linkedin-post__body__hashtags">
            {hashtags.map(hashtag => (
              <Badge label={hashtag} size="sm" variant={hashtag.toLowerCase() === "#studiob04" ? "brand" : "alt"} key={hashtag} />
            ))}
          </div>
        )}

        {text && <Markdown className="whitespace-pre-line">{text}</Markdown>}

        <Button variant="brand" size="sm" external href={linkToPost} label={t("pages.blog.read")} className="self-end" aria-labelledby={id} />
      </div>
    </article>
  );
}
