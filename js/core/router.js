/**
 * router.js : une adresse (#/programmes/123) = une page.
 * Une page est une fonction async (params) => { title, body, actions, mount, focus, immersive }.
 */
import { bindActions, html, setHtml } from "./dom.js";
import { showToast } from "../ui/toast.js";

let routes = [];
let view = null;
let afterRender = () => {};
let orderOf = () => [0, 0];
let renderId = 0;
let cleanup = null;
let shownPath = null;
const scrolls = new Map();

export const currentPath = () => location.hash.replace(/^#/, "") || "/";

export function go(path, { replace = false } = {}) {
  if (path === currentPath()) return refresh();
  if (!replace) {
    location.hash = path;
    return undefined;
  }
  history.replaceState(null, "", `#${path}`);
  return showCurrent();
}

export const goBack = (fallback) => (history.length > 1 && shownPath ? history.back() : go(fallback, { replace: true }));

function match(path) {
  for (const [pattern, page] of routes) {
    const names = [];
    const regex = new RegExp(`^${pattern.replace(/:(\w+)/g, (_, name) => (names.push(name), "([^/]+)"))}$`);
    const found = path.match(regex);
    if (found) return { page, params: Object.fromEntries(names.map((name, i) => [name, decodeURIComponent(found[i + 1])])) };
  }
  return null;
}

/** Sens de la transition : onglet suivant ou page plus profonde = on avance. */
function direction(from, to) {
  if (!from) return "";
  const [oldTab, oldDepth] = orderOf(from);
  const [tab, depth] = orderOf(to);
  const step = tab - oldTab || depth - oldDepth;
  return step > 0 ? " page-forward" : step < 0 ? " page-back" : "";
}

/** Redessine la page actuelle sans bouger. */
export const refresh = () => showCurrent({ keepScroll: true });

async function load(path) {
  const found = match(path);
  if (!found) return { redirect: "/" };
  try {
    return await found.page(found.params);
  } catch (error) {
    console.error(error);
    return errorPage(error);
  }
}

function createSection(page, className) {
  const section = document.createElement("section");
  section.className = className;
  setHtml(section, page.body);
  bindActions(section, page.actions ?? {}, (error) => showToast(error.message || "Quelque chose n’a pas marché."));
  return section;
}

/** Page voisine, dessinée sans être affichée : elle suit le doigt (voir swipe.js). */
export async function preparePage(path) {
  const page = await load(path);
  return page.redirect ? null : { path, page, section: createSection(page, "page") };
}

let prepared = null;
/** Affiche une page déjà dessinée. done est appelé une fois l’échange fait. */
export function showPrepared(next, done) {
  prepared = { ...next, done };
  location.hash = next.path;
}

async function showCurrent({ keepScroll = false } = {}) {
  const path = currentPath();
  const ready = prepared;
  prepared = null;
  const id = ++renderId;
  const isReady = ready?.path === path;
  const page = isReady ? ready.page : await load(path);
  if (id !== renderId) return ready?.done(); // une autre page a été demandée entre-temps
  if (page.redirect) return go(page.redirect, { replace: true });

  const samePage = path === shownPath;
  const scroll = keepScroll || samePage ? window.scrollY : (scrolls.get(path) ?? 0);
  cleanup?.();
  const section = isReady ? ready.section : createSection(page, `page${samePage ? "" : ` page-enter${direction(shownPath, path)}`}`);
  view.replaceChildren(section);
  cleanup = page.mount?.(section) ?? null;
  shownPath = path;
  document.title = page.title ? `${page.title}, Muscu perso` : "Muscu perso";
  afterRender({ path, focus: Boolean(page.focus || page.immersive), immersive: Boolean(page.immersive) });
  window.scrollTo(0, scroll);
  ready?.done();
  if (!samePage) section.querySelector("h1")?.focus({ preventScroll: true });
  return undefined;
}

const errorPage = (error) => ({
  title: "Erreur",
  body: html`
    <header class="page-head"><h1 tabindex="-1">Cette page n’a pas pu s’ouvrir</h1></header>
    <div class="card stack">
      <p>Tes données n’ont pas changé. ${error.message}</p>
      <button type="button" class="btn btn-primary" data-action="retry">Réessayer</button>
    </div>`,
  actions: { retry: refresh },
});

/** order(adresse) => [rang de l’onglet, profondeur] */
export function startRouter(table, element, { order, onRender }) {
  orderOf = order;
  routes = table;
  view = element;
  afterRender = onRender;
  history.scrollRestoration = "manual";
  window.addEventListener("hashchange", () => {
    if (shownPath) scrolls.set(shownPath, window.scrollY);
    document.querySelectorAll("dialog[open]").forEach((dialog) => dialog.close());
    showCurrent();
  });
  return showCurrent();
}
