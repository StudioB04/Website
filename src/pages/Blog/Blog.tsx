import { useState } from "react";
import { useI18n } from "@/i18n";
import { Button, Loader } from "@studio_b04/ds/uikit";
import { useLinkedinPosts } from "./useLinkedinPosts";
import { Masonry } from "@studio_b04/ds/layout";
import { LinkedinPost, PageTitle } from "@/components";

const PAGE_SIZE = 10;

export default function Blog() {
  const { t } = useI18n();
  const state = useLinkedinPosts();
  const [page, setPage] = useState(1);
  const posts = state.status === "ready" ? state.posts : [];
  const pageCount = Math.ceil(posts.length / PAGE_SIZE);
  const first = (page - 1) * PAGE_SIZE + 1;
  const last = Math.min(page * PAGE_SIZE, posts.length);

  return (
    <div className="flex flex-col gap-3xl">
      <PageTitle title={t("pages.blog.title")} />

      <p className="text-secondary">{t("pages.blog.description")}</p>

      {state.status === "loading" && <Loader label={t("pages.blog.loading")} />}

      {state.status !== "loading" && posts.length === 0 && (
        <div className="flex flex-col gap-xl items-start">
          <p>{t("pages.blog.empty")}</p>
          <Button href={t("common.contact.linkedin.href")} external label={t("common.contact.linkedin.label")} />
        </div>
      )}

      {posts.length > 0 && (
        <Masonry as="ol" columnWidth="26rem" gap="lg">
          {posts.slice(first - 1, last).map(post => (
            <li key={post.id}>
              <LinkedinPost data={post} />
            </li>
          ))}
        </Masonry>
      )}

      {pageCount > 1 && (
        <nav aria-label={t("pages.blog.pagination.label")} className="flex flex-wrap items-center justify-between gap-xl">
          <p className="flex flex-col">
            <span className="font-bold">{t("pages.blog.pagination.page", { page, pages: pageCount })}</span>
            <span>
              {first === last
                ? t("pages.blog.pagination.single", { first, total: posts.length })
                : t("pages.blog.pagination.range", { first, last, total: posts.length })}
            </span>
          </p>

          <div className="flex gap-xl grow">
            <Button
              variant="neutral"
              label={t("pages.blog.pagination.previous")}
              iconStart="chevron-left"
              shape="outline"
              disabled={page === 1}
              onClick={() => setPage(page - 1)}
            />
            <Button
              variant="neutral"
              label={t("pages.blog.pagination.next")}
              iconEnd="chevron-right"
              shape="outline"
              disabled={page === pageCount}
              onClick={() => setPage(page + 1)}
            />
          </div>
        </nav>
      )}
    </div>
  );
}
