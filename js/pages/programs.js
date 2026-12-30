/** Mes programmes : liste, lecture et modification. Communs à Mao et Jade. */
import { html } from "../core/dom.js";
import { formatDuration, formatTarget, plural } from "../core/format.js";
import { go, refresh } from "../core/router.js";
import { createDay, createProgram, createProgramItem, newId } from "../data/schema.js";
import { getProgram, listExercises, listPrograms, listSessions, loadContext, saveProgram, updateProfile } from "../data/repo.js";
import { nextDay } from "../domain/stats.js";
import { art } from "../ui/figures.js";
import { icon } from "../ui/icons.js";
import { liveDraft } from "../ui/live.js";
import { dayCard, emptyState, facts, notice, pageHead, row } from "../ui/parts.js";
import { pickExercise } from "../ui/picker.js";
import { askText, confirmSheet, openSheet } from "../ui/sheet.js";
import { bindSteppers, readSteppers, stepper } from "../ui/stepper.js";
import { showToast } from "../ui/toast.js";

const countItems = (program) => program.days.reduce((n, day) => n + day.items.length, 0);

const followed = (profile) => html`<span class="tag">${icon("check")}Suivi par ${profile.name}</span>`;

async function createNew() {
  const name = await askText({ title: "Nouveau programme", label: "Nom du programme", confirm: "Créer le programme" });
  if (!name) return;
  const program = await saveProgram(createProgram(name));
  const { profile } = await loadContext();
  if (!profile.activeProgramId) await updateProfile(profile.id, { activeProgramId: program.id });
  go(`/programmes/${program.id}/modifier`);
}

export async function programsPage() {
  const [{ profile }, programs] = await Promise.all([loadContext(), listPrograms()]);
  return {
    title: "Mes programmes",
    focus: true,
    body: html`
      ${pageHead({ title: "Mes programmes", note: "Communs à Mao et Jade", back: "/programme", actions: programs.length ? [{ icon: "plus", label: "Créer un programme", action: "create" }] : [] })}
      ${programs.length === 0 ? emptyState({
        title: "Aucun programme pour l’instant",
        text: "Un programme regroupe tes séances de la semaine. Mao et Jade peuvent suivre le même.",
        action: html`<button type="button" class="btn btn-primary" data-action="create">${icon("plus")}Créer un programme</button><a class="btn btn-secondary" href="#/objectif">Partir d’un objectif</a>`,
      }) : html`
        <ul class="tiles">
          ${programs.map((program) => html`
            <li><a class="card tile" href="#/programmes/${program.id}">
              <span class="card-title"><span class="tile-title">${program.name}</span>
              <span class="muted">${plural(program.days.length, "séance")}, ${plural(countItems(program), "exercice")}</span></span>
              ${program.id === profile.activeProgramId && followed(profile)}
              ${icon("next")}
            </a></li>`)}
        </ul>
        <a class="btn btn-quiet" href="#/objectif">Partir d’un objectif</a>`}`,
    actions: { create: createNew },
  };
}

export async function programPage({ id }) {
  const [{ profile }, program, exercises] = await Promise.all([loadContext(), getProgram(id), listExercises()]);
  if (!program || program.archived) return { redirect: "/programmes" };
  const library = new Map(exercises.map((e) => [e.id, e]));
  const active = profile.activeProgramId === id;
  const next = active ? nextDay(program, await listSessions(profile.id)) : null;
  const sets = program.days.reduce((n, day) => n + day.items.reduce((m, item) => m + item.sets, 0), 0);
  return {
    title: program.name,
    focus: true,
    body: html`
      ${pageHead({
        title: program.name, back: "/programmes",
        actions: [{ icon: "edit", label: "Modifier le programme", href: `/programmes/${id}/modifier` }, { icon: "dots", label: "Plus d’actions", action: "menu" }],
      })}
      <div class="stack">
        <section class="card">
          ${facts([[program.days.length, program.days.length > 1 ? "Séances" : "Séance"], [countItems(program), "Exercices"], [sets, "Séries"]])}
          ${active ? followed(profile) : html`<button type="button" class="btn btn-primary" data-action="use">Suivre ce programme</button>`}
        </section>
        ${program.days.length === 0 && emptyState({
          title: "Pas encore de séance", text: "Ajoute une première séance, puis ses exercices.",
          action: html`<a class="btn btn-secondary" href="#/programmes/${id}/modifier">Compléter le programme</a>`,
        })}
        <div class="tiles">${program.days.map((day) => dayCard({ day, library, isNext: day.id === next?.id, canStart: !liveDraft() }))}</div>
      </div>`,
    actions: {
      async use() {
        await updateProfile(profile.id, { activeProgramId: id });
        showToast(`${profile.name} suit maintenant ce programme`);
        refresh();
      },
      async menu() {
        const choice = await openSheet({
          title: program.name,
          body: html`
            <div class="sheet-actions">
              <button type="button" class="btn btn-secondary" data-action="copy">${icon("copy")}Dupliquer</button>
              <button type="button" class="btn btn-danger" data-action="remove">${icon("trash")}Retirer le programme</button>
            </div>`,
          actions: { copy: (_, close) => close("copy"), remove: (_, close) => close("remove") },
        });
        if (choice === "copy") {
          const days = program.days.map((d) => ({ ...d, id: newId(), items: d.items.map((i) => ({ ...i, id: newId() })) }));
          const copy = await saveProgram({ ...createProgram(`${program.name} (copie)`), note: program.note, days });
          go(`/programmes/${copy.id}`);
        }
        if (choice === "remove") {
          await saveProgram({ ...program, archived: true });
          go("/programmes");
          showToast("Programme retiré. Tes séances passées restent.", {
            action: "Annuler",
            onAction: async () => {
              await saveProgram({ ...program, archived: false });
              refresh();
            },
          });
        }
      },
    },
  };
}

/** Réglages d’un exercice du programme. Renvoie les nouvelles valeurs, "remove", ou undefined. */
function editItem(item, exercise) {
  const time = exercise?.mode === "time";
  const goal = time ? { step: 5, unit: "s", max: 7200 } : { step: 1, max: 200 };
  return openSheet({
    title: exercise?.name ?? "Exercice retiré",
    body: html`
      <form class="stack" novalidate>
        <div class="stepper-grid">
          ${stepper({ name: "sets", label: "Séries", value: item.sets, min: 1, max: 20 })}
          ${stepper({ name: "restSec", label: "Repos", unit: "s", value: item.restSec, step: 15, max: 900 })}
          ${stepper({ name: "repsMin", label: time ? "Temps minimum" : "Répétitions minimum", value: item.repsMin, min: time ? 1 : 0, ...goal })}
          ${stepper({ name: "repsMax", label: time ? "Temps maximum" : "Répétitions maximum", value: item.repsMax, min: time ? 1 : 0, ...goal })}
        </div>
        ${!time && html`<p class="muted small">0 et 0 : autant de répétitions que possible.</p>`}
        <label class="field"><span>Note</span><input name="note" value="${item.note}" maxlength="120" autocomplete="off" placeholder="Prise serrée, banc incliné..." /></label>
        <button type="submit" class="btn btn-primary">Enregistrer</button>
        <button type="button" class="btn btn-quiet is-danger" data-action="remove">Retirer de la séance</button>
      </form>`,
    actions: { remove: (_, close) => close("remove") },
    mount(dialog, close) {
      bindSteppers(dialog);
      dialog.querySelector("form").addEventListener("submit", (event) => {
        event.preventDefault();
        const values = readSteppers(dialog);
        const [low, high] = [values.repsMin ?? item.repsMin, values.repsMax ?? item.repsMax].sort((a, b) => a - b);
        close({ sets: values.sets ?? item.sets, restSec: values.restSec ?? item.restSec, repsMin: low, repsMax: high, note: event.target.elements.note.value.trim() });
      });
    },
  });
}

export async function programEditPage({ id }) {
  const [{ settings }, stored, exercises] = await Promise.all([loadContext(), getProgram(id), listExercises()]);
  if (!stored || stored.archived) return { redirect: "/programmes" };
  const program = structuredClone(stored);
  const library = new Map(exercises.map((e) => [e.id, e]));
  const save = async () => {
    await saveProgram(program);
    await refresh();
  };
  const move = (list, index, by) => {
    const [moved] = list.splice(index, 1);
    list.splice(index + by, 0, moved);
    return save();
  };
  const dayOf = (el) => program.days[Number(el.dataset.day)];
  /** Monter et descendre : inutile s’il n’y a qu’un élément. */
  const moveButtons = (action, index, count, attributes, name) => count > 1 && html`
    <button type="button" class="icon-btn" data-action="${action}" data-by="-1" ${attributes} aria-label="Monter ${name}"${index === 0 && html` disabled`}>${icon("up")}</button>
    <button type="button" class="icon-btn" data-action="${action}" data-by="1" ${attributes} aria-label="Descendre ${name}"${index === count - 1 && html` disabled`}>${icon("down")}</button>`;

  return {
    title: `Modifier ${program.name}`,
    focus: true,
    body: html`
      ${pageHead({
        title: program.name, note: "Modification", back: `/programmes/${id}`,
        actions: [{ icon: "edit", label: "Renommer le programme", action: "rename" }],
      })}
      <div class="stack">
        ${notice("shield", "Enregistré automatiquement. Commun à Mao et Jade, sans effet sur les séances déjà faites.")}
        <div class="tiles">
          ${program.days.map((day, d) => html`
            <section class="card">
              <div class="card-head">
                <button type="button" class="title-btn" data-action="renameDay" data-day="${d}" aria-label="Renommer ${day.name}"><h2>${day.name}</h2></button>
                <span class="tools">${moveButtons("moveDay", d, program.days.length, html`data-day="${d}"`, day.name)}
                <button type="button" class="icon-btn" data-action="removeDay" data-day="${d}" aria-label="Supprimer ${day.name}">${icon("trash")}</button></span>
              </div>
              ${day.items.length > 0 && html`<ul class="rows">
                ${day.items.map((item, i) => {
                  const exercise = library.get(item.exerciseId);
                  const name = exercise?.name ?? "Exercice retiré";
                  return html`<li class="row-tools">
                    ${row({ lead: art(item.exerciseId), title: name, note: `${formatTarget(item, exercise?.mode)}, repos ${formatDuration(item.restSec)}`, action: "edit", data: { day: d, item: i } })}
                    ${moveButtons("moveItem", i, day.items.length, html`data-day="${d}" data-item="${i}"`, name)}
                  </li>`;
                })}
              </ul>`}
              <button type="button" class="btn btn-secondary" data-action="add" data-day="${d}">${icon("plus")}Ajouter un exercice</button>
            </section>`)}
        </div>
        <button type="button" class="btn btn-secondary" data-action="addDay">${icon("plus")}Ajouter une séance</button>
      </div>
      <div class="dock"><a class="btn btn-primary btn-tall" href="#/programmes/${id}">${icon("check")}J’ai terminé</a></div>`,
    actions: {
      async rename() {
        const name = await askText({ title: "Renommer le programme", label: "Nom du programme", value: program.name });
        if (name) return save(Object.assign(program, { name }));
      },
      async addDay() {
        const name = await askText({ title: "Nouvelle séance", label: "Nom de la séance", confirm: "Ajouter la séance" });
        if (name) return save(program.days.push(createDay(name)));
      },
      async renameDay(el) {
        const name = await askText({ title: "Renommer la séance", label: "Nom de la séance", value: dayOf(el).name });
        if (name) return save(Object.assign(dayOf(el), { name }));
      },
      async removeDay(el) {
        const day = dayOf(el);
        const sure = day.items.length === 0 || (await confirmSheet({
          title: `Supprimer « ${day.name} » ?`, text: "La séance sort du programme. Ton historique ne change pas.", confirm: "Supprimer la séance", danger: true,
        }));
        if (sure) return save(program.days.splice(program.days.indexOf(day), 1));
      },
      moveDay: (el) => move(program.days, Number(el.dataset.day), Number(el.dataset.by)),
      moveItem: (el) => move(dayOf(el).items, Number(el.dataset.item), Number(el.dataset.by)),
      async add(el) {
        const exercise = await pickExercise();
        if (exercise) return save(dayOf(el).items.push(createProgramItem(exercise, settings.restDefaultSec)));
      },
      async edit(el) {
        const { items } = dayOf(el);
        const index = Number(el.dataset.item);
        const values = await editItem(items[index], library.get(items[index].exerciseId));
        if (values === "remove") return save(items.splice(index, 1));
        if (values) return save(Object.assign(items[index], values));
      },
    },
  };
}
