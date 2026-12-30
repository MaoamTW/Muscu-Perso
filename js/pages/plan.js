/** Programme : l'objectif, la semaine, le détail d'une séance, et un bouton pour reprendre là où on en est. */
import { html, setHtml } from "../core/dom.js";
import { formatMinutes, plural } from "../core/format.js";
import { go } from "../core/router.js";
import { hasIcon, icon } from "../ui/icons.js";
import { activeProgram, listExercises, listSessions, loadContext } from "../data/repo.js";
import { buildWeek, dayFigure, estimateSeconds, weeklyGoalOf } from "../domain/plan.js";
import { nextDay } from "../domain/stats.js";
import { progress } from "../domain/workout.js";
import { scene } from "../ui/figures.js";
import { liveDraft } from "../ui/live.js";
import { emptyState, exerciseRow, pageHead, row, rows } from "../ui/parts.js";
import { startDay } from "./actions.js";
import { addExtraHere } from "./extra.js";

const STATUS = { done: "Faite", current: "En cours", todo: "À faire" };

const links = (program) => html`
  <section class="card">
    ${rows([
      row({ lead: icon("plus"), title: "J’ai fait un autre exercice", note: "Hors programme", action: "extra", end: "next" }),
      row({ lead: icon("workout"), title: "Tous les exercices", note: "Vidéos, muscles et conseils", href: "/exercices" }),
      row({ lead: icon("programs"), title: "Mes programmes", note: program ? "Modifier, changer ou en créer un" : "En créer un moi-même", href: "/programmes" }),
    ])}
  </section>`;

export async function planPage() {
  const { profile } = await loadContext();
  const [sessions, program, exercises] = await Promise.all([listSessions(profile.id), activeProgram(profile), listExercises()]);
  const head = html`${scene("programme")}${pageHead({ title: "Programme", note: "Ton plan d’entraînement", profile })}`;
  const next = nextDay(program, sessions);
  if (!next) {
    return {
      title: "Programme",
      body: html`${head}<div class="stack">
        ${emptyState({
          title: program ? `« ${program.name} » est vide` : "Aucun objectif",
          text: program ? "Ajoute des exercices à une séance pour pouvoir commencer." : "Choisis ton objectif pour créer ton programme.",
          action: html`<a class="btn btn-primary" href="#${program ? `/programmes/${program.id}/modifier` : "/objectif"}">${program ? "Compléter le programme" : "Choisir un objectif"}</a>`,
        })}
        ${links(program)}</div>`,
      actions: { extra: addExtraHere },
    };
  }

  const library = new Map(exercises.map((e) => [e.id, e]));
  const modes = new Map(exercises.map((e) => [e.id, e.mode]));
  const draft = liveDraft();
  const goal = weeklyGoalOf(profile, program);
  const week = buildWeek(program, goal, sessions, draft);
  const letters = program.days.filter((d) => d.items.length);
  const slotName = (slot, rank) => `Séance ${letters.length > 1 ? String.fromCharCode(65 + letters.indexOf(slot.day)) : rank + 1}`;
  const goalIcon = `goal-${program.objectiveId}`;
  let selected = week.next < 0 ? week.slots.length - 1 : week.next;

  const detail = () => {
    const slot = week.slots[selected];
    const { items } = slot.day;
    const sets = slot.status === "current" && progress(draft);
    return html`
      <div class="card-head">
        <div class="card-title"><h2>${slotName(slot, selected)} : ${slot.day.name}</h2>
        <p class="muted">${plural(items.length, "exercice")}, ${sets ? `${sets.done} sur ${plural(sets.total, "série")}` : `environ ${formatMinutes(estimateSeconds(items, modes))}`}</p></div>
        <span class="tag${slot.status === "todo" ? " muted" : ""}">${STATUS[slot.status]}</span>
      </div>
      ${rows(items.map((item) => exerciseRow(item, library)))}
      ${slot.status === "done" && html`<a class="btn btn-secondary" href="#/seances/${slot.session.id}">Voir le résultat</a>`}
      ${slot.status === "todo" && selected !== week.next && !draft && html`<a class="btn btn-secondary" href="#/apercu/seance/${slot.day.id}">Faire plutôt cette séance</a>`}`;
  };

  return {
    title: "Programme",
    body: html`
      ${head}
      <div class="columns">
        <div class="stack">
          <section class="card">
            <div class="card-head">
              <span class="goal-mark">${icon(hasIcon(goalIcon) ? goalIcon : "programs")}</span>
              <div class="card-title"><h2>${program.name}</h2><p class="muted">${plural(goal, "séance")} par semaine</p></div>
              <a class="icon-btn" href="#/objectif" aria-label="Changer d’objectif">${icon("edit")}</a>
            </div>
            ${program.description && html`<p class="muted">${program.description}</p>`}
            <button type="button" class="btn btn-primary btn-tall" data-action="resume">${icon("play")}<span>Reprendre le programme<small>${draft ? `Séance en cours : ${draft.dayName}` : `Prochaine séance : ${next.name}`}</small></span></button>
          </section>
          <section class="card">
            <div class="card-head"><h2>Ta semaine</h2><p class="muted">Semaine ${week.week}, ${week.done} sur ${goal}</p></div>
            <div class="week-cards scroll-x" role="group" aria-label="Séances de la semaine">
              ${week.slots.map((slot, rank) => html`
                <button type="button" class="week-card is-${slot.status}" data-action="slot" data-rank="${rank}" aria-pressed="${rank === selected}">
                  <img src="images/zones/${dayFigure(slot.day.items)}.webp" width="240" height="280" alt="" />
                  <strong>${slotName(slot, rank)}</strong><small>${slot.day.name}</small>
                  <span class="week-status">${slot.status === "done" && icon("check")}${STATUS[slot.status]}</span>
                </button>`)}
            </div>
          </section>
          ${program.note && html`<p class="muted small program-note">${program.note}</p>`}
        </div>
        <div class="stack">
          <section class="card" id="day-detail" aria-live="polite">${detail()}</section>
          ${links(program)}
        </div>
      </div>`,
    actions: {
      resume: () => (draft ? go("/seance") : startDay(program, next)),
      slot(button) {
        selected = Number(button.dataset.rank);
        button.parentElement.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", b === button));
        setHtml(document.querySelector("#day-detail"), detail());
      },
      extra: addExtraHere,
    },
    mount(root) {
      const cards = root.querySelector(".week-cards");
      const card = cards.children[selected];
      cards.scrollLeft = card.offsetLeft - (cards.clientWidth - card.offsetWidth) / 2;
    },
  };
}
