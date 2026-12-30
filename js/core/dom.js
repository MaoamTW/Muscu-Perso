/** dom.js : écrire du HTML sans risque, et relier les boutons à leurs actions. */

class Safe {
  constructor(text) {
    this.text = text;
  }
  toString() {
    return this.text;
  }
}

const ESCAPES = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const escape = (value) => String(value).replace(/[&<>"']/g, (c) => ESCAPES[c]);

function render(value) {
  if (value === null || value === undefined || value === false) return "";
  if (Array.isArray(value)) return value.map(render).join("");
  return value instanceof Safe ? value.text : escape(value);
}

/** html`<p>${nom}</p>` : tout ce qui est inséré est échappé, sauf un autre html`...`. */
export const html = (strings, ...values) => new Safe(strings.reduce((out, part, i) => out + render(values[i - 1]) + part));

/** Pour du HTML écrit dans le code (icônes), jamais pour un texte saisi. */
export const trusted = (text) => new Safe(text);

export function setHtml(element, content) {
  element.innerHTML = render(content);
}

/**
 * Relie les éléments data-action="nom" aux fonctions { nom(element, event) }.
 * Un seul écouteur : il marche aussi pour les éléments ajoutés plus tard.
 */
export function bindActions(root, actions, onError) {
  root.addEventListener("click", async (event) => {
    const target = event.target.closest("[data-action]");
    if (!target || !root.contains(target) || target.disabled) return;
    const action = actions[target.dataset.action];
    if (!action) return;
    try {
      await action(target, event);
    } catch (error) {
      console.error(error);
      onError(error);
    }
  });
}
