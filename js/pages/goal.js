/** Objectif : prénom, poids, puis un résultat ou une zone du corps. Crée le programme. */
import { html } from "../core/dom.js";
import { formatNumber, fromUnit, parseDecimal, toUnit, weightUnit } from "../core/format.js";
import { go } from "../core/router.js";
import { OBJECTIVE_GROUPS } from "../data/library/objectives.js";
import { activeProgram, followObjective, loadContext } from "../data/repo.js";
import { scene } from "../ui/figures.js";
import { icon } from "../ui/icons.js";
import { pageHead } from "../ui/parts.js";
import { showToast } from "../ui/toast.js";

export const MIN_KG = 30;
export const MAX_KG = 250;

/** Lit un poids du corps dans l'unité affichée. null si vide, erreur si impossible. */
export function readBodyWeight(text) {
  if (!text.trim()) return null;
  const kg = fromUnit(parseDecimal(text));
  if (kg === null || kg < MIN_KG || kg > MAX_KG) throw new Error(`Entre un poids entre ${formatNumber(Math.ceil(toUnit(MIN_KG)))} et ${formatNumber(Math.floor(toUnit(MAX_KG)))} ${weightUnit()}`);
  return kg;
}

export async function goalPage() {
  const { profile } = await loadContext();
  const program = await activeProgram(profile);
  const [results, zones] = OBJECTIVE_GROUPS;
  const choice = (item, visual) => html`
    <button type="button" class="choice" data-action="choose" data-id="${item.id}" aria-pressed="${item.id === program?.objectiveId}">
      ${visual}<span class="card-title"><strong>${item.label}</strong><small>${item.hint}</small></span>
    </button>`;
  return {
    title: "Objectif",
    focus: true,
    body: html`
      ${scene("objectif")}
      ${pageHead({ title: "Quel est ton objectif ?", note: `Programme de ${profile.name}`, back: program ? "/programme" : "/" })}
      <form class="stack" id="goal" novalidate>
        <section class="card">
          <div class="pair">
            <label class="field"><span>Ton prénom</span><input name="name" value="${profile.name}" maxlength="30" autocomplete="given-name" autocapitalize="words" enterkeyhint="next" /></label>
            <label class="field"><span>Ton poids (${weightUnit()})</span><input name="weight" inputmode="decimal" value="${profile.bodyWeightKg ? formatNumber(toUnit(profile.bodyWeightKg)) : ""}" placeholder="70" autocomplete="off" enterkeyhint="done" /></label>
          </div>
          <p class="muted small">Ton poids sert seulement à estimer tes premières charges.</p>
          <p class="error" role="alert" hidden></p>
        </section>
        <h2>Par résultat</h2>
        <div class="choices">${results.items.map((item) => choice(item, icon(`goal-${item.id}`)))}</div>
        <h2>Par zone du corps</h2>
        <div class="choices">${zones.items.map((item) => choice(item, html`<img src="images/zones/${item.id}.webp" alt="" width="240" height="280" />`))}</div>
        <a class="btn btn-quiet" href="#/programmes">Créer mon programme moi-même</a>
      </form>
      <div class="dock"><button type="submit" form="goal" class="btn btn-primary btn-tall">${icon("bolt")}${program ? "Changer de programme" : "Créer mon programme"}</button></div>`,
    actions: {
      choose(button) {
        button.closest("form").querySelectorAll(".choice").forEach((b) => b.setAttribute("aria-pressed", b === button));
      },
    },
    mount(root) {
      const form = root.querySelector("form");
      const error = root.querySelector(".error");
      const fail = (message, field) => {
        error.textContent = message;
        error.hidden = false;
        (field ?? error).scrollIntoView({ block: "center" });
        field?.focus({ preventScroll: true });
      };
      // « Entrée » ferme le clavier : le programme ne se crée qu'avec le bouton.
      form.addEventListener("keydown", (event) => {
        if (event.key !== "Enter" || event.target.tagName !== "INPUT") return;
        event.preventDefault();
        event.target.blur();
      });
      form.addEventListener("submit", async (event) => {
        event.preventDefault();
        const { name, weight } = form.elements;
        error.hidden = true;
        if (!name.value.trim()) return fail("Écris ton prénom.", name);
        let bodyWeightKg;
        try {
          bodyWeightKg = readBodyWeight(weight.value);
        } catch (reason) {
          return fail(reason.message, weight);
        }
        const objectiveId = form.querySelector('.choice[aria-pressed="true"]')?.dataset.id;
        if (!objectiveId) return fail("Choisis un résultat ou une zone du corps.");
        const firstName = name.value.trim();
        await followObjective(profile.id, objectiveId, { name: firstName, bodyWeightKg });
        go("/");
        return showToast(program?.objectiveId === objectiveId ? "C’est enregistré" : "Programme prêt");
      });
    },
  };
}
