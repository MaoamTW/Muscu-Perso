/** Échauffement guidé : les étapes s'enchaînent toutes seules. */
import { html, setHtml } from "../core/dom.js";
import { formatClock } from "../core/format.js";
import { infoOf } from "../data/catalog.js";
import { activeProgram, listSessions, loadContext } from "../data/repo.js";
import { warmupFor } from "../domain/plan.js";
import { nextDay } from "../domain/stats.js";
import { keepAwake, playEnd, playTick, unlockSound } from "../ui/device.js";
import { thumb } from "../ui/figures.js";
import { icon } from "../ui/icons.js";
import { mark, meter, pageHead } from "../ui/parts.js";

const LAST_SECONDS = 10; // le tic n'accompagne que la fin

export async function warmupPage() {
  const { profile } = await loadContext();
  const program = await activeProgram(profile);
  const day = nextDay(program, await listSessions(profile.id));
  const steps = warmupFor(program?.objectiveId, day?.items ?? []);
  const examples = (step) => step.examples.length > 0 && html`<div class="thumbs">${step.examples.map((id) => html`<figure>${thumb(id, infoOf(id).name)}<figcaption class="muted small">${infoOf(id).name}</figcaption></figure>`)}</div>`;
  let timer = null;

  function run(root) {
    let index = 0;
    let endsAt = Date.now() + steps[0].seconds * 1000;
    let shown = null;
    const box = root.querySelector("#warmup");
    const dock = root.querySelector(".dock");

    const stop = () => {
      clearInterval(timer);
      timer = null;
      keepAwake(false);
    };
    const finish = () => {
      stop();
      setHtml(box, html`<section class="card"><div class="card-title"><h2>Échauffement terminé</h2><p class="muted">Tu peux commencer ta séance.</p></div></section>`);
      setHtml(dock, html`<a class="btn btn-primary btn-tall" href="#/${day ? `apercu/seance/${day.id}` : ""}">Voir ma séance</a>`);
    };
    const show = () => {
      shown = null;
      setHtml(box, html`
        <section class="card">
          <div class="card-title"><h2>${steps[index].name}</h2><p class="muted">Étape ${index + 1} sur ${steps.length}</p></div>
          <p class="clock" role="timer"></p>
          ${meter(1, "Temps restant", true)}
          ${steps[index].note && html`<p>${steps[index].note}</p>`}
          ${examples(steps[index])}
        </section>`);
      setHtml(dock, html`<button type="button" class="btn btn-secondary btn-tall" data-action="skip">${index + 1 < steps.length ? "Étape suivante" : "Terminer"}</button>`);
      tick();
    };
    const goNext = (from) => {
      index += 1;
      if (index >= steps.length) return finish();
      endsAt = from + steps[index].seconds * 1000;
      return show();
    };
    /** L'étape est déduite de l'heure : juste même si le téléphone s'est verrouillé. */
    const tick = () => {
      const now = Date.now();
      if (now >= endsAt) {
        if (now - endsAt < 5000) playEnd();
        return goNext(endsAt);
      }
      const left = Math.ceil((endsAt - now) / 1000);
      if (left === shown) return undefined;
      shown = left;
      if (left <= LAST_SECONDS) playTick();
      box.querySelector(".clock").textContent = formatClock(left);
      box.querySelector(".meter span").style.setProperty("--ratio", left / steps[index].seconds);
      return undefined;
    };
    keepAwake(true);
    unlockSound();
    timer = setInterval(tick, 250);
    show();
    return () => goNext(Date.now());
  }

  let skip = () => {};
  return {
    title: "Échauffement",
    focus: true,
    body: html`
      ${pageHead({ title: "Échauffement", note: "15 min avant ta séance", back: "/" })}
      <div id="warmup" class="stack">
        <p class="muted">Pour préparer ton corps et limiter le risque de blessure.</p>
        ${steps.map((step, i) => html`
          <section class="card">
            <div class="warmup-step">${mark(i + 1)}<div class="card-title"><h2>${step.name}</h2><p class="muted">${step.seconds / 60} min</p></div></div>
            ${step.note && html`<p class="muted">${step.note}</p>`}
            ${examples(step)}
          </section>`)}
      </div>
      <div class="dock"><button type="button" class="btn btn-primary btn-tall" data-action="begin">${icon("play")}Commencer</button></div>`,
    actions: {
      begin: (button) => (skip = run(button.closest(".page"))),
      skip: () => skip(),
    },
    mount: () => () => {
      clearInterval(timer);
      keepAwake(false);
    },
  };
}
