/**
 * Le texte d'un post tel que LinkedIn l'écrit (« little text format ») : les caractères réservés y sont précédés d'un `\`, un hashtag s'écrit
 * `{hashtag|\#|Nom}` et une mention `@[Nom](urn:li:organization:123)`. Rend le texte qu'un lecteur voit sur LinkedIn.
 */
export function getCommentaryText(commentary: string): string {
  return commentary
    .replace(/\{hashtag\|\\#\|([^}]*)\}/g, "#$1")
    .replace(/@\[([^\]]*)\]\(urn:li:[^)]*\)/g, "$1")
    .replace(/\\([\s\S])/g, "$1");
}
