/** exercise-sheet.js : la fiche d'un exercice. Vidéo, étapes, muscles et conseil. */
import { html } from "../core/dom.js";
import { currentPath, go, refresh } from "../core/router.js";
import { infoOf, musclesLabel } from "../data/catalog.js";
import { listExercises } from "../data/repo.js";
import { drawingFrame, drawingMotion, motionArrow } from "./figures.js";
import { icon } from "./icons.js";
import { openSheet } from "./sheet.js";

/** goal : consigne de la séance, facultative. from : le bouton touché, d'où la fiche s'agrandit. */
export async function showExercise(exerciseId, { goal = "", from = null } = {}) {
  const exercise = (await listExercises()).find((e) => e.id === exerciseId);
  const info = infoOf(exerciseId);
  if (!exercise && !info) return;
  const drawing = info?.drawing;
  const steps = drawing?.loop ? [[0, "Étape 1"], [1 / 3, "Étape 2"], [2 / 3, "Étape 3"]] : [[0, "Départ"], [0.5, "Mouvement"], [1, "Arrivée"]];
  const inSession = currentPath() === "/seance";
  const answer = await openSheet({
    title: exercise?.name ?? info.name,
    tall: Boolean(drawing),
    from,
    body: html`
      ${goal && html`<p><strong>${goal}</strong></p>`}
      <p class="muted">${musclesLabel(exerciseId) || exercise?.muscle}</p>
      ${drawing ? html`
        <button type="button" class="paper paper-big" data-action="play" aria-label="Mettre la vidéo en pause">${drawingMotion(exerciseId)}</button>
        <p class="error" hidden>Dessin pas encore téléchargé. Réessaie avec du réseau.</p>
        <h3>Étape par étape</h3>
        <ol class="steps-row${drawing.w > drawing.h * 1.1 ? " is-wide" : ""}">
          ${steps.map(([position, label], i) => html`<li><span class="paper">${drawingFrame(exerciseId, position)}${i === 1 && motionArrow(drawing)}</span><span class="muted small">${label}</span></li>`)}
        </ol>` : html`<p class="muted">Exercice créé par toi : pas de dessin.</p>`}
      ${info && html`<h3>À retenir</h3><p>${info.tip}</p>`}
      ${exercise && !inSession && html`<div class="sheet-actions">
        <button type="button" class="btn btn-secondary" data-action="add">${icon("plus")}J’ai fait cet exercice</button>
        <button type="button" class="btn btn-quiet" data-action="progress">Voir ma progression</button>
      </div>`}`,
    actions: {
      play(button) {
        const paused = button.classList.toggle("is-paused");
        button.setAttribute("aria-label", paused ? "Relancer la vidéo" : "Mettre la vidéo en pause");
      },
      add: (_, close) => close("add"),
      progress: (_, close) => close("progress"),
    },
    mount(dialog) {
      dialog.querySelector(".paper-big img")?.addEventListener("error", () => (dialog.querySelector(".error").hidden = false));
    },
  });
  if (answer === "progress") go(`/progres/exercice/${exerciseId}`);
  if (answer === "add") {
    const { addExtra } = await import("../pages/extra.js"); // chargé ici : extra.js ouvre aussi des fiches
    if (await addExtra({ exercise })) refresh();
  }
}
