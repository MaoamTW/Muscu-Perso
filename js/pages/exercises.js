/** Tous les exercices : chercher, voir la fiche, en ajouter un, renommer ou retirer. */
import { html } from "../core/dom.js";
import { refresh } from "../core/router.js";
import { listExercises, saveExercise } from "../data/repo.js";
import { infoOf } from "../data/catalog.js";
import { FAMILIES, familyOf } from "../data/library/families.js";
import { art } from "../ui/figures.js";
import { icon } from "../ui/icons.js";
import { pageHead, row } from "../ui/parts.js";
import { editExercise, simple } from "../ui/picker.js";
import { openSheet } from "../ui/sheet.js";
import { showToast } from "../ui/toast.js";

export async function exercisesPage() {
  const exercises = (await listExercises()).filter((e) => !e.archived);
  const groups = [...FAMILIES, null].map((family) => [family?.label ?? "Autres", exercises.filter((e) => familyOf(e.muscle) === family)]).filter(([, list]) => list.length);
  const find = (el) => exercises.find((e) => e.id === el.dataset.id);

  async function remove(exercise) {
    await saveExercise({ ...exercise, archived: true });
    await refresh();
    showToast("Exercice retiré de la liste. Son historique reste.", {
      action: "Annuler", onAction: async () => { await saveExercise({ ...exercise, archived: false }); refresh(); },
    });
  }

  return {
    title: "Exercices",
    focus: true,
    body: html`
      ${pageHead({ title: "Tous les exercices", back: "/programme", note: `${exercises.length} exercices`, actions: [{ icon: "plus", label: "Créer un exercice", action: "create" }] })}
      <div class="stack">
        <div class="search">${icon("search")}<input type="search" placeholder="Chercher un exercice" aria-label="Chercher un exercice" autocomplete="off" enterkeyhint="search" /></div>
        <p class="muted" id="none" hidden>Aucun exercice trouvé.</p>
        <div class="tiles">
          ${groups.map(([label, list]) => html`
            <section class="card" data-group><h2>${label}</h2><ul class="rows">
              ${list.map((e) => html`<li class="row-tools" data-name="${simple(e.name)}">
                ${row({ lead: art(e.id), title: e.name, note: infoOf(e.id) ? e.muscle : `${e.muscle}, créé par toi`, action: "showExercise", data: { exercise: e.id } })}
                <button type="button" class="icon-btn" data-action="edit" data-id="${e.id}" aria-label="Modifier ${e.name}">${icon("edit")}</button></li>`)}
            </ul></section>`)}
        </div>
      </div>`,
    actions: {
      create: async () => (await editExercise()) && refresh(),
      async edit(el) {
        const exercise = find(el);
        const choice = await openSheet({
          title: exercise.name,
          body: html`<div class="sheet-actions">
            <button type="button" class="btn btn-secondary" data-action="change">${icon("edit")}Renommer ou changer le muscle</button>
            <button type="button" class="btn btn-danger" data-action="remove">${icon("trash")}Retirer de la liste</button></div>`,
          actions: { change: (_, close) => close("change"), remove: (_, close) => close("remove") },
        });
        if (choice === "remove") return remove(exercise);
        return choice === "change" && (await editExercise(exercise)) && refresh();
      },
    },
    mount(root) {
      const input = root.querySelector(".search input");
      input.addEventListener("input", () => {
        const text = simple(input.value.trim());
        let found = 0;
        root.querySelectorAll("[data-group]").forEach((group) => {
          const items = [...group.querySelectorAll("[data-name]")];
          items.forEach((li) => (li.hidden = !li.dataset.name.includes(text)));
          const visible = items.filter((li) => !li.hidden).length;
          group.hidden = visible === 0;
          found += visible;
        });
        root.querySelector("#none").hidden = found > 0;
      });
    },
  };
}
