/**
 * The text of a post as LinkedIn writes it ("little text format"): reserved characters are preceded by a `\`, a hashtag is written
 * `{hashtag|\#|Name}` and a mention `@[Name](urn:li:organization:123)`. Returns the text a reader sees on LinkedIn.
 */
export function getCommentaryText(commentary: string): string {
  return commentary
    .replace(/\{hashtag\|\\#\|([^}]*)\}/g, "#$1")
    .replace(/@\[([^\]]*)\]\(urn:li:[^)]*\)/g, "$1")
    .replace(/\\([\s\S])/g, "$1");
}
