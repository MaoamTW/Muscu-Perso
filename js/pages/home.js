/** Aujourd'hui : la prochaine séance, à lancer en un appui. */
import { html, setHtml } from "../core/dom.js";
import { capitalize, dayKey, formatDay, formatMeasure, formatMinutes, plural, startOfWeek } from "../core/format.js";
import { isDemo } from "../core/db.js";
import { go, refresh } from "../core/router.js";
import { activeProgram, listExercises, listSessions, loadContext } from "../data/repo.js";
import { familyNames } from "../data/library/families.js";
import { adaptItems, DURATIONS, estimateSeconds, weeklyGoalOf } from "../domain/plan.js";
import { nextDay, recentProgress, regular, sessionTotals } from "../domain/stats.js";
import { progress } from "../domain/workout.js";
import { scene } from "../ui/figures.js";
import { icon } from "../ui/icons.js";
import { liveDraft } from "../ui/live.js";
import { emptyState, meter, notice, pageHead, row, rows, shortcut, tags } from "../ui/parts.js";
import { openSheet } from "../ui/sheet.js";
import { openDemo } from "./actions.js";
import { addExtraHere } from "./extra.js";
import { finishWorkout } from "./workout.js";

const REMIND_AFTER = 5;
const WEEKDAYS = ["L", "M", "M", "J", "V", "S", "D"];

/** Choix faits sur la carte du jour, gardés tant que l'app est ouverte. */
const chosen = { dayId: null, minutes: null };

function weekStrip(week, goal) {
  const done = new Set(week.map((s) => dayKey(s.startedAt)));
  const monday = startOfWeek();
  const left = goal - week.length;
  return html`
    <section class="card week">
      <p><strong>${left > 0 ? `${plural(week.length, "séance")} sur ${goal}` : "Objectif de la semaine atteint"}</strong>${left > 0 && html` <span class="muted">cette semaine</span>`}</p>
      <ol class="week-days">
        ${WEEKDAYS.map((letter, i) => {
          const date = new Date(monday);
          date.setDate(date.getDate() + i);
          const isDone = done.has(dayKey(date));
          return html`<li class="${isDone ? "is-done" : ""}${dayKey(date) === dayKey() ? " is-today" : ""}" aria-label="${formatDay(date)}${isDone ? ", séance faite" : ""}"><span class="muted small">${letter}</span><span class="week-mark">${isDone ? icon("check") : date.getDate()}</span></li>`;
        })}
      </ol>
    </section>`;
}

const resumeCard = (draft) => {
  const { done, total, ratio } = progress(draft);
  return html`
    <div class="card-title"><h2>${draft.dayName}</h2><p class="muted">${total ? `En cours, ${done} sur ${plural(total, "série")}` : "En cours"}</p></div>
    ${meter(ratio, "Séance en cours", true)}
    <a class="btn btn-primary" href="#/seance">${icon("play")}Reprendre la séance</a>
    <button type="button" class="btn btn-quiet" data-action="end">Mettre fin à la séance</button>`;
};

/** Séance du jour : on peut la raccourcir ou en faire une autre. */
function dayContent(days, next, library) {
  const modes = new Map([...library].map(([id, e]) => [id, e.mode]));
  const day = days.find((d) => d.id === chosen.dayId) ?? next;
  const full = estimateSeconds(day.items, modes);
  const shorter = DURATIONS.filter((minutes) => minutes * 60 < full);
  if (!shorter.includes(chosen.minutes)) chosen.minutes = null;
  const { items } = adaptItems(day.items, chosen.minutes, modes);
  const others = days.filter((d) => d !== day);
  const label = (minutes) => (minutes ? formatMinutes(minutes * 60) : "Complète");
  return html`
    <div class="card-title">
      <h2>${day.name}</h2>
      <p class="muted">${day === next ? "Ta prochaine séance : " : ""}${plural(items.length, "exercice")}, environ ${formatMinutes(estimateSeconds(items, modes))}</p>
    </div>
    ${tags(familyNames(day.items.map((i) => library.get(i.exerciseId)?.muscle)))}
    ${shorter.length > 0 && html`
      <div class="field"><span>Ton temps aujourd’hui</span>
        <div class="segments" role="group" aria-label="Ton temps aujourd’hui">
          ${[...shorter, null].map((m) => html`<button type="button" data-action="minutes" data-value="${m ?? ""}" aria-pressed="${m === chosen.minutes}">${label(m)}</button>`)}
        </div>
      </div>`}
    <a class="btn btn-primary" href="#/apercu/seance/${day.id}${chosen.minutes ? `/${chosen.minutes}` : ""}">${icon("play")}Voir ma séance</a>
    ${others.length > 0 && html`
      <details class="more"><summary>Faire une autre séance${icon("down")}</summary>
        ${rows(others.map((d) => row({ title: d.name, note: plural(d.items.length, "exercice"), action: "day", data: { id: d.id }, end: "next" })))}
      </details>`}`;
}

const progressRow = (item) => {
  const gain = item.now - item.before;
  return row({
    title: item.name, note: `Avant ${formatMeasure(item.before, item.unit)}`, href: `/progres/exercice/${item.id}`, up: gain > 0,
    value: formatMeasure(item.now, item.unit), valueNote: gain === 0 ? "Pareil" : `${gain > 0 ? "+" : "−"}${formatMeasure(Math.abs(gain), item.unit)}`,
  });
};

export async function homePage() {
  const { profile, settings } = await loadContext();
  const [sessions, program, exercises] = await Promise.all([listSessions(profile.id), activeProgram(profile), listExercises()]);
  const library = new Map(exercises.map((e) => [e.id, e]));
  const days = (program?.days ?? []).filter((d) => d.items.length);
  const next = nextDay(program, sessions);
  const goal = weeklyGoalOf(profile, program);
  const week = regular(sessions).filter((s) => new Date(s.startedAt) >= startOfWeek());
  const draft = liveDraft();
  const [last] = sessions;
  const gains = recentProgress(sessions);
  const unsaved = sessions.filter((s) => !settings.lastExportAt || s.finishedAt > settings.lastExportAt).length;
  const backupNeeded = unsaved >= REMIND_AFTER && !isDemo();

  const reminders = () => openSheet({
    title: "Rappels",
    body: html`
      ${(draft || backupNeeded) && rows([
        ...(draft ? [row({ lead: icon("workout"), title: "Reprendre la séance", note: draft.dayName, action: "open", data: { path: "/seance" }, end: "next" })] : []),
        ...(backupNeeded ? [row({ lead: icon("shield"), title: "Faire une sauvegarde", note: `${plural(unsaved, "séance")} à sauvegarder`, action: "open", data: { path: "/profil/sauvegarde" }, end: "next" })] : []),
      ])}
      <p class="muted">${week.length >= goal ? "Objectif de la semaine atteint. Le repos compte aussi." : `Encore ${plural(goal - week.length, "séance")} pour ton objectif de la semaine.`}</p>`,
    actions: { open: (el, close) => close(el.dataset.path) },
  });

  return {
    title: "Aujourd’hui",
    body: html`
      ${scene("salle")}
      ${pageHead({
        title: `Salut ${profile.name}`, note: capitalize(formatDay(new Date())), profile,
        actions: [{ icon: "bell", label: draft || backupNeeded ? "Rappels, à voir" : "Rappels", action: "reminders", alert: Boolean(draft || backupNeeded) }],
      })}
      <div class="columns">
        <div class="stack">
          ${weekStrip(week, goal)}
          ${draft || next ? html`<section class="card day-card">${draft ? resumeCard(draft) : dayContent(days, next, library)}</section>` : emptyState({
            title: program ? "Ton programme est vide" : "Choisis ton objectif",
            text: program ? "Ajoute des exercices à une séance pour pouvoir commencer." : "Tu recevras un programme prêt à suivre.",
            action: html`<a class="btn btn-primary" href="#${program ? `/programmes/${program.id}/modifier` : "/objectif"}">${program ? "Compléter le programme" : "Choisir mon objectif"}</a>`,
          })}
          ${sessions.length === 0 && !isDemo() && html`<button type="button" class="btn btn-quiet" data-action="demo">Voir l’app avec des données d’exemple</button>`}
        </div>
        <div class="stack">
          <div class="shortcuts">
            ${shortcut({ icon: "plus", title: "J’ai fait un autre exercice", note: "Même s’il n’est pas au programme", action: "extra" })}
            ${shortcut({ icon: "biceps", title: "Un muscle précis", note: "Touche-le sur le corps", href: "/corps" })}
            ${next && !draft && shortcut({ icon: "warmup", title: "Échauffement", note: "15 min avant ta séance", href: "/echauffement" })}
          </div>
          ${backupNeeded && notice("shield", `Tes ${unsaved} dernières séances existent seulement sur cet appareil. Fais une copie.`, "/profil/sauvegarde")}
          ${last && html`
            <section class="card"><h2>Dernière séance</h2>
              ${rows([row({ title: last.dayName, note: capitalize(formatDay(last.startedAt)), value: last.extra ? null : formatMinutes(sessionTotals(last).seconds), valueNote: plural(sessionTotals(last).sets, "série"), href: `/seances/${last.id}` })])}
            </section>`}
          ${gains.length > 0 && html`
            <section class="card">
              <div class="card-head"><h2>Progression récente</h2><a class="text-link" href="#/progres">Tout voir</a></div>
              ${rows(gains.map(progressRow))}
            </section>`}
        </div>
      </div>`,
    actions: {
      async reminders() {
        const path = await reminders();
        if (path) go(path);
      },
      minutes(el) {
        chosen.minutes = Number(el.dataset.value) || null;
        setHtml(el.closest(".day-card"), dayContent(days, next, library));
      },
      day(el) {
        chosen.dayId = el.dataset.id;
        setHtml(el.closest(".day-card"), dayContent(days, next, library));
      },
      end: async () => (await finishWorkout(sessions)) || refresh(),
      extra: addExtraHere,
      demo: openDemo,
    },
  };
}
