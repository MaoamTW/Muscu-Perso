/**
 * swipe.js : passer d'un onglet à l'autre au doigt, ou sortir d'une page en glissant vers la droite.
 * Repris de Forge : la page suit le doigt. Un quart d'écran ou un geste vif suffit, sinon elle revient.
 */
import { currentPath, preparePage, showPrepared } from "../core/router.js";
import { vibrate } from "./device.js";

const LOCK_PX = 10;
const LEAVE_RATIO = 0.25;
const FLICK_SPEED = 0.35; // px par ms
const FLICK_MIN_PX = 30;
const RESISTANCE = 0.22;
const SETTLE_MS = 420;
export const EDGE_PX = 40; // bord gauche : retour, même si la page a son propre glissement

let tabs = [];
let gesture = null;
let busy = false;

const view = () => document.querySelector("#view");
const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** side : -1 = page de gauche (doigt vers la droite), 1 = page de droite. */
function targetFor(side) {
  const back = view().querySelector('.page-head [aria-label="Retour"]');
  if (back) return side === -1 ? back.getAttribute("href").slice(1) : null;
  const index = tabs.indexOf(currentPath());
  return index < 0 ? null : (tabs[index + side] ?? null);
}

function place(current, dx) {
  current.dx = dx;
  view().style.transform = `translateX(${dx}px)`;
  if (current.open) current.open.layer.style.transform = `translateX(${current.side * innerWidth + dx}px)`;
}

async function open(current, side) {
  current.open?.layer.remove();
  Object.assign(current, { side, open: null, path: targetFor(side) });
  if (!current.path) return;
  const page = await preparePage(current.path);
  if (!page || current.side !== side || current.over) return;
  const layer = document.createElement("div");
  layer.className = "page-layer";
  layer.append(page.section);
  document.body.append(layer);
  current.open = { layer, page };
  place(current, current.dx);
}

function settle(current, to) {
  const from = current.dx;
  const time = calm() ? 0 : Math.max(180, SETTLE_MS * Math.sqrt(Math.abs(to - from) / innerWidth));
  return new Promise((resolve) => {
    let start = null;
    const frame = (now) => {
      start ??= now;
      const t = time ? Math.min(1, (now - start) / time) : 1;
      place(current, from + (to - from) * (1 - (1 - t) ** 3));
      if (t < 1) requestAnimationFrame(frame);
      else resolve();
    };
    requestAnimationFrame(frame);
  });
}

function reset(current) {
  current.open?.layer.remove();
  view().style.transform = "";
  document.body.classList.remove("is-swiping");
  busy = false;
}

function onStart(event) {
  gesture = null;
  if (busy || event.touches.length !== 1 || document.querySelector("dialog[open]") || document.body.classList.contains("is-immersive")) return;
  const { clientX, clientY } = event.touches[0];
  if (event.target.closest("input, textarea, select, .nav, .live-bar, .dock, .chart, .scroll-x, .segments, .stepper")) return;
  if (event.target.closest("[data-own-swipe]") && clientX > EDGE_PX) return;
  gesture = { x: clientX, y: clientY, dx: 0, locked: false, samples: [] };
}

function onMove(event) {
  if (!gesture) return;
  const { clientX, clientY } = event.touches[0];
  const [dx, dy] = [clientX - gesture.x, clientY - gesture.y];
  if (!gesture.locked) {
    if (Math.abs(dy) > LOCK_PX && Math.abs(dy) >= Math.abs(dx)) gesture = null; // défilement normal
    else if (Math.abs(dx) >= LOCK_PX && Math.abs(dx) > Math.abs(dy) * 1.2) {
      if (!targetFor(-1) && !targetFor(1)) return void (gesture = null);
      Object.assign(gesture, { locked: true, x: clientX });
      busy = true;
      document.documentElement.style.setProperty("--scrolled", `${scrollY}px`); // garde les photos fixes à leur place
      document.body.classList.add("is-swiping");
      event.preventDefault();
    }
    return;
  }
  event.preventDefault();
  gesture.samples = [...gesture.samples.filter((s) => event.timeStamp - s.t < 100), { x: clientX, t: event.timeStamp }];
  const side = dx > 0 ? -1 : 1;
  if (dx && gesture.side !== side) gesture.ready = open(gesture, side).catch((error) => console.error(error));
  place(gesture, gesture.path ? dx : dx * RESISTANCE);
}

async function onEnd(event) {
  const current = gesture;
  gesture = null;
  if (!current?.locked) return;
  await current.ready;
  current.over = true;
  const [first, last] = [current.samples[0], current.samples.at(-1)];
  const speed = first && last.t > first.t ? (last.x - first.x) / (last.t - first.t) : 0;
  const flick = Math.abs(current.dx) > FLICK_MIN_PX && Math.abs(speed) > FLICK_SPEED;
  const goes = event.type !== "touchcancel" && current.open
    && (flick ? Math.sign(speed) === Math.sign(current.dx) : Math.abs(current.dx) > innerWidth * LEAVE_RATIO);
  if (!goes) {
    await settle(current, 0);
    return reset(current);
  }
  vibrate("slide");
  await settle(current, -current.side * innerWidth);
  return showPrepared(current.open.page, () => reset(current));
}

export function initSwipe(tabPaths) {
  tabs = tabPaths;
  document.addEventListener("touchstart", onStart, { passive: true });
  document.addEventListener("touchmove", onMove, { passive: false });
  document.addEventListener("touchend", onEnd);
  document.addEventListener("touchcancel", onEnd);
}
