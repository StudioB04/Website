import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { LinkedinPost as LinkedinPostData } from "@/api/Linkedin";
import createLinkedinPostMock from "@/api/Linkedin/Linkedin.mock";
import { I18nProvider, dictionaries, type Locale } from "@/i18n";
import LinkedinPost from "./LinkedinPost";

function renderPost(data: LinkedinPostData, locale: Locale = "fr") {
  return render(
    <I18nProvider locale={locale}>
      <LinkedinPost data={data} />
    </I18nProvider>,
  );
}

const post = createLinkedinPostMock({ id: "urn:li:share:1", commentary: "Nouveau stand\npour un salon", createdAt: Date.UTC(2026, 10, 24, 10, 30) });
const article = () => screen.getByRole("article");
const text = () => article().querySelector(".whitespace-pre-line");

describe("LinkedinPost", () => {
  describe("text and date", () => {
    it("shows the date and the text of the post, with its line breaks", () => {
      renderPost(post);

      expect(within(article()).getByText("Publié le 24 novembre 2026.").getAttribute("datetime")).toBe("2026-11-24T10:30:00.000Z");
      expect(text()?.textContent).toBe("Nouveau standpour un salon");
      expect(text()?.querySelectorAll("br")).toHaveLength(1);
    });

    it("is written in the language of the page", () => {
      renderPost(post, "en");

      expect(within(article()).getByText("Posted on November 24, 2026.")).toBeDefined();
      expect(within(article()).getByRole("link", { name: "Read on LinkedIn: post from November 24, 2026" })).toBeDefined();
    });

    it("shows the date of publication rather than the date of creation", () => {
      renderPost({ ...post, publishedAt: Date.UTC(2026, 10, 26, 8, 0) });

      expect(within(article()).getByText("Publié le 26 novembre 2026.")).toBeDefined();
    });

    it("writes the same date for everyone, whatever the time zone of the visitor: the dates of LinkedIn are read in Paris", () => {
      renderPost({ ...post, createdAt: Date.UTC(2026, 10, 24, 23, 30) });

      expect(within(article()).getByText("Publié le 25 novembre 2026.")).toBeDefined();
    });

    it("shows the text as a reader sees it on LinkedIn: hashtags, mentions and escaped characters", () => {
      renderPost({ ...post, commentary: "Merci @[AdSystem](urn:li:organization:1) \\(HT\\) {hashtag|\\#|Salon}" });

      expect(text()?.textContent).toBe("Merci AdSystem (HT) #Salon");
    });

    it.each([undefined, ""])("shows no text for a post without text (%s)", commentary => {
      renderPost({ ...post, commentary });

      expect(text()).toBeNull();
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
    const image = () => article().querySelector("img");

    it("shows no picture for a post without image", () => {
      renderPost(post);

      expect(image()).toBeNull();
      expect(article().className).not.toContain("linkedin-post--image");
    });

    it("shows the image that getLinkedinPosts found for the post, loaded when it comes into view", () => {
      renderPost({ ...post, image: { src: "https://media.example.com/a.jpg", alt: "Le stand" } });

      expect(image()?.getAttribute("src")).toBe("https://media.example.com/a.jpg");
      expect(image()?.getAttribute("alt")).toBe("Le stand");
      expect(image()?.getAttribute("loading")).toBe("lazy");
      expect(article().className).toContain("linkedin-post--image");
    });

    it("leaves an image without description decorative", () => {
      renderPost({ ...post, image: { src: "https://media.example.com/a.jpg", alt: "" } });

      expect(image()?.getAttribute("alt")).toBe("");
    });

    it("says that the post is an article when it shares a link", () => {
      renderPost({ ...post, content: { article: { source: "https://example.com", title: "Notre article" } } });

      expect(article().className).toContain("linkedin-post--article");
    });

    it("says that the post is a video post when its media is a video", () => {
      renderPost({ ...post, content: { media: { id: "urn:li:video:V" } }, image: { src: "https://media.example.com/v.jpg", alt: "" } });

      expect(article().className).toContain("linkedin-post--video");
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
