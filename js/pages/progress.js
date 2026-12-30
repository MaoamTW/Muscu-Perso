/** Progression d’un exercice : un exercice à la fois. Courbe, records, comparaison, historique. */
import { html, setHtml } from "../core/dom.js";
import { formatDate, formatDateCompact, formatMeasure, formatSet, formatSets } from "../core/format.js";
import { go } from "../core/router.js";
import { listExercises, listSessions, loadContext } from "../data/repo.js";
import { METRICS, performances, practicedExercises, recordsFor } from "../domain/stats.js";
import { mountLineChart } from "../ui/charts.js";
import { art, thumb } from "../ui/figures.js";
import { icon } from "../ui/icons.js";
import { emptyState, pageHead, recordRow, row, rows, segments } from "../ui/parts.js";
import { openSheet } from "../ui/sheet.js";

const LIST_SIZE = 8;

function pickPracticed(practiced, current) {
  return openSheet({
    title: "Choisir un exercice",
    tall: practiced.length > 6,
    body: rows(practiced.map((e) => row({ lead: art(e.id), title: e.name, note: e.muscle, action: "choose", data: { id: e.id }, current: e.id === current, end: e.id === current ? "check" : null }))),
    actions: { choose: (el, close) => close(el.dataset.id) },
  });
}

export async function progressPage({ id }) {
  const { profile } = await loadContext();
  const [sessions, library] = await Promise.all([listSessions(profile.id), listExercises()]);
  const names = new Map(library.map((e) => [e.id, e.name]));
  const practiced = practicedExercises(sessions).map((e) => ({ ...e, name: names.get(e.id) ?? e.name }));
  if (practiced.length === 0) {
    return {
      title: "Progression",
      body: html`
        ${pageHead({ title: "Progression", note: `Résultats de ${profile.name}`, back: "/progres" })}
        ${emptyState({
          title: "Tes courbes arrivent bientôt",
          text: "Termine une première séance : tes charges, tes records et tes comparaisons s’afficheront ici.",
          action: html`<a class="btn btn-primary" href="#/programme">Voir mon programme</a>`,
        })}`,
    };
  }
  const exercise = practiced.find((e) => e.id === id) ?? practiced[0];
  const history = performances(sessions, exercise.id);
  const metrics = METRICS[exercise.mode];
  const records = recordsFor(sessions)[exercise.id] ?? {};
  const newest = [...history].reverse();
  const option = (p, selected) => html`<option value="${p.sessionId}"${selected ? html` selected` : ""}>${formatDateCompact(p.date)}</option>`;
  let stopChart = null;

  return {
    title: "Progression",
    body: html`
      ${pageHead({ title: "Progression", note: `Résultats de ${profile.name}`, back: "/progres" })}
      <div class="stack">
        <div class="card exercise-head">${thumb(exercise.id, exercise.name)}<button type="button" class="exercise-btn" data-action="choose"><span>${exercise.name}</span>${icon("down")}</button></div>
        <div class="columns">
          <div class="stack">
            <section class="card">
              ${segments("metric", metrics.map((m) => [m.id, m.label]), metrics[0].id, "Mesure")}
              <div class="chart" role="slider" tabindex="0" aria-label="Courbe de ${exercise.name}" aria-valuemin="1" aria-valuemax="${history.length}"></div>
              <p class="chart-detail" aria-live="polite"></p>
            </section>
            <section class="card">
              <h2>Records</h2>
              ${rows(metrics.filter((m) => records[m.id]).map((m) => recordRow({
                title: m.label, note: formatDate(records[m.id].date), value: formatMeasure(records[m.id].value, m.unit), href: `/seances/${records[m.id].sessionId}`,
              })))}
              ${exercise.mode === "weight" && html`<p class="muted small">La 1RM est le poids que tu pourrais soulever une seule fois. C’est une estimation, calculée sur tes séries de 12 répétitions ou moins.</p>`}
            </section>
          </div>
          <div class="stack">
            ${history.length > 1 && html`
              <section class="card">
                <h2>Comparer deux séances</h2>
                <div class="compare-pick">
                  <label class="field"><span>Première</span><span class="select"><select name="a">${newest.map((p, i) => option(p, i === Math.min(newest.length - 1, 4)))}</select>${icon("down")}</span></label>
                  <label class="field"><span>Deuxième</span><span class="select"><select name="b">${newest.map((p, i) => option(p, i === 0))}</select>${icon("down")}</span></label>
                </div>
                <div class="compare" aria-live="polite"></div>
              </section>`}
            <section class="card">
              <h2>Toutes les fois</h2>
              <ul class="rows past">
                ${newest.map((p, i) => html`<li${i >= LIST_SIZE ? html` hidden` : ""}>${row({ title: formatDate(p.date), note: formatSets(p.sets, exercise.mode), href: `/seances/${p.sessionId}` })}</li>`)}
              </ul>
              ${newest.length > LIST_SIZE && html`<button type="button" class="btn btn-secondary" data-action="more">Voir les ${newest.length}</button>`}
            </section>
          </div>
        </div>
      </div>`,
    actions: {
      async choose() {
        const chosen = await pickPracticed(practiced, exercise.id);
        if (chosen && chosen !== exercise.id) go(`/progres/exercice/${chosen}`);
      },
      metric(button) {
        button.parentElement.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", b === button));
        drawChart(button.closest(".page"), button.dataset.value);
      },
      more(button) {
        button.closest(".card").querySelectorAll("li[hidden]").forEach((li) => (li.hidden = false));
        button.remove();
      },
    },
    mount(root) {
      drawChart(root, metrics[0].id);
      const selects = root.querySelectorAll(".compare-pick select");
      const compare = () => {
        const [a, b] = [...selects].map((s) => history.find((p) => p.sessionId === s.value));
        setHtml(root.querySelector(".compare"), comparison(a, b, exercise.mode));
      };
      selects.forEach((s) => s.addEventListener("change", compare));
      if (selects.length) compare();
      return () => stopChart?.();
    },
  };

  function drawChart(root, metricId) {
    stopChart?.();
    const metric = metrics.find((m) => m.id === metricId);
    const points = history.map((p) => ({ ...p, value: metric.of(p.sets) })).filter((p) => p.value !== null);
    const old = root.querySelector(".chart");
    const box = old.cloneNode(false); // enlève les écouteurs de la courbe précédente
    old.replaceWith(box);
    const detail = root.querySelector(".chart-detail");
    if (!points.length) {
      setHtml(box, html`<p class="muted">Pas de valeur pour cette mesure.</p>`);
      detail.textContent = "";
      return;
    }
    box.setAttribute("aria-valuemax", points.length);
    box.addEventListener("pick", ({ detail: index }) => {
      const p = points[index];
      setHtml(detail, html`<strong>${formatDate(p.date)}</strong>${formatSets(p.sets, exercise.mode)}`);
    });
    stopChart = mountLineChart(box, points, metric.unit);
  }
}

function comparison(a, b, mode) {
  const signed = (value, unit) => (value === 0 ? "Pareil" : `${value > 0 ? "+" : "−"}${formatMeasure(Math.abs(value), unit)}`);
  const rows = Array.from({ length: Math.max(a.sets.length, b.sets.length) }, (_, i) => [
    `Série ${i + 1}`, a.sets[i] ? formatSet(a.sets[i], mode) : "–", b.sets[i] ? formatSet(b.sets[i], mode) : "–",
  ]);
  return html`
    <table>
      <thead><tr><td></td><th scope="col">${formatDateCompact(a.date)}</th><th scope="col">${formatDateCompact(b.date)}</th></tr></thead>
      <tbody>${rows.map(([label, left, right]) => html`<tr><th scope="row">${label}</th><td>${left}</td><td>${right}</td></tr>`)}</tbody>
    </table>
    <dl class="diffs">
      ${METRICS[mode].map((m) => {
        const gap = (m.of(b.sets) ?? 0) - (m.of(a.sets) ?? 0);
        return html`<div><dt>${m.label}</dt><dd class="${gap > 0 ? "is-up" : ""}">${signed(gap, m.unit)}</dd></div>`;
      })}
    </dl>`;
}
