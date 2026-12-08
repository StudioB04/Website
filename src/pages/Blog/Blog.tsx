import { useEffect, useRef } from "react";
import { useI18n } from "@/i18n";
import { Button, Loader } from "@studio_b04/ds/uikit";
import { useLinkedinPosts } from "./useLinkedinPosts";
import { Masonry } from "@studio_b04/ds/layout";
import { LinkedinPost, PageTitle } from "@/components";

export default function Blog() {
  const { t } = useI18n();
  const { loading, posts, totalCount, loadMore, pending, failed } = useLinkedinPosts();
  const firstNewPost = useRef<HTMLLIElement>(null);
  const shownCount = useRef(posts.length);

  /** The keyboard must not stay on a button that the new posts push away, or that disappears with the last ones: the focus goes to the first new post. */
  useEffect(() => {
    if (shownCount.current > 0 && posts.length > shownCount.current) firstNewPost.current?.focus();
    shownCount.current = posts.length;
  }, [posts.length]);

  return (
    <div className="flex flex-col gap-3xl">
      <PageTitle title={t("pages.blog.title")} />

      <p className="text-secondary">{t("pages.blog.description")}</p>

      {!loading && posts.length === 0 && (
        <div className="flex flex-col gap-xl items-start">
          <p>{t("pages.blog.empty")}</p>
          <Button href={t("common.contact.linkedin.href")} external label={t("common.contact.linkedin.label")} />
        </div>
      )}

      {posts.length > 0 && (
        <Masonry as="ol" columnWidth="26rem" gap="lg" aria-busy={pending}>
          {posts.map((post, index) => (
            <li key={post.id} ref={index === shownCount.current ? firstNewPost : undefined} tabIndex={index === shownCount.current ? -1 : undefined}>
              <LinkedinPost data={post} />
            </li>
          ))}
        </Masonry>
      )}

      {(loading || pending) && (
        <div role="status">
          <Loader label={t("pages.blog.loading")} />
        </div>
      )}

      {failed && <p role="alert">{t("pages.blog.error")}</p>}

      {loadMore && (
        <div className="flex flex-wrap items-center justify-between gap-xl">
          <p>{t("pages.blog.shown", { shown: posts.length, total: totalCount })}</p>
          <Button variant="neutral" shape="outline" label={t("pages.blog.more")} iconEnd="chevron-down" disabled={pending} onClick={loadMore} />
        </div>
      )}
    </div>
  );
}
