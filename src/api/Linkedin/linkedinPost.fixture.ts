import type { LinkedinPost } from "./Linlkedin";

/**
 * Un post complet pour les tests : seuls les champs à vérifier sont à donner, tous les autres sont vides.
 *
 * @param fields Les champs du post. L'identifiant est obligatoire, l'adresse en est déduite.
 */
export function createLinkedinPost(fields: Partial<LinkedinPost> & Pick<LinkedinPost, "id">): LinkedinPost {
  return {
    url: `https://www.linkedin.com/feed/update/${fields.id}/`,
    text: "",
    publishedAt: "2026-11-24T10:30:00.000Z",
    createdAt: "2026-11-24T10:30:00.000Z",
    modifiedAt: "2026-11-24T10:30:00.000Z",
    isEdited: false,
    author: "urn:li:organization:2414183",
    visibility: "PUBLIC",
    isSponsored: false,
    images: [],
    video: null,
    document: null,
    article: null,
    poll: null,
    reshare: null,
    reactions: null,
    comments: null,
    statistics: null,
    ...fields,
  };
}
