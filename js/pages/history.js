/** Progrès, séances : calendrier, liste, et ce qui a vraiment été fait. */
import { html, setHtml } from "../core/dom.js";
import { capitalize, dayKey, formatDate, formatDay, formatMinutes, formatMonth, formatMeasure, formatSet, formatTarget, formatVolume, plural, weightUnit } from "../core/format.js";
import { go, refresh } from "../core/router.js";
import { deleteSession, getSession, listSessions, loadContext, saveSession } from "../data/repo.js";
import { newRecords, regular, sessionTotals, weeklyCounts } from "../domain/stats.js";
import { weekBars } from "../ui/charts.js";
import { familyNames } from "../data/library/families.js";
import { art } from "../ui/figures.js";
import { icon } from "../ui/icons.js";
import { emptyState, facts, mark, pageHead, progressTabs, recordRow, row, rows } from "../ui/parts.js";
import { confirmSheet } from "../ui/sheet.js";
import { showToast } from "../ui/toast.js";
import { addExtra, addExtraHere } from "./extra.js";
import { fixSetSheet } from "./workout.js";

/** Mois affiché et jour choisi : gardés quand on revient d’une séance. */
const shown = { month: null, day: null };
const FEELING = { easy: "Facile", good: "Bien", failed: "Ratée, non comptée" };
const firstOfMonth = (date) => new Date(date.getFullYear(), date.getMonth(), 1);

const sessionRow = (session) => {
  const totals = sessionTotals(session);
  return row({
    title: session.dayName, note: [capitalize(formatDay(session.startedAt)), familyNames(session.items.map((i) => i.muscle)).join(", ")].filter(Boolean).join(". "), href: `/seances/${session.id}`,
    value: session.extra ? null : formatMinutes(totals.seconds), valueNote: plural(totals.sets, "série"),
  });
};

function calendar(month, sessions) {
  const trained = new Set(sessions.map((s) => dayKey(s.startedAt)));
  const today = dayKey();
  const offset = (month.getDay() + 6) % 7;
  const days = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const isLastMonth = month >= firstOfMonth(new Date());
  return html`
    <div class="card-head">
      <button type="button" class="icon-btn" data-action="month" data-by="-1" aria-label="Mois précédent">${icon("back")}</button>
      <h2 aria-live="polite">${capitalize(formatMonth(month))}</h2>
      <button type="button" class="icon-btn" data-action="month" data-by="1" aria-label="Mois suivant"${isLastMonth ? html` disabled` : ""}>${icon("next")}</button>
    </div>
    <div class="calendar">
      ${["Lu", "Ma", "Me", "Je", "Ve", "Sa", "Di"].map((d) => html`<span class="muted" aria-hidden="true">${d}</span>`)}
      ${Array.from({ length: offset }, () => html`<span></span>`)}
      ${Array.from({ length: days }, (_, i) => {
        const date = new Date(month.getFullYear(), month.getMonth(), i + 1);
        const key = dayKey(date);
        const classes = `day${trained.has(key) ? " is-trained" : ""}${key === today ? " is-today" : ""}`;
        return trained.has(key)
          ? html`<button type="button" class="${classes}" data-action="day" data-day="${key}" aria-pressed="${key === shown.day}" aria-label="${formatDay(date)}, séance faite">${i + 1}</button>`
          : html`<span class="${classes}">${i + 1}</span>`;
      })}
    </div>`;
}

export async function historyPage() {
  const { profile } = await loadContext();
  const sessions = await listSessions(profile.id);
  shown.month ??= firstOfMonth(new Date());

  const inMonth = () => sessions.filter((s) => {
    const date = new Date(s.startedAt);
    return shown.day ? dayKey(date) === shown.day : date >= shown.month && firstOfMonth(date).getTime() === shown.month.getTime();
  });
  const list = () => {
    const found = inMonth();
    const title = shown.day ? capitalize(formatDay(`${shown.day}T12:00`)) : plural(found.length, "séance");
    return html`
      <div class="card-head"><h2>${title}</h2>${shown.day && html`<button type="button" class="text-link" data-action="allDays">Tout le mois</button>`}</div>
      ${found.length ? rows(found.map(sessionRow)) : html`<p class="muted">Pas de séance ce mois-ci.</p>`}`;
  };
  const draw = (root) => {
    setHtml(root.querySelector(".cal-card"), calendar(shown.month, sessions));
    setHtml(root.querySelector(".list-card"), list());
  };
  const pageOf = (el) => el.closest(".page");

  return {
    title: "Séances",
    body: html`
      ${pageHead({ title: "Progrès", note: `Séances de ${profile.name}`, profile, actions: [{ icon: "plus", label: "Ajouter un exercice fait hors programme", action: "extra" }] })}
      ${progressTabs("/progres/seances")}
      ${sessions.length === 0 ? emptyState({
        title: "Aucune séance pour l’instant",
        text: "Chaque séance terminée est gardée ici, avec les exercices et les poids réels.",
        action: html`<a class="btn btn-primary" href="#/programme">Voir mon programme</a>`,
      }) : html`
        <div class="columns">
          <div class="stack">
            <section class="card cal-card">${calendar(shown.month, sessions)}</section>
            <section class="card"><h2>Tes semaines</h2>${weekBars(weeklyCounts(regular(sessions), 8))}</section>
          </div>
          <section class="card list-card">${list()}</section>
        </div>`}`,
    actions: {
      extra: addExtraHere,
      month(el) {
        shown.month = new Date(shown.month.getFullYear(), shown.month.getMonth() + Number(el.dataset.by), 1);
        shown.day = null;
        const root = pageOf(el);
        draw(root);
        const same = root.querySelector(`[data-action="month"][data-by="${el.dataset.by}"]`);
        (same.disabled ? root.querySelector('[data-action="month"]') : same).focus();
      },
      day(el) {
        shown.day = shown.day === el.dataset.day ? null : el.dataset.day;
        const { day } = el.dataset;
        const root = pageOf(el);
        draw(root);
        root.querySelector(`[data-day="${day}"]`).focus();
      },
      allDays(el) {
        shown.day = null;
        draw(pageOf(el));
      },
    },
  };
}

/** Oublie le mois et le jour affichés (changement de profil, import). */
export const resetHistoryView = () => Object.assign(shown, { month: null, day: null });

export async function sessionPage({ id }) {
  const [{ settings }, session] = await Promise.all([loadContext(), getSession(id)]);
  if (!session) return { redirect: "/progres/seances" };
  const totals = sessionTotals(session);
  const records = newRecords(session, await listSessions(session.profileId));
  return {
    title: session.dayName,
    body: html`
      ${pageHead({
        title: session.dayName, back: "/progres/seances", note: formatDate(session.startedAt),
        actions: [{ icon: "trash", label: "Supprimer la séance", action: "remove" }],
      })}
      <div class="stack">
        <section class="card">
          ${facts([...(session.extra ? [] : [[formatMinutes(totals.seconds), "Durée"]]), [totals.sets, totals.sets > 1 ? "Séries" : "Série"], ...(totals.volume ? [[formatVolume(totals.volume), "Soulevés"]] : [])])}
          ${session.programName && html`<p class="muted">${session.programName}</p>`}
          ${session.note && html`<p>${session.note}</p>`}
        </section>
        ${records.length > 0 && html`<section class="card"><h2>${records.length > 1 ? "Records battus" : "Record battu"}</h2>
          ${rows(records.map((r) => recordRow({ title: r.name, note: `Avant ${formatMeasure(r.previous, r.unit)}`, value: formatMeasure(r.value, r.unit), href: `/progres/exercice/${r.exerciseId}` })))}</section>`}
        <div class="tiles">
          ${session.items.map((item) => html`
            <section class="card">
              <div class="card-head">
                ${art(item.exerciseId)}
                <div class="card-title"><h2>${item.name}</h2><p class="muted">${item.original ? `Remplace ${item.original}` : item.added ? "Hors programme" : item.target ? `Prévu : ${formatTarget(item.target, item.mode)}` : ""}</p></div>
                <span class="tools">
                  <a class="icon-btn" href="#/progres/exercice/${item.exerciseId}" aria-label="Voir la progression de ${item.name}">${icon("progress")}</a>
                  ${item.added && html`<button type="button" class="icon-btn" data-action="removeItem" data-item="${item.id}" aria-label="Retirer ${item.name}">${icon("trash")}</button>`}
                </span>
              </div>
              ${rows(item.sets.map((set, i) => row({
                lead: mark(i + 1), title: formatSet(set, item.mode), note: FEELING[set.feeling] ?? null, action: "fix", data: { item: item.id, set: set.id }, end: "edit", label: `Corriger la série ${i + 1} de ${item.name}`,
              })))}
            </section>`)}
        </div>
        <button type="button" class="btn btn-secondary" data-action="extra">${icon("plus")}Ajouter un exercice à cette séance</button>
      </div>`,
    actions: {
      extra: async () => (await addExtra({ session })) && refresh(),
      async removeItem(el) {
        const before = structuredClone(session);
        const items = session.items.filter((i) => i.id !== el.dataset.item);
        if (items.length) await saveSession({ ...session, items });
        else await deleteSession(id);
        if (items.length) await refresh();
        else await go("/progres/seances", { replace: true });
        showToast("Exercice retiré", { action: "Annuler", onAction: async () => { await saveSession(before); refresh(); } });
      },
      async fix(el) {
        const item = session.items.find((i) => i.id === el.dataset.item);
        const index = item.sets.findIndex((s) => s.id === el.dataset.set);
        const values = await fixSetSheet(item, item.sets[index], index, weightUnit() === "lb" ? 5 : settings.weightStep, { canRemove: item.sets.length > 1 });
        if (!values) return;
        if (values === "remove") item.sets.splice(index, 1);
        else Object.assign(item.sets[index], values);
        await saveSession(session);
        showToast(values === "remove" ? "Série retirée" : "Série corrigée");
        refresh();
      },
      async remove() {
        const sure = await confirmSheet({
          title: "Supprimer cette séance ?", text: "Elle sort de ton historique, de tes courbes et de tes records.", confirm: "Supprimer la séance", danger: true,
        });
        if (!sure) return;
        await deleteSession(id);
        go("/progres/seances", { replace: true });
        showToast("Séance supprimée", { action: "Annuler", onAction: async () => { await saveSession(session); refresh(); } });
      },
    },
  };
}
