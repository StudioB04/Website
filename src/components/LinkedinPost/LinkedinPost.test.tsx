import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { LinkedinPost as LinkedinPostData } from "@/api/Linkedin";
import createLinkedinPostMock from "@/api/Linkedin/Linkedin.mock";
import { I18nProvider, dictionaries, translate, type Locale } from "@/i18n";
import { formatDate } from "@studio_b04/ds/utils";
import LinkedinPost from "./LinkedinPost";

function renderPost(data: LinkedinPostData, locale: Locale = "fr") {
  return render(
    <I18nProvider locale={locale}>
      <LinkedinPost data={data} />
    </I18nProvider>,
  );
}

const post = createLinkedinPostMock({
  id: "urn:li:share:1",
  text: "Nouveau stand\npour un salon",
  hashtags: [],
  createdAt: new Date(Date.UTC(2026, 10, 24, 10, 30)),
});
const postedAt = (date: Date, locale: Locale = "fr") => translate(locale, "pages.blog.posted-at", { date: formatDate(date, locale) });
const article = () => screen.getByRole("article");
const text = () => article().querySelector(".whitespace-pre-line");

describe("LinkedinPost", () => {
  describe("text and date", () => {
    it("shows the date and the text of the post, with its line breaks", () => {
      renderPost(post);

      expect(within(article()).getByText(postedAt(post.createdAt)).getAttribute("datetime")).toBe("2026-11-24T10:30:00.000Z");
      expect(text()?.textContent).toBe("Nouveau standpour un salon");
      expect(text()?.querySelectorAll("br")).toHaveLength(1);
    });

    it("is written in the language of the page", () => {
      renderPost({ ...post, text: "New stand" }, "en");

      expect(within(article()).getByText(postedAt(post.createdAt, "en"))).toBeDefined();
      expect(within(article()).getByRole("link", { name: `${postedAt(post.createdAt, "en")} New stand ${dictionaries.en.pages.blog.read}` })).toBeDefined();
    });

    it("shows the text as it is given, hashtags included", () => {
      renderPost({ ...post, text: "Merci AdSystem (HT) #Salon", hashtags: ["#Salon"] });

      expect(text()?.textContent).toBe("Merci AdSystem (HT) #Salon");
    });

    it("shows an address of the text as a link that opens in a new tab, written in full", () => {
      renderPost({ ...post, text: "Le programme : [https://lnkd.in/eWjDZmhv](!!https://lnkd.in/eWjDZmhv) à bientôt" });

      const link = within(article()).getByRole("link", { name: "https://lnkd.in/eWjDZmhv" });

      expect(link.getAttribute("href")).toBe("https://lnkd.in/eWjDZmhv");
      expect(link.getAttribute("target")).toBe("_blank");
      expect(link.getAttribute("rel")).toContain("noopener");
      expect(text()?.textContent).toContain("Le programme : https://lnkd.in/eWjDZmhv");
    });

    it("writes the whole address as the name of the link, even when it has characters that Markdown reads as a style", () => {
      renderPost({
        ...post,
        text: "[https://example.com/a\\_b\\_c\\*d](!!https://example.com/a_b_c*d) [https://fr.wikipedia.org/wiki/Lille\\_(ville)](!!https://fr.wikipedia.org/wiki/Lille_%28ville%29)",
      });

      const [first, second] = within(article()).getAllByRole("link", { name: /^https:/ });

      expect(first.textContent).toBe("https://example.com/a_b_c*d");
      expect(first.getAttribute("href")).toBe("https://example.com/a_b_c*d");
      expect(second.textContent).toBe("https://fr.wikipedia.org/wiki/Lille_(ville)");
    });

    it("shows no text for a post without text", () => {
      renderPost({ ...post, text: "", hashtags: [] });

      expect(text()).toBeNull();
    });
  });

  describe("link to LinkedIn", () => {
    it("opens the post on LinkedIn in a new tab, with the whole post as its name so that the links of the posts can be told apart", () => {
      renderPost({ ...post, text: "Nouveau stand", linkToPost: "https://www.linkedin.com/feed/update/urn:li:share:1/" });

      const link = within(article()).getByRole("link", { name: `${postedAt(post.createdAt)} Nouveau stand ${dictionaries.fr.pages.blog.read}` });

      expect(link.getAttribute("aria-labelledby")).toBe(article().id);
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

    it("shows the image of the post, loaded when it comes into view", () => {
      renderPost({ ...post, type: "image", image: { url: "https://media.example.com/a.jpg", alt: "Le stand" } });

      expect(image()?.getAttribute("src")).toBe("https://media.example.com/a.jpg");
      expect(image()?.getAttribute("alt")).toBe("Le stand");
      expect(image()?.getAttribute("loading")).toBe("lazy");
      expect(article().className).toContain("linkedin-post--image");
    });

    it("leaves an image without description decorative", () => {
      renderPost({ ...post, type: "image", image: { url: "https://media.example.com/a.jpg", alt: "" } });

      expect(image()?.getAttribute("alt")).toBe("");
    });

    it("shows the image only for a post of the type image", () => {
      renderPost({ ...post, type: "video", image: { url: "https://media.example.com/a.jpg", alt: "Le stand" } });

      expect(image()).toBeNull();
    });
  });

  describe("hashtags", () => {
    const badges = () => [...article().querySelectorAll(".ds-badge")];

    it("shows no list of hashtags for a post without hashtag", () => {
      renderPost(post);

      expect(article().querySelector(".linkedin-post__body__hashtags")).toBeNull();
    });

    it("shows each hashtag as a badge, in the order of the post, and gives its own color to #StudioB04", () => {
      renderPost({ ...post, hashtags: ["#Salon", "#StudioB04", "#Lille"] });

      expect(badges().map(badge => badge.textContent)).toEqual(["#Salon", "#StudioB04", "#Lille"]);
      expect(badges().map(badge => badge.classList.contains("ds-badge--variant-brand"))).toEqual([false, true, false]);
      expect(badges()[0].classList.contains("ds-badge--variant-alt")).toBe(true);
    });
  });

  describe("original post of a repost", () => {
    const originalPost = {
      author: { name: "AdSystem", image: "https://media.example.com/logo.jpg" },
      text: "Le nouveau stand\npour les salons",
      image: { url: "https://media.example.com/stand.jpg", alt: "Le stand AdSystem" },
    };
    const repost = () => article().querySelector(".linkedin-post__repost");

    it("shows the logo and the name of the page, the text and the image of the original post", () => {
      renderPost({ ...post, type: "repost", originalPost });

      const logo = repost()?.querySelector<HTMLImageElement>(".linkedin-post__repost__author__image");
      const picture = repost()?.querySelector<HTMLImageElement>(".linkedin-post__repost__image");

      expect(repost()?.querySelector(".linkedin-post__repost__author__name")?.textContent).toBe("AdSystem");
      expect(logo?.getAttribute("src")).toBe("https://media.example.com/logo.jpg");
      expect(logo?.getAttribute("alt")).toBe("AdSystem");
      expect(logo?.getAttribute("loading")).toBe("lazy");
      expect(picture?.getAttribute("src")).toBe("https://media.example.com/stand.jpg");
      expect(picture?.getAttribute("alt")).toBe("Le stand AdSystem");
      expect(repost()?.querySelector(".whitespace-pre-line")?.textContent).toBe("Le nouveau standpour les salons");
    });

    it("shows the text of the repost itself under the original post", () => {
      renderPost({ ...post, type: "repost", originalPost });

      expect(article().firstElementChild).toBe(repost());
      expect(article().querySelector(".linkedin-post__body .whitespace-pre-line")?.textContent).toBe("Nouveau standpour un salon");
    });

    it("shows nothing of an original post that is not given", () => {
      renderPost({ ...post, type: "repost" });

      expect(repost()).toBeNull();
    });

    it("shows the original post of a repost only", () => {
      renderPost({ ...post, type: "text", originalPost });

      expect(repost()).toBeNull();
    });
  });

  it.each(["text", "image", "video", "repost", "other"] as const)("tells its type in its class: %s", type => {
    renderPost({ ...post, type });

    expect(article().className).toContain(`linkedin-post--${type}`);
  });

  it("is an article that has the URN of the post as its id, so the page can point to it", () => {
    renderPost(post);

    expect(article().id).toBe("urn:li:share:1");
  });
});
