import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { createLinkedinPost } from "@/linkedin/linkedinPost.fixture";
import { I18nProvider, dictionaries, type Locale } from "@/i18n";
import type { LinkedinAsset, LinkedinData, LinkedinPost as LinkedinPostData } from "@/linkedin";
import LinkedinPost from "./LinkedinPost";

function renderPost(data: LinkedinPostData, assets: Partial<Omit<LinkedinData, "posts">> = {}, locale: Locale = "fr") {
  return render(
    <I18nProvider locale={locale}>
      <LinkedinPost data={data} {...assets} />
    </I18nProvider>,
  );
}

const post = createLinkedinPost({ id: "urn:li:share:1", commentary: "Nouveau stand\npour un salon", createdAt: Date.UTC(2026, 10, 24, 10, 30) });
const batch = (results: Record<string, LinkedinAsset>) => ({ results, statuses: {}, errors: {} });
const article = () => screen.getByRole("article");

describe("LinkedinPost", () => {
  describe("text and date", () => {
    it("shows the date and the text of the post, with its line breaks", () => {
      renderPost(post);

      expect(within(article()).getByText("24 novembre 2026").getAttribute("datetime")).toBe("2026-11-24T10:30:00.000Z");
      expect(article().querySelector("p.whitespace-pre-line")?.textContent).toBe("Nouveau stand\npour un salon");
    });

    it("is written in the language of the page", () => {
      renderPost(post, {}, "en");

      expect(within(article()).getByText("November 24, 2026")).toBeDefined();
      expect(within(article()).getByRole("link", { name: "Read on LinkedIn: post from November 24, 2026" })).toBeDefined();
    });

    it("shows the date of publication rather than the date of creation", () => {
      renderPost({ ...post, publishedAt: Date.UTC(2026, 10, 26, 8, 0) });

      expect(within(article()).getByText("26 novembre 2026")).toBeDefined();
    });

    it("writes the same date for everyone, whatever the time zone of the visitor: the dates of LinkedIn are read in Paris", () => {
      renderPost({ ...post, createdAt: Date.UTC(2026, 10, 24, 23, 30) });

      expect(within(article()).getByText("25 novembre 2026")).toBeDefined();
    });

    it("shows the text as a reader sees it on LinkedIn: hashtags, mentions and escaped characters", () => {
      renderPost({ ...post, commentary: "Merci @[AdSystem](urn:li:organization:1) \\(HT\\) {hashtag|\\#|Salon}" });

      expect(article().querySelector("p.whitespace-pre-line")?.textContent).toBe("Merci AdSystem (HT) #Salon");
    });

    it.each([undefined, ""])("shows no text for a post without text (%s)", commentary => {
      renderPost({ ...post, commentary });

      expect(article().querySelector("p.whitespace-pre-line")).toBeNull();
    });
  });

  describe("link to LinkedIn", () => {
    it("opens the post on LinkedIn in a new tab, with a link name that tells the posts apart", () => {
      renderPost(post);

      const link = within(article()).getByRole("link", { name: "Lire sur LinkedIn : post du 24 novembre 2026" });

      expect(link.getAttribute("href")).toBe("https://www.linkedin.com/feed/update/urn:li:share:1/");
      expect(link.getAttribute("target")).toBe("_blank");
      expect(link.getAttribute("rel")).toContain("noopener");
      expect(link.textContent).toContain(dictionaries.fr.pages.blog.read);
    });
  });

  describe("picture", () => {
    const images = batch({
      "urn:li:image:A": { downloadUrl: "https://media.example.com/a.jpg", altText: "Texte de l'image" },
      "urn:li:image:B": { downloadUrl: "https://media.example.com/b.jpg" },
    });
    const videos = batch({ "urn:li:video:V": { thumbnail: "https://media.example.com/v.jpg", downloadUrl: "https://media.example.com/v.mp4" } });
    const image = () => article().querySelector("img");

    it("shows no picture for a post without media", () => {
      renderPost(post, { images, videos });

      expect(image()).toBeNull();
      expect(article().className).not.toContain("linkedin-post--image");
    });

    it("shows the image of a post, found by its URN in what LinkedIn answered besides", () => {
      renderPost({ ...post, content: { media: { id: "urn:li:image:A" } } }, { images });

      expect(image()?.getAttribute("src")).toBe("https://media.example.com/a.jpg");
      expect(image()?.getAttribute("loading")).toBe("lazy");
      expect(article().className).toContain("linkedin-post--image");
    });

    it("describes the image with the text that the author wrote for it, then with the one of the image, else it is decorative", () => {
      const { unmount } = renderPost({ ...post, content: { media: { id: "urn:li:image:A", altText: "Écrit pour le post" } } }, { images });
      expect(image()?.getAttribute("alt")).toBe("Écrit pour le post");
      unmount();

      const second = renderPost({ ...post, content: { media: { id: "urn:li:image:A" } } }, { images });
      expect(image()?.getAttribute("alt")).toBe("Texte de l'image");
      second.unmount();

      renderPost({ ...post, content: { media: { id: "urn:li:image:B" } } }, { images });
      expect(image()?.getAttribute("alt")).toBe("");
    });

    it("shows the first image of a post with several", () => {
      renderPost({ ...post, content: { multiImage: { images: [{ id: "urn:li:image:B" }, { id: "urn:li:image:A" }] } } }, { images });

      expect(image()?.getAttribute("src")).toBe("https://media.example.com/b.jpg");
    });

    it("shows the picture of a link, described by its title", () => {
      renderPost({ ...post, content: { article: { source: "https://example.com", title: "Notre article", thumbnail: "urn:li:image:A" } } }, { images });

      expect(image()?.getAttribute("src")).toBe("https://media.example.com/a.jpg");
      expect(image()?.getAttribute("alt")).toBe("Notre article");
      expect(article().className).toContain("linkedin-post--article");
    });

    it("shows the thumbnail of a video, and says it is a video post", () => {
      renderPost({ ...post, content: { media: { id: "urn:li:video:V" } } }, { videos });

      expect(image()?.getAttribute("src")).toBe("https://media.example.com/v.jpg");
      expect(article().className).toContain("linkedin-post--video");
    });

    it.each([
      { name: "LinkedIn refused the call for the images", assets: { images: null } },
      { name: "the image is not in the answer", assets: { images: batch({}) } },
      { name: "the image has no address any more", assets: { images: batch({ "urn:li:image:A": {} }) } },
    ])("shows the post without picture when $name", ({ assets }) => {
      renderPost({ ...post, content: { media: { id: "urn:li:image:A" } } }, assets);

      expect(image()).toBeNull();
      expect(article().textContent).toContain("Nouveau stand");
    });

    it("shows no picture for a document, whose URN is not an image", () => {
      renderPost({ ...post, content: { media: { id: "urn:li:document:D" } } }, { images });

      expect(image()).toBeNull();
    });
  });

  it("is marked as a repost when it shares another post", () => {
    renderPost({ ...post, reshareContext: { parent: "urn:li:share:9", root: "urn:li:share:8" } });

    expect(article().className).toContain("linkedin-post--repost");
  });

  it("is an article that has the URN of the post as its id, so the page can point to it", () => {
    renderPost(post);

    expect(article().id).toBe("urn:li:share:1");
  });
});
