/** Progrès, résumé : la semaine, les muscles qui s'allument, les paliers et les charges qui montent. Seulement de vrais chiffres. */
import { html, setHtml } from "../core/dom.js";
import { capitalize, formatDateShort, formatKg, formatMinutes, formatMonth, formatVolume, plural, startOfWeek } from "../core/format.js";
import { activeProgram, listSessions, loadContext } from "../data/repo.js";
import { activity, favourites, lastRecord, loadHistory, milestones, musclesWorked, weekStreak } from "../domain/motivation.js";
import { weeklyGoalOf } from "../domain/plan.js";
import { regular, sessionTotals } from "../domain/stats.js";
import { touchBars } from "../ui/charts.js";
import { art, bodyHeat } from "../ui/figures.js";
import { icon } from "../ui/icons.js";
import { emptyState, facts, meter, notice, pageHead, progressTabs, row, rows, segments } from "../ui/parts.js";

const RING = 2 * Math.PI * 42;
const WEEK_MS = 7 * 864e5;

/** Une phrase utile, la plus réjouissante d'abord. */
function headline(done, goal, steps, record) {
  if (record && Date.now() - Date.parse(record.date) < WEEK_MS) return `Nouveau record : ${record.name}, ${formatKg(record.weight)}`;
  if (done >= goal) return "Objectif de la semaine atteint. Le repos compte aussi.";
  const { next, value } = steps.sessions;
  if (next && next - value === 1) return `Plus qu’une séance pour ton palier des ${next}`;
  return done ? `Encore ${plural(goal - done, "séance")} pour finir ta semaine` : "Une première séance et la semaine est lancée";
}

function weekRing(done, goal) {
  const part = RING / goal;
  const length = part - (goal > 1 ? 9 : 0);
  return html`
    <div class="week-ring" role="img" aria-label="${plural(done, "séance")} sur ${goal} cette semaine">
      <svg viewBox="0 0 100 100" aria-hidden="true">
        ${Array.from({ length: goal }, (_, i) => html`<circle class="${i < done ? "is-done" : ""}" cx="50" cy="50" r="42" style="stroke-dasharray:${length} ${RING};transform:rotate(${(i * 360) / goal - 90}deg)" />`)}
      </svg>
      <p><strong>${done}</strong><span class="muted small">sur ${goal}</span></p>
    </div>`;
}

const heat = ({ levels, top, forgotten }, model) => html`
  <div class="heat">${bodyHeat(model, "face", levels)}${bodyHeat(model, "dos", levels)}</div>
  <p class="muted">${top ? html`Le plus travaillé : <strong>${top.label}</strong>, ${plural(top.sets, "série")}` : "Rien sur cette période. Une séance, et il se rallume."}</p>
  <a class="btn btn-secondary" href="#/corps/${forgotten.zone}">${icon("target")}${forgotten.never ? `Et si tu réveillais ${forgotten.label} ?` : `À renforcer : ${forgotten.label}`}</a>`;

function stepsCard({ sessions, weight }) {
  const start = Math.max(0, Math.min(sessions.reached - 2, sessions.steps.length - 4)); // les dernières gagnées, puis les suivantes
  const line = (title, left, ratio) => html`<div class="step"><p><strong>${title}</strong><span class="muted">encore ${left}</span></p>${meter(Math.max(0.02, ratio), title)}</div>`;
  return html`
    <section class="card">
      <h2>Prochains paliers</h2>
      <ol class="medals">${sessions.steps.slice(start, start + 4).map((n) => html`<li class="${sessions.value >= n ? "is-won" : n === sessions.next ? "is-next" : ""}"><span class="medal">${n}</span><span class="muted small">${sessions.value >= n ? "Gagné" : n > 1 ? "séances" : "séance"}</span></li>`)}</ol>
      ${sessions.next && line(`${sessions.next} séances`, sessions.next - sessions.value, sessions.ratio)}
      ${weight.value > 0 && weight.next && line(`Le poids d’${weight.nextLabel}`, formatVolume(weight.next - weight.value), weight.ratio)}
      ${weight.reachedLabel && html`<p class="muted small">Tu as déjà soulevé environ ${weight.reachedLabel}.</p>`}
    </section>`;
}

/** Petite courbe des charges, séance après séance. */
function sparkline(points) {
  const values = points.slice(-10).map((p) => p.weight);
  const [low, high] = [Math.min(...values), Math.max(...values)];
  const spots = values.map((v, i) => `${((i / Math.max(1, values.length - 1)) * 60 + 4).toFixed(1)},${(high === low ? 12 : 20 - ((v - low) / (high - low)) * 16).toFixed(1)}`);
  const [x, y] = spots.at(-1).split(",");
  return html`<svg class="spark" viewBox="0 0 68 24" aria-hidden="true"><polyline points="${spots.join(" ")}" /><circle cx="${x}" cy="${y}" r="3" /></svg>`;
}

function loadsCard(history) {
  const rising = history.filter((e) => e.gain > 0).sort((a, b) => b.gain / b.first - a.gain / a.first).slice(0, 4);
  if (!history.length) return null;
  return html`
    <section class="card">
      <h2>${rising.length ? "Tes charges montent" : "Tes charges"}</h2>
      ${rising.length ? rows(rising.map((e) => row({
        lead: art(e.id), title: e.name, note: `De ${formatKg(e.first)} à ${formatKg(e.best)}`,
        value: sparkline(e.points), valueNote: `+ ${formatKg(e.gain)}`, up: true, href: `/progres/exercice/${e.id}`,
      }))) : html`<p class="muted">Refais un exercice avec un peu plus lourd : ta courbe commencera ici.</p>`}
    </section>`;
}

export async function summaryPage() {
  const { profile } = await loadContext();
  const [sessions, program] = await Promise.all([listSessions(profile.id), activeProgram(profile)]);
  const head = html`${pageHead({ title: "Progrès", note: `Résultats de ${profile.name}`, profile })}${progressTabs("/progres")}`;
  if (!sessions.length) {
    return {
      title: "Progrès",
      body: html`${head}${emptyState({
        title: "Aucune séance", text: "Tes progrès apparaîtront ici après ta première séance.",
        action: html`<a class="btn btn-primary" href="#/programme">Voir mon programme</a>`,
      })}`,
    };
  }
  const goal = weeklyGoalOf(profile, program);
  const done = regular(sessions).filter((s) => new Date(s.startedAt) >= startOfWeek()).length;
  const history = loadHistory(sessions);
  const steps = milestones(sessions);
  const streak = weekStreak(sessions);
  const seconds = sessions.reduce((sum, s) => sum + sessionTotals(s).seconds, 0);
  const model = profile.bodyModel ?? "male";
  const useSets = !steps.weight.value;
  const format = (value) => (useSets ? plural(Math.round(value), "série") : formatVolume(value));

  const chart = (period, index = null) => {
    const points = activity(sessions, period, useSets).map(({ start, value }) => ({
      value,
      label: period === "week" ? `${start.getDate()}/${start.getMonth() + 1}` : start.toLocaleDateString("fr-FR", { month: "short" }),
      name: period === "week" ? `Semaine du ${formatDateShort(start)}` : capitalize(formatMonth(start)),
    }));
    // Ouvre sur la période en cours, ou la dernière active si celle-ci vient de commencer.
    const lastActive = points.reduce((last, p, i) => (p.value ? i : last), 0);
    const selected = index ?? lastActive;
    return html`
      <p class="figure is-small">${format(points[selected].value)}<span>${points[selected].name}</span></p>
      ${touchBars(points, format, selected)}
      ${segments("period", [["week", "Semaines"], ["month", "Mois"]], period, "Période du graphique")}`;
  };
  let period = "week";

  return {
    title: "Progrès",
    body: html`
      ${head}
      <div class="columns">
        <div class="stack">
          <section class="card week-hero">
            ${weekRing(done, goal)}
            <div class="card-title"><h2>Cette semaine</h2><p>${headline(done, goal, steps, lastRecord(history))}</p>
            <p class="tag">${icon("warmup")}${streak ? `${plural(streak, "semaine")} de suite` : "Ta série repart à la prochaine séance"}</p></div>
          </section>
          <section class="card">
            ${facts([[steps.sessions.value, steps.sessions.value > 1 ? "Séances" : "Séance"], [formatMinutes(seconds), "D’entraînement"], [formatVolume(steps.weight.value), "Soulevés"]])}
          </section>
          <section class="card">
            <div class="card-head"><h2>Ton corps s’allume</h2></div>
            <div id="heat" class="stack">${heat(musclesWorked(sessions, 7), model)}</div>
            ${segments("days", [["7", "7 jours"], ["30", "30 jours"]], "7", "Période")}
          </section>
        </div>
        <div class="stack">
          ${stepsCard(steps)}
          ${loadsCard(history)}
          <section class="card"><h2>${useSets ? "Séries faites" : "Poids soulevé"}</h2><div id="chart" class="stack" aria-live="polite">${chart(period)}</div></section>
          <section class="card"><h2>Tes exercices préférés</h2>
            ${rows(favourites(sessions).map((e) => row({ lead: art(e.id), title: e.name, value: `${e.count} fois`, href: `/progres/exercice/${e.id}` })))}
          </section>
          ${notice("progress", "Courbe, records et comparaison de chaque exercice", "/progres/exercice")}
        </div>
      </div>`,
    actions: {
      days(button) {
        button.parentElement.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", b === button));
        setHtml(document.querySelector("#heat"), heat(musclesWorked(sessions, Number(button.dataset.value)), model));
      },
      period(button) {
        period = button.dataset.value;
        setHtml(document.querySelector("#chart"), chart(period));
        document.querySelector(`[data-action="period"][data-value="${period}"]`).focus({ preventScroll: true });
      },
      bar(button) {
        const { index } = button.dataset;
        setHtml(document.querySelector("#chart"), chart(period, Number(index)));
        document.querySelector(`[data-action="bar"][data-index="${index}"]`).focus({ preventScroll: true });
      },
    },
  };
}
