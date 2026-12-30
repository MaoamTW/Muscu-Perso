# Muscu perso

Le suivi de musculation de Mao et Jade. App web installable (PWA), sans compte ni serveur : les données restent sur l'appareil.

- Design : `DESIGN.md`
- Organisation du code, données, format de sauvegarde : `docs/ARCHITECTURE.md`

## Lancer sur le Mac
```bash
npm start
```
Puis ouvrir http://localhost:8123. Vérifier le code :
```bash
npm test
```

## Mettre en ligne
L'installation et le mode hors ligne demandent une adresse en `https` (GitHub Pages convient).
1. Augmenter `VERSION` dans `service-worker.js` à chaque mise en ligne, sinon les téléphones gardent l'ancienne version.
2. Ajouter tout nouveau fichier à la liste `FILES` du même fichier (`npm test` le vérifie).
3. Toujours publier à la **même adresse** : les données sont liées à l'adresse. Avant d'en changer, exporter puis importer.

Fichiers à publier : `index.html`, `manifest.webmanifest`, `service-worker.js`, `css`, `js`, `icons`, `images`.

## Changer de téléphone
1. Ancien téléphone : Profil, Sauvegarde et données, **Exporter une sauvegarde**. Ranger le fichier dans iCloud ou Google Drive.
2. Nouveau téléphone : installer l'app, l'ouvrir depuis son icône, puis **Importer une sauvegarde** et **Remplacer**.

## Deux téléphones
Il n'y a pas de synchronisation automatique. Pour réunir les séances de Mao et de Jade, exporter depuis l'un et **Fusionner** sur l'autre.

## Venir de Forge
Dans Forge : Profil, **Exporter**. Dans Muscu perso : choisir Mao ou Jade, puis Profil, Sauvegarde et données, **Reprendre mes données de Forge**.
