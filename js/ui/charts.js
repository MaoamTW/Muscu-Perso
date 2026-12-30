/** charts.js : barres par semaine et courbe à toucher. */
import { html, setHtml, trusted } from "../core/dom.js";
import { formatDateShort, formatDateCompact, formatMeasure, plural } from "../core/format.js";

/** Barres rondes ; la semaine actuelle est hachurée (« en ce moment »). */
export function weekBars(weeks) {
  const top = Math.max(3, ...weeks.map((w) => w.count));
  return html`
    <ol class="bars">
      ${weeks.map((week, i) => {
        const now = i === weeks.length - 1;
        return html`
          <li class="bar-col${now ? " is-now" : ""}">
            <span class="sr-only">Semaine du ${formatDateShort(week.start)} : ${plural(week.count, "séance")}</span>
            <span class="bar-area" aria-hidden="true">
              ${week.count > 0 && html`<span class="bar" style="--size:${week.count / top}"><span class="bar-value${now ? " value-pill" : ""}">${week.count}</span></span>`}
              ${week.count === 0 && html`<span class="bar bar-empty"></span>`}
            </span>
            <span class="bar-label" aria-hidden="true">${week.start.getDate()}/${week.start.getMonth() + 1}</span>
          </li>`;
      })}
    </ol>`;
}

/** Barres à toucher : points = [{ label, name, value }]. La valeur choisie s’affiche au-dessus (voir summary.js). */
export function touchBars(points, format, selected) {
  const top = Math.max(1, ...points.map((p) => p.value));
  return html`
    <div class="bars" style="--count:${points.length}" role="group" aria-label="Graphique">
      ${points.map((p, i) => html`
        <button type="button" class="bar-col${i === points.length - 1 ? " is-now" : ""}" data-action="bar" data-index="${i}" aria-pressed="${i === selected}" aria-label="${p.name} : ${format(p.value)}">
          <span class="bar-area">${p.value > 0 ? html`<span class="bar" style="--size:${p.value / top}"></span>` : html`<span class="bar bar-empty"></span>`}</span>
          <span class="bar-label">${p.label}</span>
        </button>`)}
    </div>`;
}

const HEIGHT = 200;
const PAD = { top: 44, bottom: 30, side: 16 };

/**
 * Courbe : points = [{ date, value }], du plus ancien au plus récent.
 * On glisse le doigt (ou les flèches du clavier) pour lire chaque séance.
 */
export function mountLineChart(box, points, unit) {
  let selected = points.length - 1;
  const values = points.map((p) => p.value);
  const low = Math.min(...values);
  const high = Math.max(...values);
  const margin = (high - low) * 0.15 || Math.max(1, high * 0.1);
  let xs = [];

  function draw() {
    const width = box.clientWidth;
    if (!width) return;
    const inner = width - PAD.side * 2;
    xs = points.map((_, i) => (points.length === 1 ? width / 2 : PAD.side + (i / (points.length - 1)) * inner));
    const ys = values.map((v) => PAD.top + (1 - (v - low + margin) / (high - low + margin * 2)) * (HEIGHT - PAD.top - PAD.bottom));
    const line = xs.map((x, i) => `${i ? "L" : "M"}${x.toFixed(1)} ${ys[i].toFixed(1)}`).join(" ");
    const x = xs[selected];
    const y = ys[selected];
    const pillX = Math.min(width - 48, Math.max(48, x));
    setHtml(box, html`
      ${trusted(`<svg width="${width}" height="${HEIGHT}" viewBox="0 0 ${width} ${HEIGHT}" aria-hidden="true">
        ${[0, 0.5, 1].map((t) => { const gy = PAD.top + t * (HEIGHT - PAD.top - PAD.bottom); return `<line class="chart-grid" x1="0" x2="${width}" y1="${gy}" y2="${gy}"/>`; }).join("")}
        <line class="chart-cursor" x1="${x}" x2="${x}" y1="${PAD.top - 12}" y2="${HEIGHT - PAD.bottom}"/>
        <path class="chart-line" d="${line}"/>
        <circle class="chart-halo" cx="${x}" cy="${y}" r="11"/><circle class="chart-dot" cx="${x}" cy="${y}" r="5.5"/>
      </svg>`)}
      <span class="value-pill chart-value" style="transform:translateX(${pillX}px) translateX(-50%)">${formatMeasure(values[selected], unit)}</span>
      <span class="chart-date" aria-hidden="true">${points.length > 1 ? formatDateCompact(points[0].date) : ""}</span>
      <span class="chart-date chart-date-end" aria-hidden="true">${formatDateCompact(points.at(-1).date)}</span>`);
    box.setAttribute("aria-valuenow", selected + 1);
    box.setAttribute("aria-valuetext", `${formatDateCompact(points[selected].date)} : ${formatMeasure(values[selected], unit)}`);
    box.dispatchEvent(new CustomEvent("pick", { detail: selected }));
  }

  const pick = (index) => {
    const next = Math.max(0, Math.min(points.length - 1, index));
    if (next === selected) return;
    selected = next;
    draw();
  };
  const pickAt = (event) => {
    const x = event.clientX - box.getBoundingClientRect().left;
    pick(xs.reduce((near, value, i) => (Math.abs(value - x) < Math.abs(xs[near] - x) ? i : near), 0));
  };
  box.addEventListener("pointerdown", pickAt);
  box.addEventListener("pointermove", (event) => (event.pointerType === "mouse" || event.buttons) && pickAt(event));
  box.addEventListener("keydown", (event) => {
    const move = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[event.key];
    if (!move) return;
    event.preventDefault();
    pick(selected + move);
  });
  const observer = new ResizeObserver(draw);
  observer.observe(box);
  draw();
  return () => observer.disconnect();
}
