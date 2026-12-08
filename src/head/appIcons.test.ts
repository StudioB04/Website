// @vitest-environment node
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { translate } from "@/i18n";

interface ManifestIcon {
  src: string;
  sizes: string;
  type: string;
  purpose?: string;
}

const read = (file: string) => readFileSync(fileURLToPath(new URL(`../../${file}`, import.meta.url)));
const html = read("index.html").toString("utf8");
const manifest = JSON.parse(read("public/manifest.webmanifest").toString("utf8")) as {
  name: string;
  short_name: string;
  theme_color: string;
  background_color: string;
  icons: ManifestIcon[];
};

/** Width, height and colour type of a PNG, read from its header (colour types 4 and 6 have a transparency channel). */
function readPng(file: string) {
  const bytes = read(file);

  expect(bytes.subarray(1, 4).toString("ascii"), `${file} is a PNG`).toBe("PNG");

  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20), transparent: bytes[25] === 4 || bytes[25] === 6 };
}

const link = (rel: string) => new RegExp(`<link\\s[^>]*rel="${rel}"[^>]*href="([^"]*)"`).exec(html)?.[1];

describe("home screen icons and colours", () => {
  it("links the touch icon, the manifest and the theme colour from index.html", () => {
    expect(link("apple-touch-icon")).toBe("/apple-touch-icon.png");
    expect(link("manifest")).toBe("/manifest.webmanifest");
    expect(/<meta\s+name="theme-color"\s+content="(#[0-9a-f]{6})"/i.exec(html)?.[1]).toBe(manifest.theme_color);
  });

  it("gives iOS and macOS a 180 px touch icon without transparency, which they would paint black", () => {
    expect(readPng("public/apple-touch-icon.png")).toEqual({ width: 180, height: 180, transparent: false });
  });

  it("gives Android 192 px and 512 px icons, and a maskable one", () => {
    const sizes = manifest.icons.filter(icon => icon.purpose === undefined).map(icon => icon.sizes);
    const maskable = manifest.icons.filter(icon => icon.purpose === "maskable");

    expect(sizes).toEqual(["192x192", "512x512"]);
    expect(maskable).toHaveLength(1);
  });

  it("declares icons that exist, are PNG and have the size they announce", () => {
    for (const icon of manifest.icons) {
      const { width, height } = readPng(`public${icon.src}`);

      expect(icon.type).toBe("image/png");
      expect(`${width}x${height}`, icon.src).toBe(icon.sizes);
    }
  });

  it("names the app like the site, on the home screen of iOS and in the manifest", () => {
    const siteName = translate("fr", "site.name");

    expect(/<meta\s+name="apple-mobile-web-app-title"\s+content="([^"]*)"/.exec(html)?.[1]).toBe(siteName);
    expect(manifest.name).toBe(siteName);
    expect(manifest.short_name).toBe(siteName);
  });

  it("uses the same colour for the splash screen as for the browser bars", () => {
    expect(manifest.background_color).toBe(manifest.theme_color);
  });

  it("has a favicon.ico for the browsers that do not read the SVG, with 16, 32 and 48 px images", () => {
    const ico = read("public/favicon.ico");

    expect([ico.readUInt16LE(0), ico.readUInt16LE(2), ico.readUInt16LE(4)]).toEqual([0, 1, 3]);
  });
});
