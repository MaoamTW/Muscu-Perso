/**
 * parts.js : les morceaux d'écran communs à toutes les pages.
 * Une même chose a une seule présentation : toujours passer par ici plutôt que réécrire le HTML dans une page.
 */
import { html } from "../core/dom.js";
import { formatDuration, formatTarget, plural } from "../core/format.js";
import { art } from "./figures.js";
import { icon } from "./icons.js";

/** Bouton rond d'en-tête. { icon, label, action } ou { icon, label, href } */
export const headButton = ({ icon: name, label, action, href, alert = false }) =>
  href
    ? html`<a class="round-btn head-btn" href="#${href}" aria-label="${label}">${icon(name)}</a>`
    : html`<button type="button" class="round-btn head-btn" data-action="${action}" aria-label="${label}"${alert && html` data-alert`}>${icon(name)}</button>`;

/**
 * En-tête unique, toujours de la même hauteur.
 * Onglet : titre, note, avatar. Sous-page : retour, titre plus petit, note.
 * Les actions de la page (créer, modifier, supprimer) sont toujours ici, à droite.
 */
export const pageHead = ({ title, note = null, profile = null, back = null, actions = [] }) => html`
  <header class="page-head${back ? " is-sub" : ""}">
    ${back && headButton({ icon: "back", label: "Retour", href: back })}
    <div class="page-head-text">
      <h1 tabindex="-1">${title}</h1>
      ${note && html`<p class="muted">${note}</p>`}
    </div>
    ${actions.map(headButton)}
    ${profile && html`<button type="button" class="avatar" data-action="openProfile" aria-label="${profile.name}, changer de profil">${profile.name.charAt(0)}</button>`}
  </header>`;

/**
 * Ligne de liste. Une ligne qui ouvre une page finit toujours par une flèche,
 * une ligne qui se corrige par un crayon.
 * data : { id: "x" } devient data-id="x".
 */
export function row({ title, note = null, value = null, valueNote = null, up = false, lead = null, href = null, action = null, data = {}, end = null, label = null, current = false }) {
  const content = html`
    ${lead}
    <span class="row-main">${title}${note && html`<small>${note}</small>`}</span>
    ${value !== null && html`<span class="row-value${up ? " is-up" : ""}">${value}${valueNote && html`<small>${valueNote}</small>`}</span>`}
    ${(end ?? href) && icon(end ?? "next")}`;
  const attributes = html`${Object.entries(data).map(([key, text]) => html` data-${key}="${text}"`)}${label && html` aria-label="${label}"`}${current && html` aria-current="true"`}`;
  if (href) return html`<a class="row" href="#${href}"${attributes}>${content}</a>`;
  if (action) return html`<button type="button" class="row" data-action="${action}"${attributes}>${content}</button>`;
  return html`<div class="row">${content}</div>`;
}

export const rows = (items) => html`<ul class="rows">${items.map((item) => html`<li>${item}</li>`)}</ul>`;

/** Numéro d'une série ou d'un exercice ; coché quand c'est fait. */
export const mark = (number, done = false) => html`<span class="set-mark${done ? " is-done" : ""}">${done ? icon("check") : number}</span>`;

/** Record : même ligne partout (fin de séance, détail, progression). */
export const recordRow = ({ title, note, value, href = null }) => row({ lead: icon("trophy"), title, note, value, up: true, href });

/** Exercice d'une séance : illustration, consigne, et la fiche quand on touche. Même ligne partout. */
export function exerciseRow(item, library) {
  const exercise = library.get(item.exerciseId);
  const goal = [formatTarget(item, exercise?.mode), item.note].filter(Boolean).join(", ");
  return row({
    lead: art(item.exerciseId), title: exercise?.name ?? "Exercice retiré", note: item.restSec ? `${goal}, repos ${formatDuration(item.restSec)}`.replace(/(\d) (?=min|s\b|\d)/g, "$1\u00a0").replace(/repos /, "repos\u00a0") : goal,
    action: "showExercise", data: { exercise: item.exerciseId, goal }, end: "next",
  });
}

/** Séance d'un programme créé à la main. canStart = false quand une séance est déjà en cours. */
export function dayCard({ day, isNext = false, library, canStart = true }) {
  const content = `${plural(day.items.length, "exercice")}, ${plural(day.items.reduce((n, i) => n + i.sets, 0), "série")}`;
  return html`
    <section class="card">
      <div class="card-title"><h2>${day.name}</h2><p class="muted">${isNext ? `Ta prochaine séance, ${content}` : content}</p></div>
      ${day.items.length > 0 && rows(day.items.map((item) => exerciseRow(item, library)))}
      ${canStart && day.items.length > 0 && html`<a class="btn ${isNext ? "btn-primary" : "btn-secondary"}" href="#/apercu/seance/${day.id}">${isNext && icon("play")}Voir la séance</a>`}
    </section>`;
}

/** Raccourci vers une page ou une action, avec son icône. */
export const shortcut = ({ icon: name, title, note, href = null, action = null }) => {
  const content = html`${icon(name)}<span class="card-title"><strong>${title}</strong><span class="muted small">${note}</span></span>${icon("next")}`;
  return href ? html`<a class="card shortcut" href="#${href}">${content}</a>` : html`<button type="button" class="card shortcut" data-action="${action}">${content}</button>`;
};

/** Étiquettes des parties du corps travaillées. */
export const tags = (names) => names.length > 0 && html`<ul class="tags">${names.map((name) => html`<li>${name}</li>`)}</ul>`;

/** Onglets de Progrès. */
export const progressTabs = (current) => html`
  <nav class="segments is-wide" aria-label="Progrès">
    ${[["/progres", "Résumé"], ["/progres/seances", "Séances"], ["/progres/records", "Records"]].map(([href, label]) => html`<a href="#${href}"${href === current && html` aria-current="page"`}>${label}</a>`)}
  </nav>`;

export const emptyState = ({ title, text, action = null }) => html`
  <section class="card">
    <div class="card-title"><h2>${title}</h2><p class="muted">${text}</p></div>
    ${action}
  </section>`;

/** Information à lire en passant, avec son icône. */
export const notice = (name, text, href = null) =>
  href ? html`<a class="card notice" href="#${href}">${icon(name)}<span>${text}</span>${icon("next")}</a>` : html`<p class="card notice">${icon(name)}<span>${text}</span></p>`;

/** Choix unique : la pastille blanche montre ce qui est sélectionné. */
export const segments = (action, options, current, label) => html`
  <div class="segments" role="group" aria-label="${label}">
    ${options.map(([value, text]) => html`
      <button type="button" data-action="${action}" data-value="${value}" aria-pressed="${value === current}">${text}</button>`)}
  </div>`;

/** Chiffres clés : [[valeur, étiquette], ...] */
export const facts = (list) => html`
  <dl class="facts">${list.map(([value, label]) => html`<div><dt>${label}</dt><dd>${value}</dd></div>`)}</dl>`;

/** Barre d'avancement. live = en ce moment, donc hachurée. */
export const meter = (ratio, label, live = false) => html`
  <div class="meter${live ? " is-live" : ""}" role="progressbar" aria-label="${label}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(ratio * 100)}">
    <span style="--ratio:${ratio}"></span>
  </div>`;
