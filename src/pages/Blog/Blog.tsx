import { useRef, useState } from "react";
import { useI18n } from "@/i18n";
import { Button } from "@studio_b04/ds/uikit";
import { useLinkedinPosts } from "./useLinkedinPosts";
import { Masonry } from "@studio_b04/ds/layout";
import { LinkedinPost } from "@/components";

const PAGE_SIZE = 10;

export default function Blog() {
  const { t } = useI18n();
  const state = useLinkedinPosts();
  const [visible, setVisible] = useState(PAGE_SIZE);
  const revealedFrom = useRef<number | null>(null);
  const posts = state.status === "ready" ? state.posts : [];

  function showMore() {
    revealedFrom.current = visible;
    setVisible(visible + PAGE_SIZE);
  }

  return (
    <div className="flex flex-col gap-3xl max-w-2xl">
      <h1 tabIndex={-1} className="text-title-lg font-bold">
        {t("pages.blog.title")}
      </h1>

      {state.status === "loading" && <p role="status">{t("pages.blog.loading")}</p>}

      {state.status !== "loading" && posts.length === 0 && (
        <div className="flex flex-col gap-xl items-start">
          <p>{t("pages.blog.empty")}</p>
          <Button href={t("common.contact.linkedin.href")} external label={t("common.contact.linkedin.label")} />
        </div>
      )}

      {posts.length > 0 && (
        <Masonry as="ol" columnWidth="20rem">
          {posts.slice(0, visible).map(post => (
            <li key={post.id}>
              <LinkedinPost data={post} />
            </li>
          ))}
        </Masonry>
      )}

      {posts.length > visible && <Button label={t("pages.blog.more")} shape="outline" onClick={showMore} />}
    </div>
  );
}
