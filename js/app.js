/** app.js : point de départ. Adresses, navigation, profil, séance en cours, mises à jour. */
import { bindActions, html, setHtml } from "./core/dom.js";
import { isDemo } from "./core/db.js";
import { formatClock } from "./core/format.js";
import { currentPath, go, refresh, startRouter } from "./core/router.js";
import { CATALOG } from "./data/catalog.js";
import { loadContext, updateSettings } from "./data/repo.js";
import { seedIfNeeded } from "./data/seed.js";
import { remaining } from "./domain/rest.js";
import { progress } from "./domain/workout.js";
import { homePage } from "./pages/home.js";
import { goalPage } from "./pages/goal.js";
import { planPage } from "./pages/plan.js";
import { programEditPage, programPage, programsPage } from "./pages/programs.js";
import { exercisesPage } from "./pages/exercises.js";
import { bodyPage, bodyPartPage } from "./pages/body.js";
import { previewDayPage, previewZonePage } from "./pages/preview.js";
import { workoutPage } from "./pages/workout.js";
import { warmupPage } from "./pages/warmup.js";
import { summaryPage } from "./pages/summary.js";
import { progressPage } from "./pages/progress.js";
import { recordsPage } from "./pages/records.js";
import { historyPage, resetHistoryView, sessionPage } from "./pages/history.js";
import { profilePage } from "./pages/profile.js";
import { backupPage } from "./pages/backup.js";
import { quitDemo } from "./pages/actions.js";
import { watchScreenGap, watchTaps } from "./ui/device.js";
import { showExercise } from "./ui/exercise-sheet.js";
import { icon } from "./ui/icons.js";
import { liveDraft, loadLive, onLive } from "./ui/live.js";
import { openSheet } from "./ui/sheet.js";
import { initSwipe } from "./ui/swipe.js";
import { showToast } from "./ui/toast.js";

const ROUTES = [
  ["/", homePage],
  ["/objectif", goalPage],
  ["/apercu/seance/:id", previewDayPage],
  ["/apercu/seance/:id/:minutes", previewDayPage],
  ["/apercu/muscle/:zone/:equipment", previewZonePage],
  ["/seance", workoutPage],
  ["/echauffement", warmupPage],
  ["/programme", planPage],
  ["/programmes", programsPage],
  ["/programmes/:id", programPage],
  ["/programmes/:id/modifier", programEditPage],
  ["/exercices", exercisesPage],
  ["/corps", bodyPage],
  ["/corps/:id", bodyPartPage],
  ["/progres", summaryPage],
  ["/progres/seances", historyPage],
  ["/progres/records", recordsPage],
  ["/progres/exercice", progressPage],
  ["/progres/exercice/:id", progressPage],
  ["/seances/:id", sessionPage],
  ["/profil", profilePage],
  ["/profil/sauvegarde", backupPage],
];

/** Les cinq onglets de Forge. Le dernier élément : les adresses qui appartiennent à l’onglet. */
const TABS = [
  ["/", "home", "Aujourd’hui", ["/apercu/seance", "/seance", "/echauffement"]],
  ["/programme", "programs", "Programme", ["/programmes", "/exercices", "/objectif"]],
  ["/corps", "body", "Corps", ["/apercu/muscle"]],
  ["/progres", "progress", "Progrès", ["/seances"]],
  ["/profil", "user", "Profil", []],
];

const nav = document.querySelector("#nav");
const liveBar = document.querySelector("#live-bar");
let focus = false;

const under = (path, root) => path === root || path.startsWith(`${root}/`);
const tabOf = (path) => TABS.findIndex(([href, , , also]) => path === href || (href !== "/" && under(path, href)) || also.some((root) => under(path, root)));
/** Pages au même niveau dans Progrès : elles se rangent dans l’ordre de leurs onglets. */
const DEPTH = { "/progres": 1, "/progres/seances": 1.1, "/progres/records": 1.2, "/programmes": 2, "/objectif": 2, "/exercices": 2, "/echauffement": 2, "/seance": 5 };
const order = (path) => [tabOf(path), path === "/" ? 0 : (DEPTH[path] ?? path.split("/").length)];

/** Les onglets restent en place : seule la pastille glisse de l’ancien vers le nouveau. */
function drawNav(path) {
  if (!nav.children.length) {
    setHtml(nav, html`${TABS.map(([href, name, label]) => html`<a href="#${href}" class="tab">${icon(name)}<span class="tab-label">${label}</span></a>`)}`);
  }
  const tabs = [...nav.children];
  const old = tabs.findIndex((tab) => tab.hasAttribute("aria-current"));
  const now = tabOf(path);
  if (old === now) return;
  const before = tabs.map((tab) => tab.getBoundingClientRect());
  tabs.forEach((tab, i) => (i === now ? tab.setAttribute("aria-current", "page") : tab.removeAttribute("aria-current")));
  if (old < 0 || now < 0 || !before[0].width || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  tabs.forEach((tab, i) => {
    const from = before[i === now ? old : i].left - tab.getBoundingClientRect().left;
    tab.animate([{ transform: `translateX(${from}px)` }, { transform: "none" }], { duration: 240, easing: "cubic-bezier(0.2, 0.8, 0.2, 1)" });
  });
}

/** Barre « Reprendre » : sur les onglets, sauf Aujourd’hui et Programme qui la proposent déjà en grand. */
function drawLiveBar(type) {
  const draft = liveDraft();
  const visible = Boolean(draft) && !focus && !["/", "/programme"].includes(currentPath());
  liveBar.hidden = !visible;
  document.body.classList.toggle("has-live-bar", visible);
  if (!visible) return;
  if (type === "tick" && liveBar.querySelector(".live-bar-time")) {
    liveBar.querySelector(".live-bar-time").textContent = formatClock(remaining(draft.rest));
    return;
  }
  const { done, total } = progress(draft);
  setHtml(liveBar, html`<span>Reprendre la séance</span><span class="${draft.rest ? "live-bar-time" : ""}">${draft.rest ? formatClock(remaining(draft.rest)) : `${done}/${total}`}</span>`);
}

async function openProfile() {
  const { profile, profiles } = await loadContext();
  const answer = await openSheet({
    title: "Qui s’entraîne ?",
    body: html`
      <div class="people">
        ${profiles.map((p) => html`<button type="button" class="person" data-action="choose" data-id="${p.id}" aria-pressed="${p.id === profile.id}"><span class="avatar" aria-hidden="true">${p.name.charAt(0)}</span>${p.name}</button>`)}
      </div>`,
    actions: { choose: (el, close) => close(el.dataset.id) },
  });
  if (!answer || answer === profile.id) return;
  await updateSettings({ currentProfileId: answer });
  resetHistoryView();
  await loadLive();
  refresh();
}

/** Les photos du haut sont fixes : elles s’effacent quand le contenu passe dessus. */
function watchScenes() {
  window.addEventListener("scroll", () => {
    const photo = document.querySelector("#view .scene");
    if (photo) photo.style.opacity = Math.max(0, 1 - Math.max(0, scrollY) / 260);
  }, { passive: true });
}

function watchUpdates() {
  if (!("serviceWorker" in navigator)) return;
  let asked = false;
  const offer = (worker) => {
    if (!worker || !navigator.serviceWorker.controller) return; // première installation : rien à proposer
    const show = () => showToast("Nouvelle version disponible", {
      action: "Mettre à jour", sticky: true, onAction: () => { asked = true; worker.postMessage("activate"); },
    });
    // Jamais pendant une séance : on attend qu’elle soit finie.
    if (!liveDraft()) show();
    else {
      const stop = onLive(() => {
        if (liveDraft()) return;
        stop();
        setTimeout(show, 4000);
      });
    }
  };
  navigator.serviceWorker.addEventListener("controllerchange", () => asked && location.reload());
  // Les dessins se téléchargent en arrière-plan, pour marcher aussi sans réseau.
  navigator.serviceWorker.ready.then(({ active }) => active.postMessage({ drawings: [...CATALOG.keys()] }));
  navigator.serviceWorker.register("service-worker.js").then((registration) => {
    const follow = (worker) => worker?.addEventListener("statechange", () => worker.state === "installed" && offer(worker));
    offer(registration.waiting);
    follow(registration.installing); // le téléchargement a pu commencer avant qu’on écoute
    registration.addEventListener("updatefound", () => follow(registration.installing));
    document.addEventListener("visibilitychange", () => !document.hidden && registration.update().catch(() => {}));
  }).catch((error) => console.warn("Mode hors ligne indisponible :", error));
}

async function start() {
  await seedIfNeeded();
  await loadLive();
  watchScreenGap();
  watchTaps();
  watchScenes();
  initSwipe(TABS.map(([href]) => href));
  bindActions(document.body, {
    openProfile,
    quitDemo,
    showExercise: (el) => showExercise(el.dataset.exercise, { goal: el.dataset.goal, from: el.querySelector(".art") ?? el }),
  }, (error) => showToast(error.message));
  document.querySelector("#demo-bar").hidden = !isDemo();
  document.body.classList.toggle("is-demo", isDemo());
  onLive(drawLiveBar);
  await startRouter(ROUTES, document.querySelector("#view"), {
    order,
    onRender(page) {
      focus = page.focus;
      document.body.classList.toggle("is-focus", page.focus);
      document.body.classList.toggle("is-immersive", page.immersive);
      document.body.classList.toggle("has-dock", Boolean(document.querySelector(".page > .dock")));
      drawNav(page.path);
      drawLiveBar();
    },
  });
  navigator.storage?.persist?.().catch(() => {}); // demande au navigateur de ne jamais effacer les données
  watchUpdates();
}

start().catch((error) => {
  console.error(error);
  setHtml(document.querySelector("#view"), html`
    <section class="page"><header class="page-head"><h1>L’app n’a pas pu s’ouvrir</h1></header>
    <div class="card"><p>${error.message}</p><p class="muted">Tes données n’ont pas été touchées. Ferme l’app puis rouvre-la. En navigation privée, elle ne peut rien enregistrer.</p></div></section>`);
});
