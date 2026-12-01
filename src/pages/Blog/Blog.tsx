import { useEffect, useRef } from "react";
import { useI18n } from "@/i18n";
import { Button, Loader } from "@studio_b04/ds/uikit";
import { useLinkedinPosts } from "./useLinkedinPosts";
import { Masonry } from "@studio_b04/ds/layout";
import { LinkedinPost, PageTitle } from "@/components";

export default function Blog() {
  const { t } = useI18n();
  const state = useLinkedinPosts();
  const page = state.status === "ready" ? state : undefined;
  const posts = page?.data.posts.elements ?? [];
  const firstPost = useRef<HTMLLIElement>(null);
  const shownNumber = useRef<number>(undefined);
  const number = page?.number;

  /** Le clavier ne doit pas rester sous des posts qui ont disparu : à chaque changement de page (pas à l'affichage), le focus va au premier post. */
  useEffect(() => {
    if (number !== undefined && shownNumber.current !== undefined && shownNumber.current !== number) firstPost.current?.focus();
    shownNumber.current = number;
  }, [number]);

  return (
    <div className="flex flex-col gap-3xl">
      <PageTitle title={t("pages.blog.title")} />

      <p className="text-secondary">{t("pages.blog.description")}</p>

      {state.status !== "loading" && posts.length === 0 && (
        <div className="flex flex-col gap-xl items-start">
          <p>{t("pages.blog.empty")}</p>
          <Button href={t("common.contact.linkedin.href")} external label={t("common.contact.linkedin.label")} />
        </div>
      )}

      {page && posts.length > 0 && (
        <Masonry as="ol" columnWidth="26rem" gap="lg" aria-busy={page.pending}>
          {posts.map((post, index) => (
            <li key={post.id} ref={index === 0 ? firstPost : undefined} tabIndex={index === 0 ? -1 : undefined}>
              <LinkedinPost data={post} images={page.data.images} videos={page.data.videos} socialMetadata={page.data.socialMetadata} />
            </li>
          ))}
        </Masonry>
      )}

      {(state.status === "loading" || page?.pending) && (
        <div role="status">
          <Loader label={t("pages.blog.loading")} />
        </div>
      )}

      {page?.failed && <p role="alert">{t("pages.blog.pagination.error")}</p>}

      {page && page.pages > 1 && (
        <nav aria-label={t("pages.blog.pagination.label")} className="flex flex-wrap items-center justify-between gap-xl">
          <p className="flex flex-col">
            <span className="font-bold">{t("pages.blog.pagination.page", { page: page.number, pages: page.pages })}</span>
            <span>
              {page.first === page.last
                ? t("pages.blog.pagination.single", { first: page.first, total: page.total })
                : t("pages.blog.pagination.range", { first: page.first, last: page.last, total: page.total })}
            </span>
          </p>

          <div className="flex gap-xl grow">
            <Button
              variant="neutral"
              label={t("pages.blog.pagination.previous")}
              iconStart="chevron-left"
              shape="outline"
              disabled={!page.previous}
              onClick={page.previous}
            />
            <Button
              variant="neutral"
              label={t("pages.blog.pagination.next")}
              iconEnd="chevron-right"
              shape="outline"
              disabled={!page.next}
              onClick={page.next}
            />
          </div>
        </nav>
      )}
    </div>
  );
}
