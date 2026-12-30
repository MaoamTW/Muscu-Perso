/** picker.js : choisir un exercice dans la bibliothèque, ou en créer un. */
import { html, setHtml } from "../core/dom.js";
import { createExercise, MODES, MUSCLES } from "../data/schema.js";
import { listExercises, saveExercise } from "../data/repo.js";
import { row, rows } from "./parts.js";
import { openSheet } from "./sheet.js";
import { art } from "./figures.js";
import { icon } from "./icons.js";

export const simple = (text) => text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/** Formulaire de création ou de modification. Renvoie l’exercice enregistré, ou undefined. */
export function editExercise(exercise = null, name = "") {
  const select = (field, label, options, current) => html`
    <label class="field"><span>${label}</span>
      <span class="select"><select name="${field}">${options.map(([value, text]) => html`<option value="${value}"${value === current ? html` selected` : ""}>${text}</option>`)}</select>${icon("down")}</span>
    </label>`;
  return openSheet({
    title: exercise ? "Modifier l’exercice" : "Nouvel exercice",
    body: html`
      <form class="stack" novalidate>
        <label class="field"><span>Nom</span><input name="name" value="${exercise?.name ?? name}" maxlength="60" autocomplete="off" required /></label>
        ${select("muscle", "Muscle", MUSCLES.map((m) => [m, m]), exercise?.muscle ?? MUSCLES[0])}
        ${exercise ? html`<p class="muted">Suivi : ${MODES[exercise.mode].toLowerCase()}. Ce choix reste fixe pour garder un historique juste.</p>` : select("mode", "Comment le suivre", Object.entries(MODES), "weight")}
        <p class="error" role="alert" hidden></p>
        <button type="submit" class="btn btn-primary">${exercise ? "Enregistrer" : "Créer l’exercice"}</button>
      </form>`,
    mount(dialog, close) {
      const form = dialog.querySelector("form");
      const error = dialog.querySelector(".error");
      form.addEventListener("submit", async (event) => {
        event.preventDefault();
        const values = Object.fromEntries(new FormData(form));
        values.name = values.name.trim();
        const fail = (text) => {
          error.textContent = text;
          error.hidden = false;
          form.elements.name.focus();
        };
        if (!values.name) return fail("Donne un nom à l’exercice.");
        const twin = (await listExercises()).find((e) => e.id !== exercise?.id && !e.archived && simple(e.name) === simple(values.name));
        if (twin) return fail("Cet exercice existe déjà dans ta bibliothèque.");
        return close(await saveExercise(exercise ? { ...exercise, ...values } : createExercise(values)));
      });
    },
  });
}

/** Renvoie l’exercice choisi, ou undefined si on ferme. */
export async function pickExercise(title = "Ajouter un exercice") {
  const exercises = (await listExercises()).filter((e) => !e.archived);
  const answer = await openSheet({
    title,
    tall: true,
    body: html`
      <div class="search">${icon("search")}<input type="search" name="search" placeholder="Chercher un exercice" aria-label="Chercher un exercice" autocomplete="off" enterkeyhint="search" /></div>
      <div class="chips" role="group" aria-label="Muscle">
        ${["Tous", ...MUSCLES].map((m, i) => html`<button type="button" class="chip" data-action="muscle" data-value="${m}" aria-pressed="${i === 0}">${m}</button>`)}
      </div>
      <div class="picker-list"></div>`,
    actions: {
      muscle(button, _, dialog) {
        dialog.querySelectorAll(".chip").forEach((chip) => chip.setAttribute("aria-pressed", chip === button));
        dialog.dispatchEvent(new Event("filter"));
      },
      choose: (button, close) => close({ exercise: exercises.find((e) => e.id === button.dataset.id) }),
      create: (_, close, dialog) => close({ create: dialog.querySelector("input").value.trim() }),
    },
    mount(dialog) {
      const input = dialog.querySelector("input");
      const filter = () => {
        const muscle = dialog.querySelector('.chip[aria-pressed="true"]').dataset.value;
        const text = simple(input.value.trim());
        const found = exercises.filter((e) => (muscle === "Tous" || e.muscle === muscle) && simple(e.name).includes(text));
        setHtml(dialog.querySelector(".picker-list"), html`
          ${found.length === 0 && html`<p class="muted picker-none">Aucun exercice trouvé.</p>`}
          ${rows(found.map((e) => row({ lead: art(e.id), title: e.name, note: e.muscle, action: "choose", data: { id: e.id } })))}
          <button type="button" class="btn btn-secondary" data-action="create">${icon("plus")}Créer un exercice</button>`);
      };
      input.addEventListener("input", filter);
      dialog.addEventListener("filter", filter);
      filter();
    },
  });
  if (!answer) return undefined;
  return answer.exercise ?? editExercise(null, answer.create);
}
