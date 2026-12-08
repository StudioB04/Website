import clsx from "clsx";
import { Button, Markdown } from "@studio_b04/ds/uikit";
import { useI18n } from "@/i18n";
import type { LinkedinPost as LinkedinPostData } from "@/api/Linkedin";

import "./LinkedinPost.css";

interface LinkedinPostProps {
  data: LinkedinPostData;
}

export default function LinkedinPost({ data }: LinkedinPostProps) {
  const { locale, t } = useI18n();
  const { id, commentary, createdAt, publishedAt, content, reshareContext, image: picture } = data;
  const text = commentary ? getCommentaryText(commentary) : "";
  const time = publishedAt ?? createdAt;
  const date = new Intl.DateTimeFormat(locale, { dateStyle: "long", timeZone: "Europe/Paris" }).format(time);

  function getCommentaryText(commentary: string): string {
    return commentary
      .replace(/\{hashtag\|\\#\|([^}]*)\}/g, "#$1")
      .replace(/@\[([^\]]*)\]\(urn:li:[^)]*\)/g, "$1")
      .replace(/\\([\s\S])/g, "$1");
  }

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
          <time dateTime={new Date(time).toISOString()}>{t("pages.blog.posted-at", { date })}</time>
        </p>

        {text && <Markdown className="whitespace-pre-line">{text}</Markdown>}

        <Button
          variant="neutral"
          shape="outline"
          size="sm"
          block
          label={t("pages.blog.read")}
          aria-label={t("pages.blog.read-label", { date })}
          external
          href={`https://www.linkedin.com/feed/update/${id}/`}
        />
      </div>
    </article>
  );
}
