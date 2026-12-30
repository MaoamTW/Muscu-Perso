/** Aperçu : les exercices dans l'ordre, avec leur petite vidéo, puis un seul bouton. */
import { html } from "../core/dom.js";
import { formatMinutes, formatTarget, plural } from "../core/format.js";
import { go } from "../core/router.js";
import { activeProgram, listExercises, listPrograms, loadContext } from "../data/repo.js";
import { ZONES } from "../data/library/bodyZones.js";
import { adaptItems, estimateSeconds, zoneDay } from "../domain/plan.js";
import { art, thumb } from "../ui/figures.js";
import { icon } from "../ui/icons.js";
import { liveDraft } from "../ui/live.js";
import { mark, pageHead, segments } from "../ui/parts.js";
import { startDay } from "./actions.js";

const EQUIPMENT = { materiel: "gear", "sans-materiel": "body" };

/** Séance d'un programme. minutes : version raccourcie. */
export async function previewDayPage({ id, minutes = null }) {
  const { profile } = await loadContext();
  const active = await activeProgram(profile);
  const program = [active, ...(await listPrograms())].find((p) => p?.days.some((d) => d.id === id));
  const day = program?.days.find((d) => d.id === id);
  if (!day?.items.length) return { redirect: "/" };
  return preview({ program, day, minutes: Number(minutes) || null, back: program === active ? "/" : `/programmes/${program.id}` });
}

/** Séance type d'un muscle, depuis Corps. */
export function previewZonePage({ zone, equipment }) {
  if (!ZONES[zone] || !EQUIPMENT[equipment]) return { redirect: "/corps" };
  return preview({
    program: null, day: zoneDay(zone, EQUIPMENT[equipment]), back: `/corps/${zone}`, title: ZONES[zone].label,
    choice: segments("equipment", [["materiel", "Avec matériel"], ["sans-materiel", "Poids du corps"]], equipment, "Matériel"),
    actions: { equipment: (el) => go(`/apercu/muscle/${zone}/${el.dataset.value}`, { replace: true }) },
  });
}

async function preview({ program, day, minutes = null, back, title = day.name, choice = null, actions = {} }) {
  const exercises = await listExercises();
  const library = new Map(exercises.map((e) => [e.id, e]));
  const modes = new Map(exercises.map((e) => [e.id, e.mode]));
  const { items, adjustments } = adaptItems(day.items, minutes, modes);
  return {
    title,
    focus: true,
    body: html`
      ${pageHead({ title, note: `${plural(items.length, "exercice")}, environ ${formatMinutes(estimateSeconds(items, modes))}`, back })}
      <div class="stack">
        ${choice}
        ${adjustments.length > 0 && html`<p class="muted small">Adaptée à ${formatMinutes(minutes * 60)} : ${adjustments.join(", ")}.</p>`}
        <ol class="card preview">
          ${items.map((item, i) => {
            const exercise = library.get(item.exerciseId);
            const name = exercise?.name ?? "Exercice retiré";
            return html`<li>${mark(i + 1)}<span class="row-main">${name}<small class="muted">${[formatTarget(item, exercise?.mode), item.note].filter(Boolean).join(", ")}</small></span>${thumb(item.exerciseId, name) ?? art(item.exerciseId)}</li>`;
          })}
        </ol>
      </div>
      <div class="dock"><button type="button" class="btn btn-primary btn-tall" data-action="begin">${icon("play")}${liveDraft() ? "Reprendre la séance en cours" : "Commencer la séance"}</button></div>`,
    actions: { ...actions, begin: () => startDay(program, day, { items, minutes, adjustments }) },
  };
}
