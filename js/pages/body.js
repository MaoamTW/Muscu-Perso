/** Corps : homme ou femme, puis le muscle à toucher, puis avec ou sans matériel. */
import { html, setHtml } from "../core/dom.js";
import { go } from "../core/router.js";
import { loadContext, updateProfile } from "../data/repo.js";
import { BODY_EXERCISES } from "../data/library/bodyExercises.js";
import { ZONES } from "../data/library/bodyZones.js";
import { idOf } from "../data/catalog.js";
import { vibrate } from "../ui/device.js";
import { bodyCloseUp, bodyMap, drawingFrame, scene } from "../ui/figures.js";
import { icon } from "../ui/icons.js";
import { pageHead, segments } from "../ui/parts.js";
import { EDGE_PX } from "../ui/swipe.js";

const MODELS = { homme: "male", femme: "female" };
let view = "face";

export async function bodyPage() {
  const { profile } = await loadContext();
  return {
    title: "Corps",
    body: html`
      ${scene("salle")}
      ${pageHead({ title: "Corps", note: "Qui veux-tu voir ?", profile })}
      <div class="models">
        ${Object.entries(MODELS).map(([path, model]) => html`
          <button type="button" class="card model" data-action="model" data-path="${path}" aria-pressed="${profile.bodyModel === model}">
            <img src="images/corps/${model}-face.webp" alt="" width="800" height="1400" />
            <strong>${path === "homme" ? "Homme" : "Femme"}</strong>
            <span class="muted small">${profile.bodyModel === model ? "Ton dernier choix" : " "}</span>
          </button>`)}
      </div>`,
    actions: {
      async model(button) {
        await updateProfile(profile.id, { bodyModel: MODELS[button.dataset.path] });
        go(`/corps/${button.dataset.path}`);
      },
    },
  };
}

/** /corps/homme et /corps/femme montrent la carte ; /corps/pectoraux montre le muscle. */
export async function bodyPartPage({ id }) {
  if (MODELS[id]) return mapPage(MODELS[id]);
  return ZONES[id] ? zonePage(id) : { redirect: "/corps" };
}

function mapPage(model) {
  const turnTo = (root, next) => {
    view = next;
    const map = root.querySelector(".body-stage");
    map.classList.add("is-turning");
    setTimeout(() => {
      setHtml(map, bodyMap(model, view));
      map.classList.remove("is-turning");
      root.querySelectorAll('[data-action="side"]').forEach((b) => b.setAttribute("aria-pressed", b.dataset.value === view));
    }, matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 110);
  };
  const pageOf = (el) => el.closest(".page");
  return {
    title: "Corps",
    body: html`
      ${scene("salle")}
      ${pageHead({ title: "Corps", note: "Touche un muscle", back: "/corps", actions: [{ icon: "rotate", label: "Tourner", action: "turn" }] })}
      <div class="body-page">
        <div class="body-stage" data-own-swipe>${bodyMap(model, view)}</div>
        ${segments("side", [["face", "Face"], ["dos", "Dos"]], view, "Côté")}
      </div>`,
    actions: {
      turn: (el) => turnTo(pageOf(el), view === "face" ? "dos" : "face"),
      side: (el) => turnTo(pageOf(el), el.dataset.value),
    },
    mount(root) {
      const map = root.querySelector(".body-stage");
      let start = null;
      let justSwiped = false;
      map.addEventListener("touchstart", ({ touches: [t] }) => (start = { x: t.clientX, y: t.clientY }), { passive: true });
      map.addEventListener("touchend", ({ changedTouches: [t] }) => {
        const [dx, dy] = [t.clientX - start.x, t.clientY - start.y];
        if (start.x <= EDGE_PX || Math.abs(dx) < 45 || Math.abs(dx) < Math.abs(dy)) return;
        justSwiped = true; // un glissement ne doit pas ouvrir un muscle
        setTimeout(() => (justSwiped = false), 300);
        vibrate("slide");
        turnTo(root, dx < 0 ? "dos" : "face");
      }, { passive: true });
      map.addEventListener("click", (event) => {
        if (!justSwiped) return;
        event.preventDefault();
        event.stopPropagation();
      }, true);
    },
  };
}

async function zonePage(zoneId) {
  const { profile } = await loadContext();
  const model = profile.bodyModel ?? "male";
  const back = `/corps/${model === "female" ? "femme" : "homme"}`;
  return {
    title: ZONES[zoneId].label,
    body: html`
      ${pageHead({ title: ZONES[zoneId].label, note: "Comment veux-tu t’entraîner ?", back })}
      <div class="stack zone-page">
        <div class="card closeup">${bodyCloseUp(model, zoneId)}</div>
        <div class="models">
          ${[["materiel", "gear", "Avec matériel"], ["sans-materiel", "body", "Poids du corps"]].map(([path, key, title]) => html`
            <a class="card mode" href="#/apercu/muscle/${zoneId}/${path}">
              <span class="paper">${drawingFrame(idOf(BODY_EXERCISES[zoneId][key][0].name), 0.5)}</span>
              <strong>${title}</strong>${icon("next")}
            </a>`)}
        </div>
      </div>`,
  };
}
