/** figures.js : les images reprises de Forge. Dessins animés, illustrations des muscles, corps à toucher. */
import { html, trusted } from "../core/dom.js";
import { infoOf } from "../data/catalog.js";
import { bestView, zonesFor } from "../data/library/bodyZones.js";
import { icon } from "./icons.js";

const drawingSrc = (id) => `images/exercices/${id}.webp`;

/** Image fixe d'un dessin. position : 0 = départ, 1 = arrivée. */
export function drawingFrame(exerciseId, position = 0) {
  const drawing = infoOf(exerciseId)?.drawing;
  if (!drawing) return null;
  const frame = Math.round(position * (drawing.n - 1));
  return html`<span class="drawing" style="--ratio:${drawing.w / drawing.h}"><img src="${drawingSrc(drawing.id)}" alt="" loading="lazy" style="width:${drawing.n * 100}%;transform:translateX(${(-frame * 100) / drawing.n}%)" /></span>`;
}

/** Le même dessin, qui bouge en boucle. */
export function drawingMotion(exerciseId) {
  const drawing = infoOf(exerciseId)?.drawing;
  if (!drawing) return null;
  return html`<span class="drawing" style="--ratio:${drawing.w / drawing.h}"><img class="is-playing${drawing.loop ? " is-loop" : ""}" src="${drawingSrc(drawing.id)}" alt="" style="width:${drawing.n * 100}%;--frames:${drawing.n};--last:${(-(drawing.n - 1) * 100) / drawing.n}%" /></span>`;
}

/** Petite vidéo : un appui ouvre la fiche. L'action showExercise est branchée une fois pour toutes dans app.js. */
export const thumb = (exerciseId, name) =>
  infoOf(exerciseId) && html`<button type="button" class="thumb" data-action="showExercise" data-exercise="${exerciseId}" aria-label="Voir la vidéo : ${name}">${drawingMotion(exerciseId)}</button>`;

/** Illustration réaliste : la pose, avec les muscles travaillés en vert. */
export function art(exerciseId) {
  const info = infoOf(exerciseId);
  if (!info) return html`<span class="art is-empty">${icon("dumbbell")}</span>`;
  return html`<span class="art" style="background-position:${info.art.x.toFixed(3)}% ${info.art.y.toFixed(3)}%"></span>`;
}

/** Flèche qui suit le trajet du mouvement. Rien pour une boucle ou un très petit geste. */
export function motionArrow({ path, loop, w, h }) {
  const points = path.map(([x, y]) => [x * w, y * h]);
  const [first, last] = [points[0], points.at(-1)];
  if (loop || Math.hypot(last[0] - first[0], last[1] - first[1]) < 0.06 * w) return null;
  const from = [...points].reverse().find(([x, y]) => Math.hypot(last[0] - x, last[1] - y) > 0.04 * w) ?? first;
  const angle = (Math.atan2(last[1] - from[1], last[0] - from[0]) * 180) / Math.PI;
  const size = Math.round(w * 0.05);
  const shape = `<path d="M${points.map(([x, y]) => `${Math.round(x)} ${Math.round(y)}`).join("L")}"/><path d="M${-size} ${-size}L0 0L${-size} ${size}" transform="translate(${last[0]} ${last[1]}) rotate(${angle})"/>`;
  return trusted(`<svg class="arrow" viewBox="0 0 ${w} ${h}" aria-hidden="true"><g class="halo">${shape}</g><g>${shape}</g></svg>`);
}

/* ---------- Corps ---------- */

const bodyImage = (model, view) => html`<image href="images/corps/${model}-${view}.webp" width="800" height="1400" />`;
const names = { male: "Homme", female: "Femme" };

/** Corps entier : chaque muscle ouvre sa page. */
export const bodyMap = (model, view) => html`
  <svg class="body-map" viewBox="20 0 760 1400" role="group" aria-label="${names[model]}, vue de ${view}">
    ${bodyImage(model, view)}
    ${zonesFor(model, view).map(({ id, label, d }) => html`<a href="#/corps/${id}" class="zone" aria-label="${label}"><path d="${d}" /></a>`)}
  </svg>`;

/** Gros plan sur une zone. */
export function bodyCloseUp(model, zoneId) {
  const { view, centerY } = bestView(zoneId, model);
  const zone = zonesFor(model, view).find(({ id }) => id === zoneId);
  return html`<svg class="body-closeup" viewBox="90 ${Math.round(centerY - 215)} 620 430" aria-hidden="true">${bodyImage(model, view)}<g class="zone is-selected"><path d="${zone.d}" /></g></svg>`;
}

/** Corps dont les muscles s'allument. levels : 0 (éteint) à 1 par zone. */
export function bodyHeat(model, view, levels) {
  const lit = zonesFor(model, view).filter(({ id }) => levels[id] > 0);
  return html`
    <figure>
      <svg class="heat-map" viewBox="20 0 760 1400" role="img" aria-label="Vue de ${view} : ${lit.map(({ label }) => label).join(", ") || "aucun muscle travaillé"}">
        ${bodyImage(model, view)}
        ${lit.map(({ id, d }) => html`<path d="${d}" style="--level:${(0.28 + levels[id] * 0.62).toFixed(2)}" />`)}
      </svg>
      <figcaption class="muted small">${view === "dos" ? "Dos" : "Face"}</figcaption>
    </figure>`;
}

/** Photo fixe derrière le haut de la page : elle s'efface quand on fait défiler (voir app.js). */
export const scene = (name) => html`<div class="scene" aria-hidden="true"><img src="images/${name}.webp" alt="" /></div>`;
