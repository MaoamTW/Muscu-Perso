/** toast.js : petit message en bas, avec une action possible (« Annuler »). */
import { html, setHtml } from "../core/dom.js";

let timer = null;

export function showToast(message, { action = null, onAction = null, sticky = false } = {}) {
  const root = document.querySelector("#toasts");
  clearTimeout(timer);
  setHtml(root, html`<div class="toast"><span>${message}</span>${action && html`<button type="button" class="toast-action">${action}</button>`}</div>`);
  const hide = () => root.replaceChildren();
  root.querySelector("button")?.addEventListener("click", () => {
    hide();
    onAction();
  });
  if (!sticky) timer = setTimeout(hide, action ? 7000 : 3200);
}
