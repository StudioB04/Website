import { describe, expect, it } from "vitest";
import { getCommentaryText } from "./commentary";

describe("getCommentaryText", () => {
  it("leaves a plain text and its line breaks as they are", () => {
    expect(getCommentaryText("Nouveau stand\npour un salon")).toBe("Nouveau stand\npour un salon");
  });

  it("writes a hashtag as the reader sees it", () => {
    expect(getCommentaryText("Salon {hashtag|\\#|StudioB04} et {hashtag|\\#|Lille}")).toBe("Salon #StudioB04 et #Lille");
  });

  it("writes a mention as the name only", () => {
    expect(getCommentaryText("Merci @[AdSystem](urn:li:organization:123) et @[Marie Dupont](urn:li:person:abc)")).toBe("Merci AdSystem et Marie Dupont");
  });

  it("removes the backslash that protects a reserved character, and keeps the character", () => {
    expect(getCommentaryText("Prix \\(HT\\) : 100 \\* 2 \\\\ \\#1")).toBe("Prix (HT) : 100 * 2 \\ #1");
  });

  it("does not touch a text with $ signs, <, or an address", () => {
    expect(getCommentaryText("Prix : $& 100 € </script> https://example.com/a?b=1")).toBe("Prix : $& 100 € </script> https://example.com/a?b=1");
  });

  it("keeps the brackets of something that is not a mention", () => {
    expect(getCommentaryText("[sic] et @[sans urn](x)")).toBe("[sic] et @[sans urn](x)");
  });

  it("gives an empty text for an empty text", () => {
    expect(getCommentaryText("")).toBe("");
  });
});
