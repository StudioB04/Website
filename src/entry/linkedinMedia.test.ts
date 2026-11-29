// @vitest-environment node
import { mkdtemp, readFile, readdir, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { LinkedinImage, LinkedinPost } from "@/api";
import { createLinkedinPost } from "@/api/Linkedin/linkedinPost.fixture";
import { LINKEDIN_MEDIA_CONCURRENCY, LINKEDIN_MEDIA_FOLDER, localizeLinkedinMedia } from "./linkedinMedia";

const fetchMock = vi.fn<typeof fetch>();
const baseUrl = "/Website/";

let siteDirectory: string;

function image(id: string, url: string | null = `https://media.licdn.com/${id.split(":").pop()}`): LinkedinImage {
  return { id, url, alt: "Un stand", aspectRatio: { width: 4, height: 3 } };
}

function postWith(...images: LinkedinImage[]): LinkedinPost {
  return createLinkedinPost({ id: "urn:li:share:1", images });
}

function imageResponse(bytes = "octets", type: string | null = "image/jpeg") {
  return new Response(Buffer.from(bytes), { status: 200, headers: type ? { "content-type": type } : {} });
}

async function filesOfSite(): Promise<string[]> {
  return readdir(join(siteDirectory, LINKEDIN_MEDIA_FOLDER)).catch(() => []);
}

beforeEach(async () => {
  siteDirectory = await mkdtemp(join(tmpdir(), "linkedin-media-"));
  fetchMock.mockReset();
  fetchMock.mockImplementation(async () => imageResponse());
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(async () => {
  vi.unstubAllGlobals();
  await rm(siteDirectory, { recursive: true, force: true });
});

describe("localizeLinkedinMedia", () => {
  describe("copy", () => {
    it("downloads each image into the images folder of the site, named after its URN", async () => {
      fetchMock.mockImplementation(async () => imageResponse("contenu de l'image"));

      await localizeLinkedinMedia([postWith(image("urn:li:image:C4E1-a_b"))], { siteDirectory, baseUrl });

      expect(await filesOfSite()).toEqual(["image-C4E1-a_b.jpg"]);
      expect(await readFile(join(siteDirectory, LINKEDIN_MEDIA_FOLDER, "image-C4E1-a_b.jpg"), "utf-8")).toBe("contenu de l'image");
      expect(String(fetchMock.mock.calls[0][0])).toBe("https://media.licdn.com/C4E1-a_b");
    });

    it("points the images of the posts to the copies, under the base path of the site", async () => {
      const [post] = await localizeLinkedinMedia([postWith(image("urn:li:image:A"))], { siteDirectory, baseUrl });

      expect(post.images[0]).toEqual({ id: "urn:li:image:A", url: "/Website/images/linkedin/image-A.jpg", alt: "Un stand", aspectRatio: { width: 4, height: 3 } });
    });

    it("works at the root of a domain", async () => {
      const [post] = await localizeLinkedinMedia([postWith(image("urn:li:image:A"))], { siteDirectory, baseUrl: "/" });

      expect(post.images[0].url).toBe("/images/linkedin/image-A.jpg");
    });

    it.each([
      { type: "image/png", extension: "png" },
      { type: "image/gif", extension: "gif" },
      { type: "image/webp", extension: "webp" },
      { type: "image/avif", extension: "avif" },
      { type: "IMAGE/JPEG; charset=binary", extension: "jpg" },
    ])("gives a $type image the extension .$extension", async ({ type, extension }) => {
      fetchMock.mockImplementation(async () => imageResponse("x", type));

      const [post] = await localizeLinkedinMedia([postWith(image("urn:li:image:A"))], { siteDirectory, baseUrl });

      expect(post.images[0].url).toBe(`/Website/images/linkedin/image-A.${extension}`);
    });

    it("copies the thumbnail of an article and the thumbnail of a video, with names that do not clash with the images", async () => {
      const post = createLinkedinPost({
        id: "urn:li:share:1",
        images: [image("urn:li:image:A")],
        article: { url: "https://exemple.fr", title: "", description: "", image: image("urn:li:image:B") },
        video: { id: "urn:li:video:V", title: null, thumbnail: image("urn:li:video:V:thumbnail"), durationMs: null, aspectRatio: null },
      });

      const [localized] = await localizeLinkedinMedia([post], { siteDirectory, baseUrl });

      expect((await filesOfSite()).sort()).toEqual(["image-A.jpg", "image-B.jpg", "video-V-thumbnail.jpg"]);
      expect(localized.article?.image?.url).toBe("/Website/images/linkedin/image-B.jpg");
      expect(localized.video?.thumbnail?.url).toBe("/Website/images/linkedin/video-V-thumbnail.jpg");
    });

    it("downloads an image shown by several posts once", async () => {
      const posts = [postWith(image("urn:li:image:A")), postWith(image("urn:li:image:A"))];

      const localized = await localizeLinkedinMedia(posts, { siteDirectory, baseUrl });

      expect(fetchMock).toHaveBeenCalledOnce();
      expect(localized.map(post => post.images[0].url)).toEqual(["/Website/images/linkedin/image-A.jpg", "/Website/images/linkedin/image-A.jpg"]);
    });

    it("does not send the LinkedIn token to the image server", async () => {
      await localizeLinkedinMedia([postWith(image("urn:li:image:A"))], { siteDirectory, baseUrl });

      expect(fetchMock.mock.calls[0][1]).toEqual({ signal: expect.any(AbortSignal) });
    });

    it("leaves the posts it receives unchanged", async () => {
      const post = postWith(image("urn:li:image:A"));

      await localizeLinkedinMedia([post], { siteDirectory, baseUrl });

      expect(post.images[0].url).toBe("https://media.licdn.com/A");
    });

    it("downloads no more than a few images at a time", async () => {
      let inFlight = 0;
      let peak = 0;
      fetchMock.mockImplementation(async () => {
        peak = Math.max(peak, ++inFlight);
        await new Promise(resolve => setTimeout(resolve, 5));
        inFlight--;
        return imageResponse();
      });
      const images = Array.from({ length: LINKEDIN_MEDIA_CONCURRENCY * 2 + 1 }, (_, index) => image(`urn:li:image:${index}`));

      await localizeLinkedinMedia([postWith(...images)], { siteDirectory, baseUrl });

      expect(peak).toBe(LINKEDIN_MEDIA_CONCURRENCY);
      expect(await filesOfSite()).toHaveLength(images.length);
    });
  });

  describe("nothing to copy", () => {
    it("downloads nothing and creates nothing for posts without images", async () => {
      const posts = [createLinkedinPost({ id: "urn:li:share:1" })];

      expect(await localizeLinkedinMedia(posts, { siteDirectory, baseUrl })).toEqual(posts);
      expect(fetchMock).not.toHaveBeenCalled();
      await expect(stat(join(siteDirectory, LINKEDIN_MEDIA_FOLDER))).rejects.toThrow();
    });

    it("downloads nothing for an image LinkedIn gave no address for, and leaves it without address", async () => {
      const [post] = await localizeLinkedinMedia([postWith(image("urn:li:image:A", null))], { siteDirectory, baseUrl });

      expect(fetchMock).not.toHaveBeenCalled();
      expect(post.images[0].url).toBeNull();
    });
  });

  describe("failures", () => {
    it("takes the address off an image that could not be copied, rather than keeping an address that will expire, and warns", async () => {
      fetchMock.mockImplementation(async () => new Response("", { status: 404 }));
      const onWarning = vi.fn();

      const [post] = await localizeLinkedinMedia([postWith(image("urn:li:image:A"))], { siteDirectory, baseUrl, onWarning });

      expect(post.images[0]).toMatchObject({ id: "urn:li:image:A", url: null, alt: "Un stand" });
      expect(onWarning).toHaveBeenCalledOnce();
      expect(onWarning).toHaveBeenCalledWith("1 image(s) n'ont pas pu être copiées dans le site, elles s'afficheront sans image (urn:li:image:A : réponse 404).");
    });

    it("still copies the other images", async () => {
      fetchMock.mockImplementation(async input => (String(input).endsWith("/B") ? new Response("", { status: 500 }) : imageResponse()));

      const [post] = await localizeLinkedinMedia([postWith(image("urn:li:image:A"), image("urn:li:image:B"))], { siteDirectory, baseUrl, onWarning: vi.fn() });

      expect(post.images.map(({ url }) => url)).toEqual(["/Website/images/linkedin/image-A.jpg", null]);
      expect(await filesOfSite()).toEqual(["image-A.jpg"]);
    });

    it.each([
      { name: "a file that is not an image", respond: () => imageResponse("<html>", "text/html; charset=utf-8"), reason: "type de fichier inattendu (text/html)" },
      { name: "a file without type", respond: () => imageResponse("x", null), reason: "type de fichier inattendu (inconnu)" },
      { name: "an SVG, which may carry a script", respond: () => imageResponse("<svg/>", "image/svg+xml"), reason: "type de fichier inattendu (image/svg+xml)" },
    ])("refuses $name", async ({ respond, reason }) => {
      fetchMock.mockImplementation(async () => respond());
      const onWarning = vi.fn();

      const [post] = await localizeLinkedinMedia([postWith(image("urn:li:image:A"))], { siteDirectory, baseUrl, onWarning });

      expect(post.images[0].url).toBeNull();
      expect(onWarning).toHaveBeenCalledWith(expect.stringContaining(reason));
      expect(await filesOfSite()).toEqual([]);
    });

    it("refuses an address that is not HTTPS, without requesting it", async () => {
      const onWarning = vi.fn();

      const [post] = await localizeLinkedinMedia([postWith(image("urn:li:image:A", "http://media.licdn.com/a.jpg"))], { siteDirectory, baseUrl, onWarning });

      expect(fetchMock).not.toHaveBeenCalled();
      expect(post.images[0].url).toBeNull();
      expect(onWarning).toHaveBeenCalledWith(expect.stringContaining("adresse non sécurisée"));
    });

    it("warns about a network failure, even when it is not an Error", async () => {
      fetchMock.mockRejectedValueOnce(new TypeError("fetch failed")).mockRejectedValueOnce("timeout");
      const onWarning = vi.fn();

      await localizeLinkedinMedia([postWith(image("urn:li:image:A"), image("urn:li:image:B"))], { siteDirectory, baseUrl, onWarning });

      expect(onWarning).toHaveBeenCalledWith(expect.stringContaining("urn:li:image:A : fetch failed ; urn:li:image:B : timeout"));
    });

    it("names the first images that failed and counts the others", async () => {
      fetchMock.mockImplementation(async () => new Response("", { status: 403 }));
      const onWarning = vi.fn();
      const images = Array.from({ length: 5 }, (_, index) => image(`urn:li:image:${index}`));

      await localizeLinkedinMedia([postWith(...images)], { siteDirectory, baseUrl, onWarning });

      const [message] = onWarning.mock.calls[0];
      expect(message).toContain("5 image(s) n'ont pas pu être copiées");
      expect(message).toContain("et 2 autre(s)");
      expect(message.match(/urn:li:image:\d : réponse 403/g)).toHaveLength(3);
    });

    it("does not warn when everything was copied", async () => {
      const onWarning = vi.fn();

      await localizeLinkedinMedia([postWith(image("urn:li:image:A"))], { siteDirectory, baseUrl, onWarning });

      expect(onWarning).not.toHaveBeenCalled();
    });

    it("gives the posts without images, and does not throw, when the folder of the site cannot be written", async () => {
      const notAFolder = join(siteDirectory, "fichier");
      await writeFile(notAFolder, "");
      const onWarning = vi.fn();

      const [post] = await localizeLinkedinMedia([postWith(image("urn:li:image:A"))], { siteDirectory: notAFolder, baseUrl, onWarning });

      expect(post.images[0].url).toBeNull();
      expect(onWarning).toHaveBeenCalledOnce();
    });

    it("keeps quiet when nobody listens to the warnings", async () => {
      fetchMock.mockImplementation(async () => new Response("", { status: 404 }));

      const [post] = await localizeLinkedinMedia([postWith(image("urn:li:image:A"))], { siteDirectory, baseUrl });

      expect(post.images[0].url).toBeNull();
    });
  });
});
