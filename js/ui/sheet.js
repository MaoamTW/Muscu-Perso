/** sheet.js : feuille qui monte du bas (téléphone) ou fenêtre centrée (ordinateur). */
import { bindActions, html, setHtml } from "../core/dom.js";
import { icon } from "./icons.js";
import { showToast } from "./toast.js";

/**
 * Ouvre une feuille et attend la réponse. Fermer renvoie undefined.
 * actions : { nom(element, close, sheet) } ; close(valeur) ferme et répond.
 * from : élément touché. La feuille en sort et y retourne, comme une app sur iPhone.
 */
export function openSheet({ title, body, actions = {}, mount, tall = false, from = null }) {
  return new Promise((resolve) => {
    const dialog = document.createElement("dialog");
    dialog.className = `sheet${tall ? " sheet-tall" : ""}`;
    dialog.setAttribute("aria-label", title);
    setHtml(dialog, html`
      <div class="sheet-inner">
        <header class="sheet-head">
          <h2>${title}</h2>
          <button type="button" class="icon-btn" data-action="close" aria-label="Fermer">${icon("close")}</button>
        </header>
        <div class="sheet-body">${body}</div>
      </div>`);
    let answer;
    const close = async (value) => {
      answer = value;
      await shrink(dialog, from);
      dialog.close();
    };
    const wrapped = { close: () => close(undefined) };
    for (const [name, action] of Object.entries(actions)) wrapped[name] = (element) => action(element, close, dialog);
    bindActions(dialog, wrapped, (error) => showToast(error.message));
    dialog.addEventListener("click", (event) => event.target === dialog && close(undefined));
    dialog.addEventListener("cancel", (event) => {
      event.preventDefault();
      close(undefined);
    });
    dialog.addEventListener("close", () => {
      dialog.remove();
      resolve(answer);
    });
    document.body.append(dialog);
    dialog.showModal();
    grow(dialog, from);
    mount?.(dialog, close);
  });
}

/** Position de départ : la feuille réduite et découpée à la taille du bouton. null si le bouton n’est plus à l’écran. */
function shrunkInto(dialog, from) {
  if (!from?.isConnected || matchMedia("(prefers-reduced-motion: reduce)").matches) return null;
  const target = from.getBoundingClientRect();
  const sheet = dialog.getBoundingClientRect();
  if (!target.width || target.bottom < 0 || target.top > innerHeight) return null;
  const scale = target.width / sheet.width;
  return {
    transformOrigin: "0 0",
    transform: `translate(${target.left - sheet.left}px, ${target.top - sheet.top}px) scale(${scale})`,
    clipPath: `inset(0 0 ${Math.max(0, sheet.height - target.height / scale)}px 0 round ${14 / scale}px)`,
  };
}
const OPENED = { transformOrigin: "0 0", transform: "none", clipPath: "inset(0 0 0px 0 round 28px)" };

function grow(dialog, from) {
  if (!from) return;
  dialog.classList.add("has-origin"); // pas l’animation habituelle
  const small = shrunkInto(dialog, from);
  if (small) dialog.animate([small, OPENED], { duration: 400, easing: "cubic-bezier(.22, .9, .24, 1)" });
}

async function shrink(dialog, from) {
  const small = from && shrunkInto(dialog, from);
  if (small) await dialog.animate([OPENED, small], { duration: 260, easing: "cubic-bezier(.4, 0, .2, 1)", fill: "forwards" }).finished.catch(() => {});
}

export const confirmSheet = ({ title, text, confirm, danger = false, cancel = "Annuler" }) =>
  openSheet({
    title,
    body: html`
      <p class="muted">${text}</p>
      <div class="sheet-actions">
        <button type="button" class="btn ${danger ? "btn-danger" : "btn-primary"}" data-action="yes">${confirm}</button>
        <button type="button" class="btn btn-quiet" data-action="close">${cancel}</button>
      </div>`,
    actions: { yes: (_, close) => close(true) },
  }).then(Boolean);

/** Demande un texte court (nom d’un programme, d’une séance...). */
export const askText = ({ title, label, value = "", confirm = "Enregistrer" }) =>
  openSheet({
    title,
    body: html`
      <form class="stack" novalidate>
        <label class="field"><span>${label}</span><input name="text" value="${value}" maxlength="60" autocomplete="off" enterkeyhint="done" required /></label>
        <button type="submit" class="btn btn-primary">${confirm}</button>
      </form>`,
    mount(dialog, close) {
      const input = dialog.querySelector("input");
      input.focus();
      input.select();
      dialog.querySelector("form").addEventListener("submit", (event) => {
        event.preventDefault();
        const text = input.value.trim();
        if (text) close(text);
        else input.focus();
      });
    },
  });
