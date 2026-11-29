import type { LinkedinPost } from "@/api";
import clsx from "clsx";

import "./LinkedinPost.css";

export default function LinkedinPost(data: LinkedinPost) {
  console.log(data);

  const { id, text, url, article, createdAt, publishedAt, document, images, video, comments, reactions } = data;

  console.log(images);

  return (
    <article id={id} className={clsx("linkedin-post", article && "linkedin-post--repost", images && "linkedin-post--image", video && "linkedin-post--video")}>
      {images?.[0] && <img className="linkedin-post__image" src={images[0].url || ""} alt={images[0].alt || ""} id={images[0].id} />}
    </article>
  );
}
