![Claude Code](https://img.shields.io/badge/Claude%20Code-%23D97757.svg?style=for-the-badge&logo=claudecode&logoColor=white)
![NodeJS](https://img.shields.io/badge/node.js-%236DA55F.svg?style=for-the-badge&logo=node.js&logoColor=white)
![Vite](https://img.shields.io/badge/vite-%23646CFF.svg?style=for-the-badge&logo=vite&logoColor=white)
![React](https://img.shields.io/badge/react-%2320232a.svg?style=for-the-badge&logo=react&logoColor=%2361DAFB)
![React Router](https://img.shields.io/badge/React_Router-%23CA4245.svg?style=for-the-badge&logo=react-router&logoColor=white)
![TailwindCSS](https://img.shields.io/badge/tailwindcss-%2338B2AC.svg?style=for-the-badge&logo=tailwind-css&logoColor=white)
![Netlify](https://img.shields.io/badge/netlify-%23000000.svg?style=for-the-badge&logo=netlify&logoColor=#00C7B7)

# Site StudioB04

Site vitrine bilingue (français / anglais) de StudioB04.
Pile : React 19, TypeScript, React Router, Tailwind 4 et le design system `@studio_b04/ds`.
Chaque page est rendue en HTML sur le serveur à chaque demande (SSR, une fonction Netlify), puis hydratée dans le navigateur.

## Prérequis

- Node ≥ 22.22
- npm
- `@studio_b04/ds` ^0.1.11 (thème Tailwind depuis la 0.1.6 ; icônes affichables depuis la 0.1.8, voir « Limites connues »)

## Démarrage

```bash
npm install
npm run dev
```

Le site est alors sur http://localhost:5173, et aussi sur le réseau local (`vite --host`).

## Commandes

| Commande                            | Rôle                                                                          |
| ----------------------------------- | ----------------------------------------------------------------------------- |
| `npm run dev`                       | Serveur de développement (Vite), avec les posts LinkedIn si `.env` a le jeton |
| `npm run build`                     | Build client (`dist/client`) puis fonction serveur (`netlify/functions`)      |
| `npx netlify dev --dir dist/client` | Après `npm run build` : sert le site avec le runtime des fonctions Netlify    |
| `npm test`                          | Tests unitaires, une seule exécution (Vitest)                                 |
| `npm run test:watch`                | Tests unitaires en mode watch                                                 |
| `npm run typecheck`                 | Vérification TypeScript                                                       |
| `npm run deploy:preprod`            | Déploie la préprod sur Netlify, depuis `main` (voir « Hébergement »)          |
| `npm run deploy:prod`               | Déploie la production sur Netlify, depuis `main`, après confirmation          |

Le CLI de Netlify (`netlify dev`, `netlify deploy`) est téléchargé par `npx` au besoin : ce n'est pas une dépendance du projet.

## Comment ça marche

**Sur le serveur**, une fonction Netlify (`src/server/site.ts`) répond à toute adresse qui n'est pas un fichier du CDN (`assets/`, images, icônes, `manifest.webmanifest`). Pour chaque demande, `createHandler` (`src/server/handler.ts`) :

- sert `/robots.txt`, `/sitemap.xml` (pas de sitemap en préprod, voir plus bas) et l'API `/api/linkedin-posts` (les posts LinkedIn, une page à la fois : voir « Actualités ») ;
- redirige (301) une adresse avec slash final vers la même adresse sans slash (`/mentions-legales/` → `/mentions-legales`) ;
- choisit la langue du visiteur (cookie `lang`, puis `Accept-Language`, puis français), appelle `render(url, langue)` (`src/server/render.tsx`, le rendu statique de React 19 avec un `StaticRouter`), insère le HTML et le `<head>` dans le modèle `index.html` et renvoie la page, avec le statut 200, ou 404 pour une adresse sans page ;
- ajoute les en-têtes de cache : le CDN de Netlify garde la page 5 minutes, puis la resert périmée jusqu'à 24 h pendant qu'elle se met à jour, avec une copie par langue du visiteur (`Netlify-Vary: language=fr|en,cookie=lang`).

**Au build**, `npm run build` enchaîne deux étapes :

1. `build:client` compile le code du navigateur dans `dist/client`. Le fichier `index.html` sert de modèle, avec trois repères : `<!--app-head-->`, `<!--app-html-->` et `<!--app-data-->`.
2. `build:function` compile `src/server/site.ts` en un seul fichier autonome, `netlify/functions/site.js` (le modèle y est embarqué), puis supprime `dist/client/index.html` : sinon le CDN servirait ce modèle vide à la place de la fonction pour `/`.

Le handler ne dépend ni de Netlify ni de React (tout lui est injecté) : il est testé avec un faux `render` et de faux posts dans `src/server/handler.test.ts`.

**Dans le navigateur**, `src/main.tsx` hydrate le HTML existant. Ensuite, la navigation passe par React Router : aucune page n'est rechargée. `MainLayout` est une route de layout unique (`<Route element={<MainLayout />}>` dans le composant `Router`, les pages s'affichent dans son `<Outlet />`) : l'en-tête, le pied de page et leur état restent en place d'une page à l'autre, y compris au changement de langue (un test le vérifie). Un état global qui doit survivre à la navigation (un toast, par exemple) peut donc vivre dans `MainLayout` ou dans `App.tsx`, au-dessus de `<Router />`. Seul un rafraîchissement du navigateur ou la saisie d'une adresse recharge le site.

**En développement**, la page est rendue uniquement dans le navigateur, sans le serveur Node : les balises SEO du `<head>` n'y sont pas injectées. La page Actualités a ses posts quand `.env` contient le jeton LinkedIn : un plugin de Vite répond à `/api/linkedin-posts` (voir « Actualités »). Pour voir le résultat réel, utiliser `npm run build` puis `npx netlify dev --dir dist/client` (http://localhost:8888).

## URL et langues

**Chaque page a une seule adresse, la même dans les deux langues** : il n'y a ni préfixe `/en/` ni adresse traduite. La langue ne vient pas de l'adresse mais du visiteur : le cookie `lang` s'il existe (posé quand le visiteur choisit une langue avec le bouton de langue), sinon la langue du navigateur (`Accept-Language`), sinon le français. Aucune redirection ne dépend de la langue. Une adresse n'a pas de slash final : `/mentions-legales/` est redirigée (301) vers `/mentions-legales`.

| Page             | Route (`Routes`)   | Adresse                   |
| ---------------- | ------------------ | ------------------------- |
| Accueil          | `Routes.Home`      | `/`                       |
| Numérique        | `Routes.Web`       | `/numerique`              |
| Impression       | `Routes.Print`     | `/impression`             |
| Enseignes        | `Routes.Enseignes` | `/enseignes-signaletique` |
| Salons           | `Routes.Salons`    | `/salons-plv`             |
| Actualités       | `Routes.Blog`      | `/actualites`             |
| Mentions légales | `Routes.Legal`     | `/mentions-legales`       |

Sept pages pour l'instant. Numérique, Impression, Enseignes et Salons (`Web`, `Print`, `Enseignes`, `Salons` dans `src/pages`) sont des pages provisoires, avec un seul `<div>` de texte. Les adresses sont écrites en français pour les deux langues. Toute adresse qui n'est pas dans ce tableau affiche la page 404, y compris les anciennes (`/en/…`, `/legal/`) : le site n'était pas encore en ligne, aucune redirection n'est prévue.

**Un enum, pas de découverte.** `src/router/Routes.enum.ts` liste les pages avec leur adresse (`Routes.Legal` vaut `"/mentions-legales"`) : on s'en sert directement comme cible d'un lien (`<Link to={Routes.Legal}>`, `href={Routes.Home}`). Le nom du membre donne aussi la clé du bloc de textes de la page dans les JSON, en camelCase (`Legal` → `pages.legal`, `getPageKey`). Le composant de chaque page est associé à son adresse par une `<Route path={Routes.<Nom>} element={<<Nom> />} />` dans `src/router/Router/Router.tsx` (rien ne vérifie qu'un membre a sa `<Route>` : sans elle, l'adresse affiche la 404). Le même fichier fournit `findRoute(pathname)` (la route d'une adresse, avec ou sans slash final, sinon `null`), `isCurrentPage(route, pathname)` (pour `aria-current="page"` : le `pathname` vient de `useLocation()`) et `getPageKey`. Des tests vérifient que les adresses sont uniques et bien formées, qu'aucune ne commence par un code de langue et que chaque route a son `pageTitle` dans les deux langues et une description (la sienne, sinon celle de l'accueil).

**La langue du visiteur.** Le serveur lit le cookie, puis `Accept-Language` (`resolveLocale`, `src/i18n/preference.ts`), rend la page dans cette langue et la donne au navigateur dans le script `page-data` (`locale`), que celui-ci relit pour hydrater le même HTML. `src/App.tsx` garde la langue dans un état. Le bouton de langue (`LanguageButton`, dans le panneau de réglages) appelle `setLocale` : le cookie `lang` est écrit (un an, `SameSite=Lax`, par le navigateur) et la page change de langue sans changer d'adresse, sans remonter en haut et sans déplacer le focus. Le cookie vient d'un choix explicite du visiteur, jamais d'une simple visite.

**Ce que ce choix implique.** Google recommande une adresse par langue plutôt qu'un cookie ou la langue du navigateur, et son robot n'envoie pas de langue : les moteurs de recherche ne voient que le français, il n'y a pas de `hreflang`, et la version anglaise ne sera pas indexée (choix du propriétaire le 8 décembre : l'option la plus simple). Un lien partagé s'ouvre dans la langue de celui qui le reçoit, et le changement de langue demande JavaScript. Une page dépend du cookie et de `Accept-Language` : le CDN de Netlify en garde une copie par langue (`Netlify-Vary`, voir « Cache »).

## Textes et traductions

Tous les textes sont dans `src/i18n/locales/fr.json` et `src/i18n/locales/en.json`, qui doivent avoir exactement les mêmes clés et les mêmes `{{paramètres}}` (un test le vérifie ; TypeScript ne le fait plus). Ils ont trois blocs :

- `site` : `site.name`, le nom du site (balises du `<head>`) ;
- `common` : les textes partagés par les layouts : `skiplinks.{header,main,footer}` (liens d'évitement), `main-menu.title` (nom du menu principal), `buttons.{scroll-to-top,back-to-home}`, `languageSwitcher` (nom du choix de langue) et `settings` (`title` du panneau de réglages, `theme.{title,light,dark,system}` pour le choix du thème) ;
- `pages` : un bloc par page, dont la clé est le nom de sa route de `Routes` en camelCase (`"home"`, `"legal"`, `"web"`), avec `pageTitle` et `description` (le `<head>` : le `pageTitle` s'écrit sans le nom du site, qui est ajouté dans le code, voir « SEO »), `heading` (le `h1`, quand il diffère du `title` : `legal`) et `link` (le libellé du menu). Le bloc `error` (`pageTitle` et `title` avec `{{status}}`, `text`) est prévu pour les pages d'erreur.

Les composants lisent les textes avec la fonction `t`, qui prend la clé (le chemin dans le JSON, séparé par des points) et, au besoin, les valeurs à insérer :

```tsx
const { t } = useI18n();

t("common.buttons.back-to-home"); // "Retour à l'accueil"
t(`pages.${page}.link`); // clé construite : aucune vérification à la compilation
```

Dans le JSON, un paramètre s'écrit `{{nom}}` (`"Erreur {{status}}."`) et `t("la.cle", { status: 404 })` le remplace. Les clés ne sont plus typées (`MessageKey` est un simple `string`) : une faute de frappe ne se voit pas à la compilation. Une clé introuvable à l'exécution renvoie la clé elle-même, ce qui la rend visible dans la page. Un marqueur sans valeur correspondante reste tel quel (`{{nom}}`).

- `translate(locale, key, params)`, exportée par `@/i18n`, fait la même chose sans React (utilisée pour les balises du `<head>`, voir `src/head/index.ts`).
- `findMessage(locale, key)` renvoie le texte, ou `undefined` s'il n'existe pas (là où `translate` renvoie la clé) : c'est ce qui sert à lire le libellé d'une page (`heading`, `link`, `title`), qui peut être absent.
- `useI18n()` renvoie aussi `locale`, `setLocale` (change la langue de la page ; `App` y écrit le cookie `lang`) et `messages` (le dictionnaire complet).
- Les dates s'écrivent avec `new Intl.DateTimeFormat(locale, { dateStyle: "long", timeZone: "Europe/Paris" })` (`LinkedinPost` : « 24 novembre 2026 », « November 24, 2026 ») : la langue **et** le fuseau sont fixés, sinon le serveur (Node) et le navigateur écriraient deux textes différents et l'hydratation échouerait. Il n'y a plus de `formatDate` dans `@/i18n`.

Les pages d'erreur (`src/components/ErrorPage/ErrorPage.tsx`, un composant : elle n'a pas d'adresse) lisent `pages.notFound` et `pages.serverError` (`heading`, `intro`), ainsi que `common.buttons.back-to-home` pour le lien de retour. Les fichiers de langue n'ont pour l'instant que le bloc `pages.error` : tant que les deux ne sont pas rapprochés, ces pages affichent les clés à la place des textes, et la 404 n'a ni titre ni description propres dans le `<head>`.

Les pages `Home` et `Legal` n'affichent que du lorem ipsum (et, pour `Legal`, son titre et sa description lus dans le JSON). Restent aussi écrits en dur : le bouton « On s'apelle ? » et le libellé « Open main menu » de `MainNavigation`, et le texte de `SubFooter` (non affiché). Les anciens textes des pages retirées, dont les mentions légales avec leurs `[À compléter]`, sont dans l'historique git.

## SEO

`src/head/index.ts` génère, pour chaque page rendue : titre, description, URL canonique (la même dans les deux langues : pas de `hreflang`), Open Graph (`og:locale` suit la langue), et JSON-LD sur l'accueil. La page 404 est en `noindex`, ainsi que toutes les pages de la préprod (voir « Préproduction »). Le titre de l'onglet est le `pageTitle` de la page suivi de ` | StudioB04` : le nom du site est ajouté une seule fois, dans `getPageMeta` (`src/head/index.ts`), donc aussi bien dans le `<title>` pré-rendu que dans `document.title` côté navigateur (`Accueil | StudioB04`, `Erreur 404 | StudioB04` pour une adresse inconnue). Le `title` du bloc n'est pas celui du `<head>`. Côté navigateur, `Router` met à jour le titre, la description et l'attribut `lang` à chaque changement de page ou de langue. Le reste du `<head>` (canonical, Open Graph, `robots`, JSON-LD) n'est écrit qu'au build et ne suit pas la navigation sans rechargement : chaque adresse a son propre HTML pré-rendu, c'est lui que lisent les moteurs de recherche.

## Accessibilité

- Trois liens d'évitement (`SkipLink` du design system, textes traduits dans `common.skiplinks`) vers l'en-tête (`#header`), le contenu (`#main`) et le pied de page (`#footer`), placés avant l'en-tête : chaque ancre doit correspondre à un `id` présent dans la page (un test le vérifie). Repères de page : `banner` (`header`), `main` et `contentinfo` (`footer`).
- Le menu principal (`MainNavigation`) est une `<nav>` nommée (`common.main-menu.title`) dont le lien de la page affichée porte `aria-current="page"` (`isCurrentPage`). Sur petit écran, il se range dans une fenêtre (`Dialog` du design system) ouverte par un bouton, et se referme au choix d'une page. Au survol ou au focus clavier d'un lien, un fond unique glisse d'un lien à l'autre (`::after` de la liste, positionné par ancrage CSS ; si le navigateur ne gère pas l'ancrage, le fond reste sur le lien lui-même).
- Un fil d'Ariane (`Breadcrumb`, avant le contenu de `main`) est généré à partir de l'adresse : l'accueil (icône, nommée par `common.breadcrumb.home`), puis la page courante en `aria-current="page"`. C'est une `<nav>` nommée (`common.breadcrumb.title`). Il n'apparaît ni sur l'accueil ni sur la 404. Le libellé d'une page est son `heading` (celui du `h1`), sinon son `link` (celui du menu), sinon son `title`.
- Le bouton « retour en haut » est hors de l'ordre de tabulation et de l'arbre d'accessibilité tant qu'il est caché (`inert`) ; il a un `title` et un texte pour lecteur d'écran traduits (`common.buttons.scroll-to-top`).
- Un lien interne qui s'affiche comme le `Link` ou le `Button` du design system passe par `InternalLink`, avec une adresse de `Routes` : `<InternalLink href={Routes.Legal} label="…" />` pour un lien, `<InternalLink as="button" href={Routes.Home} label="…" />` pour l'apparence d'un bouton. C'est le `Link` (`as="link"`, par défaut) ou le `Button` (`as="button"`) du design system, avec les mêmes propriétés (`label`, `variant`, `iconStart`…) sauf `external`, qui mènent à une page du site par une navigation interne, sans rechargement ; un `Link` ou un `Button` du design system avec un `href` interne rechargerait la page. Les liens à la mise en page propre (le logo de l'en-tête et le menu principal) utilisent le `Link` de React Router, avec une adresse de `Routes`. Un `<a href="/…">` ou un chemin écrit en dur sont à proscrire. Une adresse externe, comme les ancres (`#main`) et les liens `mailto:` et `tel:`, reste libre : on utilise alors directement le `Link` ou le `Button` du design system, avec `external` pour une adresse externe. `LanguageButton` est un bouton qui change la langue de la page sans changer d'adresse, et signale la langue par `lang`.
- Anneau de focus visible sur tous les éléments, fourni par le reset du design system.
- Après une navigation, la page remonte en haut (pas au premier chargement, pas au changement de langue). Le focus n'est pas déplacé.
- Attribut `lang` sur chaque bouton du sélecteur de langue.

## Styles

Tailwind 4 est branché par le plugin Vite `@tailwindcss/vite`. `src/styles/global.css`, importé par `App.tsx`, contient dans l'ordre :

1. `@layer base, properties, theme, fonts, utilities, components;` : déclare l'ordre des couches, de sorte que les classes utilitaires de Tailwind l'emportent sur le reset et les styles du design system
2. `@studio_b04/ds/styles` dans `layer(base)` : jetons CSS (`--ds-*`), clair/sombre
3. `@studio_b04/ds/reset` dans `layer(base)` : reset du design system (couleurs du `body`, anneau de focus `:focus-visible`)
4. `tailwindcss` dans `layer(theme)`
5. `@studio_b04/ds/tailwind-theme` dans `layer(theme)` : le thème Tailwind du design system
6. `@layer fonts { :root { --ds-font-family-sans: "Red Hat Display", sans-serif; } }` : la police du site
7. un bloc `:root` (`font-size: 16px`, fond `--ds-bg-tertiary`, `scroll-behavior: smooth`) et un bloc `#root` : le conteneur nommé `screen` (`container-type: inline-size`), d'au moins `100dvh` de haut, de `100dvw` de large au plus `1920px` (centré), avec `overflow-x: clip`

**Police :** Red Hat Display est chargée par les balises `<link>` de `index.html` (deux `preconnect` et la feuille de style Google Fonts), et non par un `@import` dans le CSS : Tailwind insère les imports locaux dans le fichier, or un `@import` distant doit précéder toute règle, sinon le build échoue (« @import statements must precede all other statements »).

**CSS des layouts :** chaque layout a son fichier à côté du composant (`Header/Header.css`, `MainLayout/MainLayout.css`…), importé par le composant. Un fichier CSS est compilé seul : pour y utiliser `@apply` avec un utilitaire qui dépend du thème (`container`, `p-lg`, `text-brand`…), il faut commencer par `@reference "@/styles/global.css";`, sinon `@apply container` ne produit que `width: 100%`, sans les points de rupture. Cette ligne n'ajoute aucun CSS. Les points de rupture du thème sont `sm` 37,5 rem, `md` 61,25 rem, `lg` 75 rem et `xl` 112,5 rem (ils remplacent ceux de Tailwind) ; à la main, on écrit `@media screen and (width > 61.25rem)` avec un commentaire `/* md */`. Dans VS Code, `.vscode/settings.json` règle `css.lint.unknownAtRules` sur `ignore` pour ne pas signaler `@apply` et `@reference`.

**`MainLayout.css` :** la page entière défile (c'est la fenêtre, non plus une zone interne). `.main-layout` est une colonne d'au moins `100dvh` : `header.main-layout__header`, `main.main-layout__inner` (le panneau arrondi) puis `footer.main-layout__footer`. Les tailles, marges et rayons dépendent du point de rupture (variables `--main-layout-*` : l'en-tête mesure 4, 5, 6 puis 7 rem au repos). Deux animations suivent le défilement de la page, avec `animation-timeline: scroll(root block)` dans un `@supports (animation-timeline: scroll())` (sans prise en charge, rien ne bouge) :

- l'en-tête, collé en haut (`position: sticky`), rétrécit (`shrink-header` : de 4-7 rem à 3-4 rem selon le point de rupture), prend une ombre, une bordure et une légère inclinaison ;
- le fond de points est le `::before` de `main.main-layout__inner` : un calque `position: sticky` qui reste en place pendant le défilement et s'efface (`opacity` de 0,3 à 0) avec un effet de parallaxe (`parallax-dots`) sur les 350 premiers pixels (`--fade-distance`).

Le bouton « retour en haut » (`.main-layout__inner__top-button`) est fixe, au-dessus du pied de page (`bottom: var(--footer-height)`) ; la classe `--visible` le fait apparaître quand la page est défilée de plus de 400 px. `MainLayout` écrit la hauteur de l'en-tête, de `main` et du pied de page dans `--header-height`, `--main-height` et `--footer-height` (sur `<html>`, `setHTMLCustomProp`), que les CSS des layouts réutilisent.

**`GlassBlock` :** composant d'habillage « verre dépoli » (`src/components/GlassBlock`) : un bloc arrondi, translucide et flouté (`backdrop-filter`), `div` par défaut ; la propriété `as` choisit une autre balise (`<GlassBlock as="section">`) et les autres propriétés HTML passent à l'élément.

**Réglages :** le bouton fixe sur le bord de la page (`SettingsPanel`, rendu par `MainLayout`) ouvre un dialog qui contient `LanguageButton` (un bouton par autre langue, qui change la langue de la page sans changer d'adresse) et `ThemeSwitcher` (clair, sombre ou système). Le thème est géré par `useTheme()` (`src/components/ThemeSwitcher/useTheme.ts`, utilisé seulement par `ThemeSwitcher`) : l'attribut `data-ds-theme` de `<html>` (absent pour « système »), mémorisé dans `localStorage` ; un petit script en ligne de `index.html` le repose avant le premier affichage pour éviter un clignotement.

Classes issues du thème : `bg-secondary`, `text-secondary`, `text-brand`, `border-primary`, `text-title-xl`, `leading-title-xl`, `rounded-lg`, etc. L'espacement est basé sur `--ds-spacing-unit` (0,5 rem) : `p-3` = 1,5 rem. Le thème supprime la palette Tailwind par défaut (`--color-*: initial`) : seules les couleurs du design system existent. Pour une valeur sans classe, utiliser un jeton en valeur arbitraire : `bg-(--ds-bg-inverse)`, `text-(color:--ds-text-inverse)`.

Par défaut, le site suit le réglage clair/sombre du système, uniquement en CSS : les jetons du design system (`@studio_b04/ds/styles`) changent de valeur selon `prefers-color-scheme`, le reset applique `--ds-bg-primary` et `--ds-text-primary` au `body`, et le thème Tailwind pointe vers ces mêmes jetons, d'où l'absence de variante `dark:`. Le choix « clair » ou « sombre » du dialog des réglages pose l'attribut `data-ds-theme` sur `<html>` (voir « Réglages » plus haut) ; `index.html` déclare `<meta name="color-scheme" content="light dark">` pour que les contrôles natifs suivent aussi.

## Tests

Vitest, jsdom et Testing Library. Les tests sont à côté du code (`*.test.ts(x)`). Ils couvrent les routes (`Routes.enum.test.ts` : `Routes`, `findRoute`, `isCurrentPage`, `getPageKey`), la langue du visiteur (`src/i18n/preference.test.ts` : cookie, `Accept-Language`), les fichiers de langue (mêmes clés et mêmes paramètres en français et en anglais, `translate`, `findMessage`), le `<head>` (SEO), `MainLayout` (`src/layouts/MainLayout/MainLayout.test.tsx` : les trois repères, les liens d'évitement, le layout qui reste monté entre deux pages, les variables `--header-height`, `--main-height` et `--footer-height`, le bouton « retour en haut » : seuil de 400 px, `inert`, clic, arrêt de l'écoute au démontage), `GlassBlock` (balise `as`, classes, propriétés transmises), l'application (lien d'évitement, chaque adresse de `Routes` dans chaque langue, accueil à la racine, page 404, bouton de langue, remontée en haut après navigation), les pages d'erreur (`ErrorPage.test.tsx` : textes 404 et 500 dans chaque langue ; `ErrorBoundary.test.tsx` et `Router.test.tsx` : une page qui plante affiche la 500 dans le layout, sans toucher aux autres pages ) et le pré-rendu serveur (`src/server/render.test.tsx`, exécuté sans jsdom), le démarrage dans le navigateur (`src/main.test.tsx` : `createRoot` sur une page vide, hydratation sans écart du HTML pré-rendu, y compris la page Actualités avec ses posts), la route des posts (`src/server/handler.test.ts` : paramètres, statuts), la lecture de LinkedIn (`src/api/Linkedin/Linkedin.test.ts` : requêtes, type, date, texte et hashtags du post, images et vidéos en cascade, post d'origine des reposts, version de l'API, échecs, pagination), la page Actualités (`Blog.test.tsx`, `useLinkedinPosts.test.tsx`, `LinkedinPost.test.tsx` : première page, « Voir plus », posts gardés en mémoire, dates revenues du JSON, focus, échec, images), `InternalLink` (pour `as="link"` et `as="button"` : adresse telle quelle, propriétés du design system, navigation sans rechargement, `onClick` qui empêche la navigation ; `external` refusé par le type), le fil d'Ariane (`breadcrumb.test.ts` : le chemin et les libellés d'une page ; `Breadcrumb.test.tsx` : langue, navigation sans rechargement), et le mode préprod (`noindex`).

Les textes attendus par les tests des pages d'erreur et de `MainLayout` sont lus avec `translate()` et `dictionaries` plutôt qu'écrits en dur : ils suivent donc les fichiers de langue (mais ne détectent pas une clé absente, qui s'affiche telle quelle des deux côtés). `src/setup-tests.ts` nettoie le DOM après chaque test et remplace `matchMedia`, absente de jsdom, par un stub (aucune requête ne correspond : écran étroit) ; `MainNavigation` en a besoin, via `useWindowSize` du design system. Un test qui veut un écran large remplace ce stub avec `vi.stubGlobal("matchMedia", …)`. Pas encore de test pour `MainNavigation`, `Header` ni `Footer`.

**Avant chaque commit**, `scripts/hooks/pre-commit` vérifie que le `package-lock.json` indexé ne pointe que vers `registry.npmjs.org` (sinon, un registre privé s'est glissé dans la config npm : le `.npmrc` du projet fixe le registre public, ce contrôle rattrape un oubli), puis lance `npm test` (une trentaine de secondes) : un contrôle ou un test qui échoue annule le commit. `git commit --no-verify` saute le contrôle, à éviter. Le hook est branché par `npm install` (script `prepare` : `git config core.hooksPath scripts/hooks`) ; après un clone fait sans `npm install`, lancer `npm run prepare`. Les clients Git à interface graphique (VS Code, GitHub Desktop) n'ont pas toujours `npm` dans leur PATH : si le commit répond « npm: command not found », committer depuis le terminal.

## Structure

```
index.html                  modèle HTML du build (repères <!--app-head-->, <!--app-html--> et <!--app-data-->, police Red Hat Display, color-scheme)
public/                     favicon (SVG et .ico), icônes de l'écran d'accueil (apple-touch-icon.png, icon-192/512.png, icon-maskable-512.png), manifest.webmanifest, images
src/server/handler.ts       le serveur : robots, sitemap, /api/linkedin-posts, redirections, rendu des pages, cache (et ses tests)
src/server/render.tsx       render(url, langue) : le rendu statique d'une page (HTML, <head>, données, langue, statut), appelé par le handler (et ses tests)
src/server/site.ts          l'entrée de la fonction Netlify
netlify.toml                dossier publié, dossier de la fonction et Node 24 (sa commande de build ne sert que si Netlify construit)
scripts/deploy/deploy.ts    npm run deploy:preprod et deploy:prod : vérifie Git, construit, envoie avec le CLI de Netlify (et ses tests)
scripts/linkedinDevApi/     plugin Vite de npm run dev : répond à /api/linkedin-posts avec le jeton de .env (et ses tests)
scripts/index.ts            ré-exporte chaque script : un script = un dossier scripts/<nom>/ (<nom>.ts et son test), une ligne ici
scripts/hooks/              pre-commit : contrôle le lockfile puis lance les tests avant chaque commit (et le test du hook)
vite.config.ts              Vite, React, Tailwind, Vitest
src/
  App.tsx                   garde la langue du visiteur (état), la fournit (I18nProvider) et le design system (StudioB04Provider), et affiche <Router />
  main.tsx                  l'entrée du navigateur : hydrate le HTML du serveur (ou rend la page, sans HTML préalable) ; main.test.tsx
  pageData.tsx              PageData (ce que le serveur a lu pour une page), PageDataProvider, usePageData, renderPageData (balise <script> du HTML), readPageData et reviveDates (les dates qui reviennent du JSON) (et son test)
  api/Linkedin/             index.ts ; Linkedin.ts : getLinkedinPosts({ from, length }) (lit une page de posts avec le jeton de l'environnement, puis, pour les reposts, le post d'origine et son auteur, puis les images et vidéos, et les donne tout formatés : type, date, image, texte, hashtags, lien, post d'origine ; à n'appeler que depuis Node) ; Linkedin.types.ts : LinkedinPost (le post formaté), LinkedinOriginalPost (le post qu'un repost partage), LinkedinApiPost (le post tel que LinkedIn l'envoie, interne), LinkedinMeta, LinkedinPage ; Linkedin.mock.ts : de faux posts (faker) pour les tests, jamais importé par le site (et leurs tests)
  router/                   Routes.enum.ts : l'enum des pages et de leurs adresses, avec findRoute, isCurrentPage et getPageKey (et son test) ; Router/Router.tsx : les <Route> (une par adresse de Routes, avec le composant de chaque page ; la 404) et la mise à jour de lang/titre/description/focus ; ErrorBoundary/ErrorBoundary.tsx : la page 500 si une page plante ; index.ts exporte le tout
  head/                     index.ts : balises SEO du <head> (et son test)
  config.ts                 URL publique (SITE_URL) et mode préprod (NOINDEX)
  i18n/                     index.tsx (I18nProvider, useI18n, t, translate, findMessage), preference.ts (LOCALE_COOKIE, resolveLocale : cookie puis Accept-Language, saveLocale : écrit le cookie), locales/fr.json et en.json (et les tests)
  components/               un dossier par composant (Breadcrumb, avec breadcrumbTrail.ts, le chemin et les libellés du fil d'Ariane, ErrorPage, GlassBlock, HeroSection, InternalLink, LanguageButton, LinkedinPost, PageTitle, SettingsPanel, ThemeSwitcher, avec useTheme.ts) et index.ts qui les exporte
  layouts/                  un dossier par layout, avec son .css : MainLayout (liens d'évitement, en-tête, <main> avec l'<Outlet /> et le bouton « retour en haut », pied de page ; son test), Header (logo, MainNavigation), MainNavigation (menu principal), Footer, SubFooter (non affiché) ; index.ts les exporte
  pages/                    un dossier par page (Home, Legal, Blog, avec useLinkedinPosts, Web, Print, Enseignes, Salons), associé à sa route dans Router.tsx
  styles/global.css         ordre des couches CSS, imports (Tailwind, design system), police, blocs :root et #root
  setup-tests.ts            configuration Vitest (nettoyage du DOM, stub de matchMedia)
```

## Alias d'import

`@` pointe vers `src` : `import { GlassBlock, InternalLink } from "@/components";`, `import { MainLayout } from "@/layouts";`, `import { Routes } from "@/router";` et `import { useI18n } from "@/i18n";` à la place de chemins relatifs du type `../../i18n`. Chaque composant vit dans son dossier (`src/components/<Nom>/<Nom>.tsx`) et est exporté par `src/components/index.ts` ; il en va de même pour les layouts (`src/layouts/index.ts`). Les pages n'ont pas d'`index.ts` à tenir (voir « Ajouter une page »). Les modules de plusieurs fichiers (`src/router`, `src/head`, `src/i18n`) suivent la même idée : un dossier, un `index.ts`, et on les importe par le dossier (`@/router`, `@/head`, `@/i18n`), pas par un fichier interne. Les alias se déclarent une seule fois, dans `paths` de `tsconfig.json` : TypeScript les utilise, et Vite (donc aussi Vitest et le pré-rendu) les lit grâce à `resolve.tsconfigPaths: true` dans `vite.config.ts`.

Pour ajouter un composant : créer `src/components/<Nom>/<Nom>.tsx` (`export default function <Nom>`), puis ajouter `export { default as <Nom> } from "./<Nom>/<Nom>";` à `src/components/index.ts`.

## Ajouter une page

1. Créer `src/pages/<Nom>/<Nom>.tsx` (`export default function <Nom>`), par exemple `src/pages/About/About.tsx`.
2. Ajouter sa route à l'enum `src/router/Routes.enum.ts`, avec son adresse : `About = "/a-propos",` (une adresse en minuscules, avec des tirets, sans slash final).
3. Ajouter sa route dans `src/router/Router/Router.tsx`, avec son import en tête de fichier : `<Route path={Routes.About} element={<About />} />` (sans elle, l'adresse affiche la 404 et rien ne le signale).
4. Dans `locales/fr.json` et `locales/en.json`, ajouter sous `pages` un bloc dont la clé est le nom du membre en camelCase (`"about"`), avec `pageTitle` (obligatoire : il sert au `<head>`) et `description` (sinon la page prend la description de l'accueil). Les autres champs (`heading`, `intro`…) sont lus par la page avec `t("pages.about.heading")`.
5. Pour l'afficher dans le menu principal : ajouter la route à la liste de `MainNavigationInner` (`src/layouts/MainNavigation/MainNavigation.tsx`, aujourd'hui `Routes.Web`, `Routes.Print`, `Routes.Enseignes`, `Routes.Salons`, `Routes.Blog`) et un `link` (le libellé du lien) à son bloc `pages` dans les deux langues.
6. Lancer `npm test` : un test échoue si une adresse est en double ou mal formée, si une page n'a pas son `pageTitle` dans les deux langues, et le test « renders $path » vérifie qu'elle s'affiche à son adresse dans chaque langue.

## Ajouter une langue

1. Créer `src/i18n/locales/xx.json` avec les mêmes clés que `fr.json` (blocs `site`, `common` et `pages`).
2. L'ajouter à `locales`, `localeNames` et `dictionaries` dans `src/i18n/index.tsx`, et à `ogLocales` dans `src/head/index.ts`.

Il n'y a aucune route à ajouter : la langue ne vient pas de l'adresse. Le cookie, `Accept-Language`, le bouton de langue et `Netlify-Vary` lisent la liste `locales`.

## Configuration

Deux variables lues **au build** (donc figées dans la fonction ; aucune n'est nécessaire pour un build local ordinaire), et deux lues **à l'exécution** par le serveur :

| Variable                | Rôle                                                                                                      | Défaut                       |
| ----------------------- | --------------------------------------------------------------------------------------------------------- | ---------------------------- |
| `VITE_SITE_URL`         | URL publique complète (canonical, sitemap)                                                    | `https://www.studiob04.fr`   |
| `VITE_NOINDEX`          | `true` : mode préprod (`noindex` sur toutes les pages, pas de sitemap)                                    | non défini                   |
| `LINKEDIN_ACCESS_TOKEN` | Jeton d'accès LinkedIn, pour la page Actualités (voir ci-dessous). **Secret** : jamais de préfixe `VITE_` | non défini (page sans posts) |
| `LINKEDIN_AUTHOR`       | URN de la page LinkedIn (`urn:li:organization:123456`)                                                    | non défini (page sans posts) |

Avec `npm run deploy:preprod` ou `deploy:prod`, le script fixe `VITE_SITE_URL` et `VITE_NOINDEX` pour le build (ceux de la cible) et envoie les variables `LINKEDIN_*`, lues dans `.env`, à la fonction avec ce déploiement (voir « Hébergement »).

## Actualités (posts LinkedIn)

Les posts viennent de l'API de LinkedIn, lue **par le serveur, à l'exécution** : jamais au build, jamais par le navigateur (le jeton est un secret, et LinkedIn refuse d'ailleurs les appels d'un navigateur, CORS).

**`getLinkedinPosts({ from, length })`** (`src/api/Linkedin/Linkedin.ts`) est la seule fonction qui parle à LinkedIn, et **c'est elle qui fait tout le travail de mise en forme** : le site reçoit des posts prêts à être affichés. Elle donne une page de posts :

```ts
{
  posts: LinkedinPost[]; // voir ci-dessous
  meta: { totalCount: number; hasPrevious: boolean; hasNext: boolean };
}
```

`from` est le rang du premier post (0 : le plus récemment créé), `length` le nombre de posts (20 au plus : `MAX_LENGTH` de la route). Les types sont dans `Linkedin.types.ts`, et `Linkedin.mock.ts` fabrique de faux posts avec faker pour les tests (`createLinkedinPostMock`, en export par défaut, et `createLinkedinPageMock`).

Un **`LinkedinPost`** est volontairement simple :

```ts
{
  id: string;
  type: "text" | "image" | "video" | "repost" | "other"; // d'après le contenu du post
  createdAt: Date; // la date de publication (`publishedAt` de LinkedIn), sinon celle de création
  image?: { url: string; alt: string }; // l'image du post, absente s'il n'en a pas
  text: string; // le texte tel que le lecteur le voit sur LinkedIn : hashtags du corps en gras sans `#` (`**Salon**`), mentions en gras et en lien vers la page ou le profil, adresses en liens Markdown `[url](!!url)` ; sans le groupe de hashtags de la fin (voir `hashtags`)
  hashtags: string[]; // le groupe de deux hashtags ou plus qui finit le post, retiré de `text` : avec `#` (`["#Salon", "#Lille"]`), chacun une fois quelle que soit la casse ; vide sinon
  linkToPost: string; // https://www.linkedin.com/feed/update/<id>/
  originalPost?: { author: { name: string; image?: string }; text: string; image?: { url: string; alt: string } }; // pour un repost : le post partagé
}
```

Le **`type`** : `repost` si le post en partage un autre (`reshareContext`), `video` ou `image` d'après son média (plusieurs images : `image`), `text` s'il n'a aucun contenu joint, `other` pour tout le reste (lien, document, sondage…). Les champs de LinkedIn que le site n'utilise pas (`author`, `visibility`, `lifecycleState`, `content`…) ne sont pas transmis.

Les appels se font **en cascade** : la liste (`GET /rest/posts?q=author`) ; puis, **pour les reposts seulement**, les posts qu'ils partagent (`GET /rest/posts?ids=List(…)`) et leurs auteurs (`GET /rest/organizationsLookup?ids=List(…)` pour une page, `GET /rest/people?ids=List((id:…))` pour un membre), et, pour tous les posts, le nom de profil (`vanityName`, par le même appel `/rest/people`) des membres que les textes citent par une mention `@`, pour écrire le lien vers leur profil ; enfin, en parallèle, les images (`GET /rest/images?ids=List(…)`) et les vidéos (`GET /rest/videos?ids=List(…)`) que tous ces posts et auteurs ne citent que par leur identifiant (URN), par lots de 20 au plus (plusieurs appels en parallèle au-delà). L'image d'un post est la première de ses médias, de ses images ou de son article ; pour une vidéo, c'est sa vignette. Un appel qui échoue ou que LinkedIn refuse n'arrête rien : un avertissement `News: images: …` (ou `videos`, `original posts`, `organizations`, `people`) est écrit dans les journaux de la fonction, et les posts sont rendus sans image, ou les reposts sans `originalPost`, ou un membre cité en gras sans lien. Si la liste elle-même échoue (jeton absent, expiré ou refusé), la fonction lève une erreur. **La version de l'API** (`Linkedin-Version`) est celle du **mois précédent** : LinkedIn refuse (426) la version du mois en cours tant qu'elle n'est pas active (le 8 décembre 2026, `202612` était refusée et `202611` acceptée) et garde une version active environ un an.

**Le post d'origine d'un repost** (`originalPost`) : pour un post de type `repost`, `getLinkedinPosts` lit le premier post de la chaîne de partages (`reshareContext.root`, sinon `parent`) et son auteur. `author.name` est le nom de la page (`localizedName`) ou « Prénom Nom » d'un membre ; `author.image` est l'adresse de son logo ou de sa photo de profil (LinkedIn les donne sous forme d'URN `urn:li:digitalmediaAsset:<id>`, lus avec l'API des images en `urn:li:image:<id>`) ; `text` s'écrit comme celui d'un post (hashtags, mentions, adresses ; ses hashtags finaux restent dans son texte, en gras sans `#`, car il n'a pas de champ `hashtags`) et `image` se cherche comme celle d'un post. **La clé est absente** quand LinkedIn ne laisse pas le jeton lire le post (403 : 3 posts sur 13 lors d'un essai le 8 décembre 2026) ou n'en donne plus de réponse (500, post supprimé), ou quand l'auteur n'a pas de nom : le repost reste un `repost` avec son propre texte. Sans logo, `author.image` est absent. Le composant `LinkedinPost` n'affiche pas encore ce champ.

- **Arrivée directe sur la page** (adresse saisie, rechargement, moteur de recherche) : `render()` (`src/server/render.tsx`) appelle `getLinkedinPosts({ from: 0, length: LINKEDIN_PAGE_SIZE })` et écrit les posts dans le HTML, ce que lisent les moteurs de recherche. Les mêmes données sont recopiées en JSON dans une balise `<script id="page-data">` : le navigateur les relit avant l'hydratation, sinon il rendrait autre chose que le serveur.
- **Arrivée depuis une autre page du site** (sans rechargement) : la page Actualités (`src/pages/Blog`) fait un premier appel à `/api/linkedin-posts?from=0`, puis affiche les posts dans une boucle.
- **« Voir plus »** : le bouton charge une page de posts de plus (`LINKEDIN_PAGE_SIZE`, en haut de `src/api/Linkedin/Linkedin.ts` : le seul réglage du nombre de posts par appel, 20 aujourd'hui) (`from` = nombre de posts déjà affichés) et les ajoute sous les autres ; les posts affichés restent en place pendant le chargement. Le texte « 20 posts affichés sur 25 » dit où l'on en est, et le bouton disparaît quand `meta.hasNext` est faux. Un échec est annoncé (`role="alert"`), les posts déjà là sont gardés et le bouton réessaie. Le focus va au premier nouveau post, pour que le clavier ne reste pas sur un bouton que les posts poussent ou font disparaître.
- **Posts gardés en mémoire** : `useLinkedinPosts` (`src/pages/Blog/useLinkedinPosts.ts`) garde les posts chargés dans une variable du module, tant que le visiteur reste sur le site : après 50 posts chargés, quitter la page et y revenir les affiche tous, **sans nouvel appel**, et « Voir plus » continue au 51ᵉ. Un rechargement du navigateur repart de la première page (celle que le serveur a écrite dans le HTML). Rien n'est gardé côté serveur : le CDN suffit (voir « Cache » plus bas).
- **L'API** : `GET /api/linkedin-posts?from=0`. `from` (0 à 1000) et `length` (1 à 20, `LINKEDIN_PAGE_SIZE` par défaut, soit 20) sont validés : une valeur invalide donne **400** `{"error":"invalid-parameters"}` sans appeler LinkedIn. Posts illisibles (jeton absent ou refusé) : **503** `{"error":"unavailable"}`. Les erreurs ne sont jamais gardées par le CDN (`Cache-Control: no-store`) ; une réponse 200 l'est 5 minutes, comme une page.

**Le texte** est mis en forme par `getLinkedinPosts` (fonctions `getText`, `splitTrailingHashtags` et `getVanityNames` de `Linkedin.ts`) : LinkedIn écrit un hashtag `{hashtag|\#|Nom}`, une mention `@[Nom](urn:li:organization:<id>)` (`urn:li:person:<id>` pour un membre) et protège les caractères réservés par un `\` ; le lecteur voit `Nom` et le caractère. **Les hashtags** : le groupe de deux hashtags ou plus qui finit le post est retiré du texte et donné par `hashtags` (avec `#`, chacun une fois quelle que soit la casse, la première graphie gardée) ; les autres, ceux du corps du post et un hashtag seul à la fin, restent dans le texte, en gras et sans `#` (`**Nom**`), et ne sont pas dans `hashtags`. **Les mentions** sont en gras : celle d'une page est un lien vers `https://www.linkedin.com/company/<id>`, celle d'un membre un lien vers `https://www.linkedin.com/in/<vanityName>` (le nom de profil vient de `GET /rest/people`) ; sans `vanityName`, ou si LinkedIn refuse l'appel, le membre reste en gras sans lien. Le gras d'un lien est écrit `[\*\*Nom\*\*](!!url)` : avec `[**Nom**](!!url)`, le `Markdown` du design système lève `TypeError: i?.replace is not a function`. **Les adresses du texte** (`https://lnkd.in/eWjDZmhv`) sont écrites `[https://lnkd.in/eWjDZmhv](!!https://lnkd.in/eWjDZmhv)` : le `Markdown` du design système ne lie pas une adresse nue (`disableAutoLink`), et le `!!` devant l'adresse ouvre le lien dans un nouvel onglet. La ponctuation qui finit la phrase reste hors du lien, les `_`, `*`, `[`, `]` et `\` du nom du lien sont protégés par un `\`, les parenthèses de l'adresse écrites `%28` et `%29`. **Cette syntaxe a été vérifiée sur un vrai post (décembre 2026)** ; un `#mot` tapé tel quel dans le texte n'est ni mis en gras ni listé dans `hashtags`. La date est affichée par `LinkedinPost` en fuseau Europe/Paris pour que le serveur et le navigateur écrivent la même.

**Les dates** : `createdAt` est un `Date`, mais JSON (la balise `page-data` du HTML, la réponse de `/api/linkedin-posts`) l'écrit en texte ISO. `readPageData` et `useLinkedinPosts` relisent le JSON avec `reviveDates` (`src/pageData.tsx`), qui redonne un `Date` à chaque champ `createdAt`.

**Droits probablement nécessaires, d'après la documentation de LinkedIn, à vérifier avec votre application** : `r_organization_social` pour la liste, et les images ou vidéos peuvent demander un droit publicitaire ou d'écriture (`rw_ads`, `w_organization_social`) ; l'outil de génération de jetons ne propose que ce que l'application a le droit de demander.

**Les images** : LinkedIn ne donne que des adresses temporaires et signées. Elles sont lues avec les posts et le navigateur les charge aussitôt, il n'y a donc **aucune copie des images dans le site**. Une page gardée par le CDN jusqu'à 24 h en « périmé pendant la mise à jour » peut porter des adresses plus anciennes, et les posts gardés en mémoire par le navigateur aussi : à surveiller sur la préprod (si des images disparaissent, réduire `stale-while-revalidate` dans `CACHE_HEADERS`, `src/server/handler.ts`).

**Le jeton** vient de l'environnement de Node, jamais de `import.meta.env` ni d'une variable `VITE_…` (elles seraient copiées dans le code du navigateur) ; il ne doit donc pas se retrouver dans le JavaScript du navigateur (à revérifier après un changement d'imports : `grep -l LINKEDIN_ACCESS_TOKEN dist/client/assets/*.js` ne doit rien trouver).

- En local : copier `.env.example` en `.env` (ignoré par Git : `.gitignore` exclut `.env` et `.env.*`, sauf `.env.example`) et y mettre les deux variables. `npm run dev` répond alors lui-même à `/api/linkedin-posts`, avec le code du serveur (plugin `scripts/linkedinDevApi/`) : une modification de `src/server/` ou de `src/api/` est prise en compte sans redémarrer, mais `.env` est lu au démarrage, il faut relancer `npm run dev` après l'avoir changé. Il n'y a pas de rendu serveur en dev : les premiers posts sont demandés par le navigateur. Pour tester la vraie fonction : `npm run build` puis `npx netlify dev --dir dist/client` ; si les posts n'apparaissent pas, passer les variables au lancement : `LINKEDIN_ACCESS_TOKEN=… LINKEDIN_AUTHOR=urn:li:organization:… npx netlify dev --dir dist/client`.
- Sur Netlify : rien à régler dans l'interface. `deploy:preprod` et `deploy:prod` lisent `.env` et envoient les deux variables à la fonction, en secrets, **pour ce seul déploiement** : pour changer ou renouveler le jeton, modifier `.env` puis redéployer.
- Jeton absent, expiré ou refusé : le site **ne s'arrête pas**. Il écrit un avertissement (`News: …`) et rend la page sans posts, avec un lien vers la page LinkedIn ; l'API répond 503.
- Obtenir un jeton : créer une application sur <https://www.linkedin.com/developers/>, la rattacher à la page LinkedIn de l'entreprise, demander le produit « Community Management API » (LinkedIn le valide), puis générer un jeton avec le droit `r_organization_social` (et ceux que l'outil propose en plus, pour les réactions et les images) en tant qu'administrateur de la page (outil « OAuth token generator » du portail développeurs). Il dure 60 jours : le renouveler avant, sinon la page est rendue sans posts.

## Hébergement (Netlify)

Un seul projet Netlify, `studiob04` (app.netlify.com/projects/studiob04), qui sert à la préprod **et** à la production. Il n'est **pas relié au dépôt** : on déploie à la main, depuis `main`, avec deux scripts. Le site est construit sur la machine (Node ≥ 22.22) puis envoyé avec le CLI de Netlify : Netlify ne reconstruit rien.

| Commande                 | Résultat                                                                                                                                                         |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run deploy:preprod` | Déploiement « brouillon » à une adresse fixe, `https://preprod--studiob04.netlify.app` : chaque envoi remplace le précédent. Pages en `noindex`, pas de sitemap. |
| `npm run deploy:prod`    | Déploiement en production, après confirmation (taper `prod`). `VITE_SITE_URL=https://www.studiob04.fr`, pages indexables.                                        |

Dans les deux cas, `scripts/deploy/deploy.ts` enchaîne, et s'arrête à la première étape qui refuse (rien n'est alors envoyé) :

1. Git : la branche est `main`, il n'y a rien à commiter, et `main` est identique à `origin/main` (on ne déploie que du code poussé) ;
2. `LINKEDIN_ACCESS_TOKEN` et `LINKEDIN_AUTHOR` sont dans `.env` ;
3. `npm run typecheck`, puis `npm test` ;
4. `npm run build`, avec `VITE_SITE_URL` et `VITE_NOINDEX` de la cible ;
5. pour la production seulement, la confirmation ;
6. `npx netlify-cli deploy --no-build`, avec les variables LinkedIn passées à la fonction comme secrets de ce déploiement, et le commit (`abc1234 titre`) comme message du déploiement.

**À faire une fois :**

1. `npx netlify-cli login` (ouvre le navigateur) ;
2. si le projet est relié au dépôt GitHub, supprimer le lien dans ses réglages de déploiement continu, sinon chaque push sur `main` lancerait en plus un build de Netlify ;
3. `npm run deploy:preprod`, puis vérifier la préprod (voir ci-dessous) ;
4. plus tard, au basculement de `www.studiob04.fr` : ajouter le domaine au projet (Domain management), régler le DNS, puis `npm run deploy:prod`. **Ne pas lancer `deploy:prod` avant** : le site serait publié, indexable, sur `studiob04.netlify.app` avec un canonical vers `www.studiob04.fr`, qui n'est pas encore sur Netlify.

**À vérifier au premier déploiement :** l'adresse affichée par Netlify est bien `preprod--studiob04.netlify.app` (sinon corriger `TARGETS.preprod.siteUrl` dans `scripts/deploy/deploy.ts`, car canonical et sitemap en dépendent) ; la page Actualités affiche des posts ; une adresse inconnue répond 404 avec la page d'erreur ; la langue suit le navigateur et le cookie (`curl -sI -H 'Accept-Language: en' <adresse>` puis la même requête avec `Cookie: lang=fr` : l'attribut `lang` de `<html>` et les textes diffèrent, sans mélange par le cache) ; les journaux de la fonction (Netlify → Logs → Functions) ne montrent pas d'erreur. Selon l'offre Netlify, un déploiement hors production peut être privé (connexion Netlify demandée) : c'est un réglage du projet.

**Pas d'indexation en préprod :** toutes les pages portent `<meta name="robots" content="noindex" />`, toutes les réponses de la fonction (pages, API, redirections, erreurs) portent l'en-tête `X-Robots-Tag: noindex`, `sitemap.xml` répond 404, et `robots.txt` n'interdit rien. Les fichiers que Netlify sert directement (images, scripts, styles) n'ont pas cet en-tête. C'est voulu : un `Disallow` empêcherait les moteurs de lire la balise `noindex`. Cela n'empêche pas l'accès : une préprod est lisible par quiconque connaît l'adresse (une protection par mot de passe dépend de l'offre Netlify). Ne pas y mettre de contenu confidentiel.

**Tester le même rendu en local :**

```bash
VITE_SITE_URL=http://localhost:8888 VITE_NOINDEX=true npm run build
npx netlify dev --dir dist/client   # http://localhost:8888
```

Si `netlify dev` répond 500 avec `--use-openssl-ca is not allowed in NODE_OPTIONS`, le lancer avec `env -u NODE_OPTIONS`. En local, le CLI remplace le HTML d'une 404 de la fonction par un « Not found » brut : le vérifier sur un déploiement Netlify.

**Cache :** une page, comme une réponse de `/api/linkedin-posts`, reste 5 minutes au CDN, puis est resservie périmée jusqu'à 24 h pendant qu'elle se met à jour ; un nouveau déploiement vide ce cache. Une page dépend de la langue du visiteur : ses en-têtes portent `Netlify-Vary: language=fr|en,cookie=lang` (construit à partir de `locales` et de `LOCALE_COOKIE`), donc le CDN garde une copie par langue et par valeur du cookie `lang` (une valeur inconnue crée sa propre copie, qui s'affiche en français). Les robots, le sitemap, l'API et les redirections n'ont pas cet en-tête. `netlify dev` ne reproduit pas ce cache : le comportement n'est vérifiable qu'une fois déployé. **Limites de la fonction :** démarrage à froid pour le premier visiteur après une pause, et durée limitée (60 s pour une fonction synchrone d'après la documentation Netlify).

## Limites connues

- **Icônes du design system :** elles s'affichent depuis la version 0.1.8 (`iconStart`, `iconEnd` et `external` sur `Link` et `Button`, composant `Icon`) : le composant écrit un `<svg>` en ligne. Avant (0.1.7 et plus ancien), il utilisait `<use href="data:…">`, que les navigateurs bloquent, et chaque page pré-rendue pesait environ 730 Ko. Ne pas revenir sous la 0.1.8.
- **`clsx` :** `GlassBlock`, `MainLayout` et `MainNavigation` l'importent, mais il n'est pas dans le `package.json` du site : il arrive comme dépendance du design system (`@studio_b04/ds`). Un changement de cette dépendance côté design system casserait ces imports.
- **Poids du JavaScript :** environ 720 Ko (200 Ko compressé en gzip), car le composant `Icon` du design system embarque toute la bibliothèque Lucide, même pour une seule icône. Chaque page pré-rendue ne pèse plus que quelques Ko de HTML.
- **Page 404 :** rendue par le serveur dans la langue du visiteur, avec le statut 404. La page d'erreur 500 des pages (`PageErrorBoundary`) ne s'affiche que dans le navigateur, si le rendu d'une page échoue ; côté serveur, une erreur de rendu donne un 500 en texte brut.
