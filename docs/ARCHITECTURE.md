# Architecture

PWA en HTML, CSS et modules JavaScript natifs. Aucune dépendance, aucune compilation, aucun serveur, aucun compte. Hébergeable telle quelle (GitHub Pages).

## Règles qui ne changent pas
1. **Programme ≠ historique.** Une séance copie (nom, objectifs) ce qu'elle utilise au démarrage. Modifier ou supprimer un programme ne change jamais une séance passée ; ajouter un exercice pendant une séance ne change jamais le programme.
2. **Les records sont calculés** depuis les séances, jamais stockés comme source de vérité.
3. **Chaque séance appartient à un profil** (`profileId`). Les programmes et la bibliothèque d'exercices sont communs à Mao et Jade.
4. Les pages ne touchent jamais IndexedDB : elles passent par `js/data/repo.js`.
5. Les données d'exemple vivent dans une **autre base** : elles ne peuvent pas se mélanger aux vraies.

## Couches
```
js/core/          db.js (IndexedDB), router.js, format.js (kg ou lb à l'affichage), dom.js
js/data/          schema.js, repo.js, seed.js (premier lancement, mise à niveau), demo.js, backup.js, backup-io.js, forge-import.js
js/data/library/  données copiées de Forge : 16 programmes, exercices par muscle, dessins, zones du corps, conseils
js/data/catalog.js  les 128 exercices réunis par identifiant (= nom du dessin)
js/domain/        stats.js, workout.js (séance), rest.js, advice.js (charge conseillée), plan.js (objectif, durée, semaine, échauffement), motivation.js (paliers, muscles) : logique pure, testée
js/ui/            composants : parts, figures (images), exercise-sheet (fiche), swipe (glisser), device (sons, vibrations), live...
js/pages/         une page = une fonction async(params)
images/           reprises de Forge ; exercices/ est gardé dans un cache à part (muscu-perso-dessins-1)
```

## Hors programme
`js/pages/extra.js`. L'exercice rejoint la séance en cours, sinon celle du même jour, sinon une séance à part (`extra: true`, « Hors programme »).
Il compte dans les records, les courbes et les muscles, mais ni dans l'objectif de la semaine ni dans la rotation du programme.

## Données (base `muscu-perso-db`, tables version 1, données version 2 ; exemples : `muscu-perso-demo-db`)
Tous les objets ont `id` (texte), `createdAt`, `updatedAt` (ISO).
- `profiles` : `{ id: "mao" | "jade", name, activeProgramId: string|null, weeklyGoal: number|null, bodyWeightKg, unit: "kg"|"lb", bodyModel: "male"|"female"|null }`
- `exercises` : `{ id, name, muscle, mode: "weight" | "bodyweight" | "time", archived: false }`
- `programs` : `{ id, name, note, objectiveId|null, description, perWeek|null, archived: false, days: [{ id, name, items: [{ id, exerciseId, sets, repsMin, repsMax, restSec, note }] }] }` (en mode `time`, repsMin/repsMax sont des secondes ; 0 et 0 = au maximum)
- `sessions` : `{ id, profileId, startedAt, finishedAt, programId|null, programName|null, dayId|null, dayName, note, items: [{ id, exerciseId, name, muscle, mode, added: bool, target: {sets,repsMin,repsMax,restSec}|null, sets: [{ id, weight: number|null, reps: number|null, seconds: number|null, done: true, doneAt, feeling: "easy"|"good"|"failed"|null }] }], extra, pausedMs }` : seules les séries validées sont gardées
- `drafts` : séance en cours, au plus une par profil, `id = profileId`, même forme que `sessions` + `currentIndex`, `rest: { endsAt, total }|null`, séries non validées permises
- `settings` : un objet `id: "app"` : `{ currentProfileId, restDefaultSec: 90, weightStep: 2.5, sound: true, lastExportAt: null, dataVersion: 2 }`
- `snapshots` : copies de sécurité locales `{ id, createdAt, reason, backup }` (non exportées)

## Sauvegarde
Repris de Forge (`Muscu/js/db.js` et `Muscu/js/pages/profile.js`, code relu) : export JSON complet, feuille de partage sur téléphone et téléchargement ailleurs, contrôle complet AVANT toute écriture, choix Fusionner ou Remplacer, import en une seule transaction (tout ou rien), date du dernier export, rappel.
Ajouté : numéro de format + migrations, refus d'un fichier plus récent que l'app, somme de contrôle (CRC32), résumé du contenu avant confirmation, copie de sécurité locale écrite dans la même transaction que l'import, relecture après import, nom de fichier avec date et heure (jamais deux fois le même), séance en cours incluse.
```json
{ "app": "muscu-perso", "formatVersion": 2, "appVersion": "1.0.0", "exportedAt": "ISO",
  "counts": { "profiles": 2, "programs": 0, "exercises": 0, "sessions": 0, "drafts": 0 },
  "checksum": "crc32 hexadécimal de JSON.stringify(data)",
  "data": { "profiles": [], "exercises": [], "programs": [], "sessions": [], "drafts": [], "settings": [], "records": {} } }
```
`records` est une photo lisible, recalculée à la restauration.
**Changer le format** : augmenter `BACKUP_FORMAT_VERSION`, ajouter une étape dans `MIGRATIONS` (de n vers n+1), ajouter un test avec un ancien fichier. Ne jamais supprimer une ancienne étape.

**Venir de Forge** : `forge-import.js` lit un export de l'ancienne app et l'ajoute au profil affiché. Importer deux fois ne crée pas de doublon.
