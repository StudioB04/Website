// @vitest-environment node
import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { LinkedinAsset } from "@/api";
import { createLinkedinData, createLinkedinPost } from "@/api/Linkedin/linkedinPost.fixture";
import { LINKEDIN_MEDIA_CONCURRENCY, LINKEDIN_MEDIA_FOLDER, localizeLinkedinMedia } from "./linkedinMedia";

const fetchMock = vi.fn<typeof fetch>();
const baseUrl = "/Website/";

let siteDirectory: string;

const batch = (results: Record<string, LinkedinAsset>) => ({ results, statuses: {}, errors: {} });
const imagesOf = (...ids: string[]) =>
  batch(Object.fromEntries(ids.map(id => [`urn:li:image:${id}`, { downloadUrl: `https://media.licdn.com/${id}`, altText: "Un stand" }])));
const dataWith = (images = imagesOf("A")) => createLinkedinData([createLinkedinPost({ id: "urn:li:share:1" })], { images });
const imageResponse = (bytes = "octets", type: string | null = "image/jpeg") =>
  new Response(Buffer.from(bytes), { headers: type ? { "content-type": type } : {} });
const filesOfSite = () => readdir(join(siteDirectory, LINKEDIN_MEDIA_FOLDER)).catch(() => []);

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
  it("downloads each image into the images folder of the site, named after its URN, without the token", async () => {
    fetchMock.mockImplementation(async () => imageResponse("contenu de l'image"));

    await localizeLinkedinMedia(dataWith(imagesOf("C4E1-a_b")), { siteDirectory, baseUrl });

    expect(await filesOfSite()).toEqual(["image-C4E1-a_b.jpg"]);
    expect(await readFile(join(siteDirectory, LINKEDIN_MEDIA_FOLDER, "image-C4E1-a_b.jpg"), "utf-8")).toBe("contenu de l'image");
    expect(String(fetchMock.mock.calls[0][0])).toBe("https://media.licdn.com/C4E1-a_b");
    expect(fetchMock.mock.calls[0][1]?.headers).toBeUndefined();
  });

  it("replaces only the address of the images, under the base path of the site", async () => {
    const data = dataWith();

    const localized = await localizeLinkedinMedia(data, { siteDirectory, baseUrl });

    expect(localized).toEqual({ ...data, images: batch({ "urn:li:image:A": { downloadUrl: "/Website/images/linkedin/image-A.jpg", altText: "Un stand" } }) });
  });

  it("does the same for the thumbnail of a video", async () => {
    const data = createLinkedinData([], { videos: batch({ "urn:li:video:V": { thumbnail: "https://media.licdn.com/v", duration: 1234 } }) });

    const localized = await localizeLinkedinMedia(data, { siteDirectory, baseUrl });

    expect(await filesOfSite()).toEqual(["video-V-thumbnail.jpg"]);
    expect(localized.videos?.results["urn:li:video:V"]).toEqual({ thumbnail: "/Website/images/linkedin/video-V-thumbnail.jpg", duration: 1234 });
  });

  it("does not modify the data it receives", async () => {
    const data = dataWith();
    const before = structuredClone(data);

    await localizeLinkedinMedia(data, { siteDirectory, baseUrl });

    expect(data).toEqual(before);
  });

  it("asks nothing, and gives the data as it is, when there is no image to copy", async () => {
    const data = createLinkedinData([createLinkedinPost({ id: "urn:li:share:1" })], { images: batch({ "urn:li:image:A": { altText: "Sans adresse" } }) });

    expect(await localizeLinkedinMedia(data, { siteDirectory, baseUrl })).toEqual(data);
    expect(await localizeLinkedinMedia(createLinkedinData([]), { siteDirectory, baseUrl })).toEqual(createLinkedinData([]));
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([
    { type: "image/png", file: "image-A.png" },
    { type: "image/gif", file: "image-A.gif" },
    { type: "image/webp", file: "image-A.webp" },
    { type: "image/avif", file: "image-A.avif" },
    { type: "IMAGE/JPEG; charset=binary", file: "image-A.jpg" },
  ])("gives the file the extension of its type $type", async ({ type, file }) => {
    fetchMock.mockImplementation(async () => imageResponse("x", type));

    await localizeLinkedinMedia(dataWith(), { siteDirectory, baseUrl });

    expect(await filesOfSite()).toEqual([file]);
  });

  describe("an image that cannot be copied", () => {
    it.each([
      { name: "its address is not secure", respond: () => imageResponse(), url: "http://media.licdn.com/A", reason: "adresse non sécurisée" },
      { name: "the server refuses", respond: () => new Response("", { status: 403 }), reason: "réponse 403" },
      { name: "it is an SVG", respond: () => imageResponse("<svg/>", "image/svg+xml"), reason: "type de fichier inattendu (image/svg+xml)" },
      { name: "the server does not say what it is", respond: () => imageResponse("x", null), reason: "type de fichier inattendu (inconnu)" },
    ])("loses its address when $name, and the build goes on with a warning", async ({ respond, url, reason }) => {
      fetchMock.mockImplementation(async () => respond());
      const data = dataWith(batch({ "urn:li:image:A": { downloadUrl: url ?? "https://media.licdn.com/A", altText: "Un stand" } }));
      const onWarning = vi.fn();

      const localized = await localizeLinkedinMedia(data, { siteDirectory, baseUrl, onWarning });

      expect(localized.images?.results["urn:li:image:A"]).toEqual({ downloadUrl: undefined, altText: "Un stand" });
      expect(await filesOfSite()).toEqual([]);
      expect(onWarning).toHaveBeenCalledOnce();
      expect(onWarning).toHaveBeenCalledWith(expect.stringContaining(`image-A : ${reason}`));
    });

    it("does not stop the others, and says it once for all of them", async () => {
      fetchMock.mockImplementation(async input => (String(input).endsWith("/B") ? new Response("", { status: 500 }) : imageResponse()));
      const onWarning = vi.fn();

      const localized = await localizeLinkedinMedia(dataWith(imagesOf("A", "B", "C")), { siteDirectory, baseUrl, onWarning });

      expect(await filesOfSite()).toEqual(["image-A.jpg", "image-C.jpg"]);
      expect(localized.images?.results["urn:li:image:B"].downloadUrl).toBeUndefined();
      expect(onWarning).toHaveBeenCalledOnce();
      expect(onWarning).toHaveBeenCalledWith(expect.stringMatching(/^1 image\(s\) n'ont pas pu être copiées/));
    });

    it("keeps quiet, and still copies the others, when nobody listens to the warnings", async () => {
      fetchMock.mockImplementation(async input => (String(input).endsWith("/B") ? new Response("", { status: 500 }) : imageResponse()));

      await localizeLinkedinMedia(dataWith(imagesOf("A", "B")), { siteDirectory, baseUrl });

      expect(await filesOfSite()).toEqual(["image-A.jpg"]);
    });

    it("warns with the reason when the network fails, even when it is not an Error", async () => {
      fetchMock.mockRejectedValueOnce(new TypeError("fetch failed")).mockRejectedValueOnce("timeout");
      const onWarning = vi.fn();

      await localizeLinkedinMedia(dataWith(imagesOf("A", "B")), { siteDirectory, baseUrl, onWarning });

      expect(onWarning).toHaveBeenCalledWith(expect.stringContaining("image-A : fetch failed ; image-B : timeout"));
    });
  });

  it("downloads a few images at a time, not all at once", async () => {
    let running = 0;
    let peak = 0;
    fetchMock.mockImplementation(async () => {
      peak = Math.max(peak, ++running);
      await new Promise(resolve => setTimeout(resolve, 5));
      running--;
      return imageResponse();
    });
    const ids = Array.from({ length: LINKEDIN_MEDIA_CONCURRENCY * 3 }, (_, index) => `I${index}`);

    await localizeLinkedinMedia(dataWith(imagesOf(...ids)), { siteDirectory, baseUrl });

    expect(peak).toBe(LINKEDIN_MEDIA_CONCURRENCY);
    expect(await filesOfSite()).toHaveLength(ids.length);
  });
});
