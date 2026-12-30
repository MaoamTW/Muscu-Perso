/** stepper.js : grand réglage − valeur +, au pouce ou au clavier. */
import { html } from "../core/dom.js";
import { formatNumber, parseDecimal } from "../core/format.js";
import { icon } from "./icons.js";

export const stepper = ({ name, label, unit = "", value, step = 1, min = 0, max = 9999, big = false }) => html`
  <div class="stepper${big ? " stepper-big" : ""}" data-stepper="${name}" data-step="${step}" data-min="${min}" data-max="${max}">
    <label for="f-${name}">${label}</label>
    <div class="stepper-row">
      <button type="button" class="round-btn" data-dir="-1" aria-label="${label}, moins ${formatNumber(step)}">${icon("minus")}</button>
      <span class="stepper-value">
        <input id="f-${name}" name="${name}" type="text" inputmode="${Number.isInteger(step) ? "numeric" : "decimal"}" autocomplete="off" enterkeyhint="done"
          value="${value === null ? "" : formatNumber(value).replace(/\s/g, "")}" placeholder="0" />
        ${unit && html`<span class="unit">${unit}</span>`}
      </span>
      <button type="button" class="round-btn" data-dir="1" aria-label="${label}, plus ${formatNumber(step)}">${icon("plus")}</button>
    </div>
  </div>`;

const clamp = (value, box) => Math.min(Number(box.dataset.max), Math.max(Number(box.dataset.min), value));
const show = (value) => (value === null ? "" : formatNumber(value).replace(/\s/g, ""));

/** Branche tous les réglages d’un bloc. onChange(nom, valeur) ; un champ vidé vaut null. */
export function bindSteppers(root, onChange = () => {}) {
  root.querySelectorAll("[data-stepper]").forEach((box) => {
    const input = box.querySelector("input");
    const integer = Number.isInteger(Number(box.dataset.step));
    let last = parseDecimal(input.value);
    const commit = (value) => {
      last = value === null ? null : clamp(integer ? Math.round(value) : value, box);
      input.value = show(last);
      onChange(box.dataset.stepper, last);
    };
    box.addEventListener("click", (event) => {
      const button = event.target.closest("[data-dir]");
      if (!button) return;
      const step = Number(box.dataset.step) * Number(button.dataset.dir);
      commit(Math.round(((parseDecimal(input.value) ?? 0) + step) * 100) / 100);
    });
    input.addEventListener("focus", () => input.select());
    // Enregistré à chaque frappe : rien n’est perdu si l’app se ferme.
    input.addEventListener("input", () => {
      const value = parseDecimal(input.value);
      if (value !== null) onChange(box.dataset.stepper, clamp(integer ? Math.round(value) : value, box));
    });
    input.addEventListener("change", () => {
      const value = parseDecimal(input.value);
      commit(value === null && input.value.trim() !== "" ? last : value);
    });
    input.addEventListener("keydown", (event) => {
      if (event.key !== "Enter") return;
      event.preventDefault();
      input.blur();
    });
  });
}

/** Lit les valeurs affichées : { nom: nombre | null }. */
export const readSteppers = (root) =>
  Object.fromEntries([...root.querySelectorAll("[data-stepper]")].map((box) => {
    const value = parseDecimal(box.querySelector("input").value);
    return [box.dataset.stepper, value === null ? null : clamp(value, box)];
  }));
