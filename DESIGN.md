# Muscu perso : direction artistique (verrouillée)

Référence : l'image fournie par Mao (trois téléphones, fond olive presque noir, vert fluo). Dark mode uniquement.
Portée Hallmark : écran d'application (`--scope app`), thème sur mesure imposé par la référence.

## Idée
Une seule couleur vive, et elle a toujours le même sens.

| Signe | Sens, partout dans l'app |
|---|---|
| Vert fluo plein | action principale, ou chose faite |
| Vert fluo **hachuré** | en ce moment : séance en cours, repos en cours, semaine actuelle, dernier point |
| Olive sombre | passé, reste à faire, piste de barre |
| Pastille blanche | ce qui est sélectionné (onglet, jour, filtre) et l'étiquette de valeur d'un graphique |
| Corail | supprimer ou remplacer, rien d'autre |

La **barre hachurée** est la signature. Elle ne sert jamais de décor.

## Matière
- Fond noir chaud, avec une seule lueur brune fixe et très sombre en haut à droite (comme la référence), jamais animée.
- Cartes : gris à peine plus clair que le fond, filet de 1px plus clair en haut qu'en bas, rayon 20px. Jamais de carte dans une carte : à l'intérieur, des lignes séparées par un filet.
- Barres de graphique : épaisses, extrémités entièrement rondes (forme de la référence).
- Icônes : SVG 24px au trait 1.75, pleines quand actives. Jamais d'emoji. Jamais de pastille colorée derrière une icône, sauf l'éclair ou l'action d'une carte principale.
- Images reprises de Forge (demande de Mao, 2026-12-30), fichiers d'origine jamais modifiés. Les muscles dorés passent au vert par `--tint-muscles`.
  - Photos (`salle`, `programme`, `objectif`, `profil`) : `scene()`, fixes derrière le haut de la page, assombries, effacées au défilement. `disque` : carte du jour.
  - Illustration d'un exercice : `art()`, toujours à gauche dans une liste. Dessin animé : `thumb()` ou `.paper`, sur papier blanc.

## Navigation
- Les cinq onglets de Forge : Aujourd'hui, Programme, Corps, Progrès (Résumé, Séances, Records), Profil.
- Téléphone : capsule flottante en bas, l'onglet actif s'élargit avec son nom. Ordinateur (>= 960px) : la même capsule en haut, avec les 5 noms.
- Au doigt : glisser passe d'un onglet à l'autre, ou sort d'une sous-page. Sur le corps, glisser le tourne ; le bord gauche fait revenir.
- Avatar : passer de Mao à Jade. Séance : plein écran ; réduite, une barre hachurée « Reprendre » reste au-dessus de la capsule.

## Séance (déroulé de Forge)
Une seule chose à l'écran. Carte sombre à contour vert : 3, 2, 1, Go, qui part seul. Carte **verte pleine** : série en cours, la seule grande surface verte de l'app.
Pause : rond qui se vide et « C'était comment ? ». Le temps de séance n'est montré qu'à la fin ou à l'arrêt.

## Règles communes à toutes les pages
Une même chose a une seule présentation. Les morceaux sont dans `js/ui/parts.js` : une page les assemble, elle ne les redessine pas.

| Élément | Composant | Règle |
|---|---|---|
| En-tête | `pageHead` | 56px partout. Onglet : titre, note, avatar. Sous-page : retour, titre plus petit. Les actions de la page sont toujours à droite, en boutons ronds. |
| Exercice d'une séance | `exerciseRow` | Illustration, consigne, et la fiche quand on touche. |
| Raccourci | `shortcut` | Icône verte, titre, flèche. |
| Ligne de liste | `row`, `rows` | Flèche = ouvre une page. Crayon = se corrige. Coche = choisi. |
| Record | `recordRow` | Trophée, valeur en vert. |
| Rien à montrer | `emptyState` | Ce qui viendra ici, et un seul bouton. |
| Information | `notice` | Icône verte et texte gris. |
| Action finale | `.dock` | Collée en bas : séance et modification d'un programme. |

Boutons d'une carte : toujours sur toute la largeur. Cartes séparées de 16px, première carte toujours à la même hauteur.

**Transitions** : on avance, la page arrive de la droite ; on revient, de la gauche. La pastille de la capsule glisse vers le nouvel onglet.

**Ce qui s'affiche selon l'endroit**
- Capsule : partout, sauf pendant la séance et (sur téléphone) sur les pages à bouton collé en bas ou de réglage.
- Barre « Reprendre » : sur Corps, Progrès et Profil ; Aujourd'hui et Programme montrent déjà la séance.
- Échauffement : caché pendant une séance. Durées courtes : seulement si elles raccourcissent vraiment la séance.
- « J'ai fait un autre exercice » : Aujourd'hui, Programme, pendant la séance, à la fin, dans une séance passée et sur chaque fiche.

## Typographie
Police système (San Francisco sur iPhone, Roboto sur Android) : c'est celle de la référence, rien à télécharger, hors ligne garanti.
Titre d'écran 28/600. Titre de section 20/600. Grand chiffre 44 à 72/600. Corps 16/400. Étiquette 13 ou 14/400, gris.
Tous les chiffres en `tabular-nums`. Pas de MAJUSCULES espacées, pas de surtitre au-dessus d'un titre, pas de texte sous 12px.

## Écriture
Français, tutoiement, phrases courtes. Pas de point médian entre deux infos, pas de tiret long, pas de flèche collée à un texte.
Un bouton dit ce qu'il fait : « Valider la série », « Enregistrer la séance ». Virgule décimale : 62,5 kg.

## Mouvement
Seulement `transform` et `opacity`, 140 à 260ms. Changement d'écran : fondu + 8px. Feuille du bas : glisse depuis le bas. Barre validée : `scaleX`. Rien d'animé si `prefers-reduced-motion`.

## Confort en salle
Cibles de 48px minimum, 56px pour valider une série. Champs à 16px minimum (sinon iOS zoome). Tout se fait au pouce, moitié basse de l'écran.

## Jetons (à copier dans css/tokens.css, seule source des couleurs)
```css
:root {
  color-scheme: dark;
  --color-paper: oklch(0.155 0.006 110);
  --color-glow: oklch(0.27 0.03 50);
  --color-surface: oklch(0.198 0.006 110);
  --color-surface-2: oklch(0.245 0.008 110);
  --color-rule: oklch(0.31 0.008 110);
  --color-rule-strong: oklch(0.44 0.01 110);
  --color-ink: oklch(0.97 0.004 110);
  --color-muted: oklch(0.74 0.01 110);
  --color-accent: oklch(0.89 0.215 126);
  --color-accent-hatch: oklch(0.82 0.205 126);
  --color-accent-deep: oklch(0.37 0.085 124);
  --color-accent-track: oklch(0.27 0.045 122);
  --color-on-accent: oklch(0.19 0.04 124);
  --color-pill: oklch(0.975 0.003 110);
  --color-on-pill: oklch(0.18 0.006 110);
  --color-danger: oklch(0.72 0.16 28);
  --color-danger-track: oklch(0.28 0.06 28);
  --color-scrim: oklch(0.1 0.005 110 / 0.72);
  --color-sheet: oklch(1 0 0); /* papier des dessins d’exercices */
  --color-on-sheet: oklch(0.18 0.006 110);
  --tint-muscles: hue-rotate(42deg) saturate(2.2); /* les muscles dorés de Forge deviennent verts */
  --font-body: -apple-system, BlinkMacSystemFont, "SF Pro Text", Roboto, "Segoe UI", system-ui, sans-serif;
  --radius-card: 20px; --radius-control: 14px; --radius-pill: 999px;
  --space-1: 4px; --space-2: 8px; --space-3: 12px; --space-4: 16px; --space-5: 20px; --space-6: 24px; --space-8: 32px; --space-10: 40px; --space-12: 48px;
  --text-xs: 0.8125rem; --text-sm: 0.875rem; --text-md: 1rem; --text-lg: 1.25rem; --text-xl: 1.75rem; --text-figure: 2.75rem; --text-huge: 4.5rem;
  --dur-micro: 140ms; --dur-short: 240ms; --dur-long: 400ms; --ease-out: cubic-bezier(0.2, 0.8, 0.2, 1);
  --hatch: repeating-linear-gradient(120deg, var(--color-accent) 0 5px, var(--color-accent-hatch) 5px 9px);
}
```
