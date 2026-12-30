/** Progrès, records : la charge la plus lourde réussie sur chaque exercice, par partie du corps. */
import { html } from "../core/dom.js";
import { formatDate, formatKg } from "../core/format.js";
import { listSessions, loadContext } from "../data/repo.js";
import { FAMILIES, familyOf } from "../data/library/families.js";
import { practicedExercises, recordsFor } from "../domain/stats.js";
import { art } from "../ui/figures.js";
import { emptyState, pageHead, progressTabs, row, rows } from "../ui/parts.js";

export async function recordsPage() {
  const { profile } = await loadContext();
  const sessions = await listSessions(profile.id);
  const best = recordsFor(sessions);
  const records = practicedExercises(sessions)
    .map((e) => ({ ...e, ...best[e.id]?.max }))
    .filter((e) => e.value)
    .sort((a, b) => b.value - a.value);
  const head = html`${pageHead({ title: "Progrès", note: `Résultats de ${profile.name}`, profile })}${progressTabs("/progres/records")}`;
  if (!records.length) {
    return { title: "Records", body: html`${head}${emptyState({ title: "Aucun record", text: "Tes records apparaîtront après tes premières séries réussies avec du poids." })}` };
  }
  const latest = records.reduce((a, b) => (b.date > a.date ? b : a));
  const groups = [...FAMILIES, null].map((family) => [family?.label ?? "Autres", records.filter((r) => familyOf(r.muscle) === family)]).filter(([, list]) => list.length);
  return {
    title: "Records",
    body: html`
      ${head}
      <div class="stack">
        <a class="card record-hero" href="#/progres/exercice/${latest.id}">
          ${art(latest.id)}
          <span class="card-title"><span class="figure is-small">${formatKg(latest.value)}</span><strong>${latest.name}</strong><span class="muted small">Dernier record, le ${formatDate(latest.date)}</span></span>
        </a>
        <div class="tiles">
          ${groups.map(([label, list]) => html`
            <section class="card"><h2>${label}</h2>
              ${rows(list.map((r) => row({ lead: art(r.id), title: r.name, note: formatDate(r.date), value: formatKg(r.value), href: `/progres/exercice/${r.id}` })))}
            </section>`)}
        </div>
      </div>`,
  };
}
