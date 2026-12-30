/**
 * service-worker.js : garde l'app sur le téléphone pour qu'elle marche sans réseau.
 * À CHAQUE mise en ligne : augmenter VERSION, sinon les téléphones gardent l'ancienne.
 * Un test vérifie que tous les fichiers de l'app sont dans la liste (npm test).
 */
const VERSION = 3;
const PREFIX = "muscu-perso-";
const CACHE = `${PREFIX}v${VERSION}`;
/** Dessins des exercices (9 Mo) : gardés à part, jamais retéléchargés quand l’app change. */
const DRAWINGS = "muscu-perso-dessins-1";

const FILES = [
  "./",
  "index.html",
  "manifest.webmanifest",
  "css/base.css",
  "css/components.css",
  "css/pages.css",
  "css/tokens.css",
  "icons/apple-touch-icon.png",
  "icons/icon-192.png",
  "icons/icon-512.png",
  "icons/icon.svg",
  "images/corps/female-dos.webp",
  "images/corps/female-face.webp",
  "images/corps/male-dos.webp",
  "images/corps/male-face.webp",
  "images/disque.webp",
  "images/muscles.webp",
  "images/objectif.webp",
  "images/profil.webp",
  "images/programme.webp",
  "images/salle.webp",
  "images/zones/bas-du-corps.webp",
  "images/zones/full-body.webp",
  "images/zones/haut-du-corps.webp",
  "images/zones/legs.webp",
  "images/zones/pull.webp",
  "images/zones/push.webp",
  "js/app.js",
  "js/core/db.js",
  "js/core/dom.js",
  "js/core/format.js",
  "js/core/router.js",
  "js/data/backup-io.js",
  "js/data/backup.js",
  "js/data/catalog.js",
  "js/data/demo.js",
  "js/data/forge-import.js",
  "js/data/library/bodyExercises.js",
  "js/data/library/bodyZones.js",
  "js/data/library/drawings.js",
  "js/data/library/equipment.js",
  "js/data/library/exerciseTips.js",
  "js/data/library/exerciseWeightRatios.js",
  "js/data/library/families.js",
  "js/data/library/muscles.js",
  "js/data/library/objectives.js",
  "js/data/library/programTemplates.js",
  "js/data/repo.js",
  "js/data/schema.js",
  "js/data/seed.js",
  "js/domain/advice.js",
  "js/domain/motivation.js",
  "js/domain/plan.js",
  "js/domain/rest.js",
  "js/domain/stats.js",
  "js/domain/workout.js",
  "js/pages/actions.js",
  "js/pages/backup.js",
  "js/pages/body.js",
  "js/pages/exercises.js",
  "js/pages/extra.js",
  "js/pages/goal.js",
  "js/pages/history.js",
  "js/pages/home.js",
  "js/pages/plan.js",
  "js/pages/preview.js",
  "js/pages/profile.js",
  "js/pages/programs.js",
  "js/pages/progress.js",
  "js/pages/records.js",
  "js/pages/summary.js",
  "js/pages/warmup.js",
  "js/pages/workout.js",
  "js/ui/charts.js",
  "js/ui/device.js",
  "js/ui/exercise-sheet.js",
  "js/ui/figures.js",
  "js/ui/icons.js",
  "js/ui/live.js",
  "js/ui/parts.js",
  "js/ui/picker.js",
  "js/ui/sheet.js",
  "js/ui/stepper.js",
  "js/ui/swipe.js",
  "js/ui/toast.js",
];

self.addEventListener("install", (event) => {
  // Tout ou rien : jamais un mélange de deux versions.
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES.map((file) => new Request(file, { cache: "reload" })))));
});

self.addEventListener("activate", (event) => {
  // Seulement nos anciens caches : d'autres apps (Forge) peuvent partager la même adresse.
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key.startsWith(PREFIX) && key !== CACHE && key !== DRAWINGS).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

// La nouvelle version attend que Mao ou Jade touche « Mettre à jour ».
self.addEventListener("message", (event) => {
  if (event.data === "activate") self.skipWaiting();
  if (event.data?.drawings) event.waitUntil(saveDrawings(event.data.drawings));
});

/** Un par un et sans bloquer : ce qui manque sera repris à la prochaine ouverture. */
async function saveDrawings(ids) {
  const cache = await caches.open(DRAWINGS);
  for (const id of ids) {
    const url = `images/exercices/${id}.webp`;
    if (await cache.match(url)) continue;
    try {
      await cache.add(url);
    } catch {
      return; // plus de réseau
    }
  }
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;
  event.respondWith(url.pathname.includes("/images/exercices/") ? drawing(request) : appFile(request));
});

async function appFile(request) {
  const cache = await caches.open(CACHE);
  return (await cache.match(request.mode === "navigate" ? "index.html" : request, { ignoreSearch: true })) ?? fetch(request);
}

async function drawing(request) {
  const cache = await caches.open(DRAWINGS);
  const saved = await cache.match(request);
  if (saved) return saved;
  const response = await fetch(request);
  if (response.ok) cache.put(request, response.clone());
  return response;
}
