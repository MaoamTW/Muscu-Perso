/** extra.js : noter un exercice fait en dehors du programme, avec ses séries et ses répétitions. */
import { html } from "../core/dom.js";
import { dayKey, formatSets, fromUnit, toUnit, weightUnit } from "../core/format.js";
import { refresh } from "../core/router.js";
import { deleteSession, listSessions, loadContext, saveSession } from "../data/repo.js";
import { lastSets } from "../domain/stats.js";
import { doneItem, extraSession } from "../domain/workout.js";
import { art } from "../ui/figures.js";
import { liveDraft, updateLive } from "../ui/live.js";
import { segments } from "../ui/parts.js";
import { pickExercise } from "../ui/picker.js";
import { openSheet } from "../ui/sheet.js";
import { bindSteppers, readSteppers, stepper } from "../ui/stepper.js";
import { showToast } from "../ui/toast.js";

/** Demande séries, répétitions (ou temps) et poids. Prérempli avec la dernière fois. */
function askResult(exercise, previous, step, askDay) {
  const last = previous[0];
  const long = exercise.muscle === "Cardio";
  let day = "today";
  return openSheet({
    title: exercise.name,
    body: html`
      <form class="stack" novalidate>
        <div class="result-head">${art(exercise.id)}<p class="muted">${previous.length ? `La dernière fois : ${formatSets(previous, exercise.mode)}` : "Note ce que tu as fait."}</p></div>
        <div class="stepper-stack">
          ${stepper({ name: "sets", label: "Séries", value: previous.length || (long ? 1 : 3), min: 1, max: 20 })}
          ${exercise.mode !== "time" ? stepper({ name: "reps", label: "Répétitions par série", value: last?.reps ?? 10, min: 1, max: 999 })
            : long ? stepper({ name: "minutes", label: "Durée", unit: "min", value: Math.round((last?.seconds ?? 600) / 60), min: 1, max: 300 })
              : stepper({ name: "seconds", label: "Temps par série", unit: "s", value: last?.seconds ?? 30, step: 5, min: 1, max: 7200 })}
          ${exercise.mode !== "time" && stepper({ name: "weight", label: exercise.mode === "bodyweight" ? "Lest, si tu en mets" : "Poids", unit: weightUnit(), value: toUnit(last?.weight), step, max: 2000 })}
        </div>
        ${askDay && segments("day", [["today", "Aujourd’hui"], ["yesterday", "Hier"]], day, "Quand")}
        <button type="submit" class="btn btn-primary">Ajouter l’exercice</button>
      </form>`,
    actions: {
      day(button) {
        day = button.dataset.value;
        button.parentElement.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", b === button));
      },
    },
    mount(dialog, close) {
      bindSteppers(dialog);
      dialog.querySelector("form").addEventListener("submit", (event) => {
        event.preventDefault();
        const { sets, reps = null, seconds = null, minutes = null, weight = null } = readSteppers(dialog);
        if (!sets || !(reps || seconds || minutes)) return showToast("Entre tes séries et tes répétitions");
        return close({ sets, reps, seconds: minutes ? minutes * 60 : seconds, weight: weight ? fromUnit(weight) : null, day });
      });
    },
  });
}

/**
 * Renvoie true si l'exercice a été ajouté.
 * session : l'ajouter à cette séance-là. Sinon : à la séance en cours, à celle du même jour, ou à part s'il n'y en a pas.
 */
export async function addExtra({ exercise = null, session = null } = {}) {
  const chosen = exercise ?? (await pickExercise("Quel exercice as-tu fait ?"));
  if (!chosen) return false;
  const { profile, settings } = await loadContext();
  const sessions = await listSessions(profile.id);
  const live = session ? null : liveDraft();
  const step = weightUnit() === "lb" ? 5 : settings.weightStep;
  const result = await askResult(chosen, lastSets(sessions, chosen.id), step, !session && !live);
  if (!result) return false;

  if (live) {
    const item = doneItem(chosen, result);
    await updateLive({ ...liveDraft(), items: [...liveDraft().items, item] });
    showToast(`${chosen.name} ajouté à ta séance`);
    return true;
  }
  const when = new Date();
  if (result.day === "yesterday") when.setDate(when.getDate() - 1);
  const at = session?.finishedAt ?? when.toISOString();
  const item = doneItem(chosen, result, at);
  const target = session ?? sessions.find((s) => dayKey(s.startedAt) === dayKey(when));
  const saved = await saveSession(target ? { ...target, items: [...target.items, item] } : extraSession(profile.id, item, at));
  showToast(target && !target.extra ? `${chosen.name} ajouté à « ${target.dayName} »` : `${chosen.name} noté`, {
    action: "Annuler",
    onAction: async () => {
      const items = saved.items.filter((i) => i.id !== item.id);
      if (items.length) await saveSession({ ...saved, items });
      else await deleteSession(saved.id);
      refresh();
    },
  });
  return true;
}

/** Action prête à brancher sur un bouton. */
export const addExtraHere = async () => (await addExtra()) && refresh();
