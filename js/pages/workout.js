/**
 * Séance en cours : un seul exercice à l'écran, une pause, puis la suite. Déroulé repris de Forge.
 * Décompte 3, 2, 1, Go ; série en cours (carte verte) ; pause (rond au centre) ; fin.
 */
import { html } from "../core/dom.js";
import { formatClock, formatDate, formatKg, formatMeasure, formatMinutes, formatSet, formatSets, formatTarget, formatVolume, fromUnit, plural, toUnit, weightUnit } from "../core/format.js";
import { go, refresh } from "../core/router.js";
import { infoOf } from "../data/catalog.js";
import { listExercises, listSessions, loadContext, updateSettings } from "../data/repo.js";
import { adviceFor } from "../domain/advice.js";
import { newRecords, performances, recordsFor, sessionTotals, successful } from "../domain/stats.js";
import { remaining, shiftRest } from "../domain/rest.js";
import * as w from "../domain/workout.js";
import { keepAwake, playCount, playGo, playTick, setSound } from "../ui/device.js";
import { art, drawingFrame, drawingMotion } from "../ui/figures.js";
import { icon } from "../ui/icons.js";
import { closeLive, isStale, liveDraft, onLive, updateLive } from "../ui/live.js";
import { facts, headButton, mark, recordRow, row, rows } from "../ui/parts.js";
import { confirmSheet, openSheet } from "../ui/sheet.js";
import { bindSteppers, stepper } from "../ui/stepper.js";
import { showToast } from "../ui/toast.js";
import { addExtra } from "./extra.js";

const COUNTDOWN_MS = 3000;
const RING = 2 * Math.PI * 46;
const FEELINGS = [["easy", "Facile"], ["good", "Bien"], ["failed", "Ratée"]];
const capital = (text) => text[0].toUpperCase() + text.slice(1);

/* ---------- Réglage d'une série ---------- */

const weightStep = (settings) => (weightUnit() === "lb" ? 5 : settings.weightStep);
const setFields = (item, set, step) => html`
  ${item.mode === "time" && stepper({ name: "seconds", label: "Temps", unit: "s", value: set.seconds, step: 5, max: 14400, big: true })}
  ${item.mode !== "time" && stepper({ name: "weight", label: item.mode === "bodyweight" ? "Lest, si tu en mets" : "Poids", unit: weightUnit(), value: toUnit(set.weight), step, max: 2000, big: item.mode === "weight" })}
  ${item.mode !== "time" && stepper({ name: "reps", label: "Répétitions", value: set.reps, max: 999, big: true })}`;

const feelingButtons = (action, current, data = "") => html`
  <div class="segments is-wide" role="group" aria-label="C’était comment ?" ${data}>
    ${FEELINGS.map(([value, label]) => html`<button type="button" data-action="${action}" data-value="${value}" aria-pressed="${value === current}">${label}</button>`)}
  </div>`;

/**
 * Poids, répétitions et ressenti d'une série. Renvoie les valeurs changées, ou undefined.
 * hints : la dernière fois, le conseil du jour.
 */
export function fixSetSheet(item, set, index, step, { hints = [], canRemove = false } = {}) {
  let values = {};
  return openSheet({
    title: item.name,
    body: html`
      <p class="muted">Série ${index + 1}${item.sets.length > 1 ? ` sur ${item.sets.length}` : ""}</p>
      <div class="stepper-stack">${setFields(item, set, step)}</div>
      ${set.done && feelingButtons("feeling", set.feeling)}
      ${hints.map((hint) => html`<p class="muted small">${hint}</p>`)}
      <div class="sheet-actions">
        <button type="button" class="btn btn-primary" data-action="save">C’est bon</button>
        ${canRemove && html`<button type="button" class="btn btn-quiet is-danger" data-action="remove">Retirer cette série</button>`}
      </div>`,
    actions: {
      feeling(button) {
        values = { ...values, feeling: button.dataset.value };
        button.parentElement.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", b === button));
      },
      save(_, close) {
        if (set.done && !w.isComplete({ ...set, ...values }, item.mode)) throw new Error("Il manque une valeur pour cette série.");
        close(values);
      },
      remove: (_, close) => close("remove"),
    },
    mount: (dialog) => bindSteppers(dialog, (name, value) => (values = { ...values, [name]: name === "weight" ? fromUnit(value) : value })),
  });
}

/** Phrases d'aide : ce qui a été fait la dernière fois, et la charge conseillée. */
function hintsFor(item, sessions, context) {
  const last = performances(sessions, item.exerciseId).at(-1);
  const advice = adviceFor(sessions, { id: item.exerciseId, mode: item.mode }, context);
  const reason = { easy: "c’était facile", good: "la charge était bonne", failed: "une série était ratée" }[advice?.outcome];
  return [
    last && `La dernière fois : ${formatSets(last.sets, item.mode)}`,
    advice?.source === "initial" && `Pour commencer, essaie ${formatKg(advice.weight)}. C’est une estimation, ajuste-la.`,
    advice?.source === "history" && `Aujourd’hui, essaie ${formatKg(advice.weight)} (la dernière fois, ${reason}).`,
  ].filter(Boolean);
}

/* ---------- Écrans ---------- */

/** La consigne en grand : { big: "8 à 10", unit: "répétitions" }. */
function goalOf(item, set) {
  if (item.mode === "time") {
    const long = set.seconds >= 120;
    return { big: long ? formatClock(set.seconds) : String(set.seconds ?? 0), unit: long ? "minutes" : "secondes à tenir" };
  }
  const { repsMin = 0, repsMax = 0 } = item.target ?? { repsMin: set.reps, repsMax: set.reps };
  if (!repsMax) return { big: "Max", unit: "autant que tu peux" };
  return { big: repsMin === repsMax ? String(repsMax) : `${repsMin} à ${repsMax}`, unit: "répétitions" };
}
const clockOf = (item, set, left) => (set.seconds >= 120 ? formatClock(left) : String(left));

function nowCard(draft, item, set, flash) {
  const index = item.sets.indexOf(set);
  const running = draft.started?.setId === set.id;
  const goal = goalOf(item, set);
  const series = item.sets.length > 1 ? `Série ${index + 1}` : "";
  const status = running ? capital(`${series} en cours`.trim()) : series ? `${series} sur ${item.sets.length}` : "Prépare-toi";
  const weight = set.weight > 0 && html`<p class="now-weight">avec ${formatKg(set.weight)}</p>`;
  const timed = running && draft.started.endsAt;
  return html`
    <section class="now${running ? " is-running" : ""}">
      <div class="now-head">
        <button type="button" class="paper" data-action="showExercise" data-exercise="${item.exerciseId}" aria-label="Voir la vidéo : ${item.name}">${(running ? drawingMotion(item.exerciseId) : drawingFrame(item.exerciseId, 0.5)) ?? icon("dumbbell")}</button>
        <div><h1 tabindex="-1">${item.name}</h1>${item.note && html`<p>${item.note}</p>`}</div>
      </div>
      <div class="now-goal">
        <p class="now-status" role="status">${status}</p>
        ${running
          ? html`<p class="now-big" data-clock>${timed ? clockOf(item, set, Math.max(1, Math.ceil((draft.started.endsAt - Date.now()) / 1000))) : goal.big}</p><p class="now-unit">${goal.unit}</p>${weight}`
          : html`<p class="now-big now-count" aria-live="assertive">3</p><p class="now-unit">${goal.big} ${goal.unit}</p>${weight}`}
      </div>
      ${item.sets.length > 1 && html`<div class="dots" role="img" aria-label="Série ${index + 1} sur ${item.sets.length}">${item.sets.map((s) => html`<span class="${s.done ? "is-done" : s === set ? "is-current" : ""}"></span>`)}</div>`}
      <button type="button" class="btn btn-tall now-done" data-action="done"${!running && html` disabled`}>${icon("check")}J’ai fini${series ? " ma série" : ""}</button>
      ${flash && html`<p class="now-go" aria-hidden="true">Go</p>`}
    </section>`;
}

const doneSet = ({ lastDone, items }) => {
  const item = lastDone && items.find((i) => i.id === lastDone.itemId);
  const set = item?.sets.find((s) => s.id === lastDone.setId);
  return set?.done ? { item, set } : null;
};

function restScreen(draft, item) {
  const last = doneSet(draft);
  const same = last?.item.id === item.id;
  return html`
    <section class="pause">
      <h1 tabindex="-1">Pause</h1>
      <div class="ring" role="timer">
        <svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="46" /><circle class="ring-left" cx="50" cy="50" r="46" stroke-dasharray="${RING}" style="stroke-dashoffset:${RING * (1 - remaining(draft.rest) / draft.rest.total)}" /></svg>
        <span class="ring-count">${formatClock(remaining(draft.rest))}</span>
      </div>
      ${last && html`<div class="field"><span>C’était comment ?</span>${feelingButtons("lastFeeling", last.set.feeling)}</div>`}
      <div class="btn-row">
        <button type="button" class="btn btn-secondary" data-action="restMore">+ 15 s</button>
        <button type="button" class="btn btn-primary" data-action="restSkip">Passer</button>
      </div>
      <p class="muted">Ensuite : ${same ? `série ${item.sets.findIndex((s) => !s.done) + 1}` : item.name}</p>
    </section>`;
}

/** Tout est fait : seul moment, avec l'arrêt, où le temps est montré. */
function endScreen(draft) {
  const last = doneSet(draft);
  const totals = sessionTotals({ ...draft, finishedAt: draft.updatedAt });
  return html`
    <section class="pause">
      <span class="end-mark">${icon("check")}</span>
      <h1 tabindex="-1">Séance terminée</h1>
      <p class="now-big">${formatMinutes(totals.seconds)}</p>
      <p class="muted">${plural(draft.items.length, "exercice")}, ${plural(totals.sets, "série")}</p>
      ${last && html`<div class="field"><span>Et la dernière série ?</span>${feelingButtons("lastFeeling", last.set.feeling)}</div>`}
      <button type="button" class="btn btn-primary btn-tall" data-action="finish">Enregistrer ma séance</button>
      <button type="button" class="btn btn-quiet" data-action="extra">${icon("plus")}J’ai fait un autre exercice</button>
    </section>`;
}

function stalePage(draft) {
  const canSave = w.progress(draft).done > 0;
  return {
    title: draft.dayName,
    focus: true,
    body: html`
      <header class="page-head"><div class="page-head-text"><h1 tabindex="-1">${draft.dayName}</h1><p class="muted">${formatDate(draft.startedAt)}</p></div></header>
      <section class="card">
        <p>Cette séance n’est pas terminée. Que veux-tu en faire ?</p>
        <button type="button" class="btn btn-primary" data-action="resume">Reprendre</button>
        ${canSave && html`<button type="button" class="btn btn-secondary" data-action="save">L’enregistrer comme ça</button>`}
        <button type="button" class="btn btn-quiet is-danger" data-action="drop">L’abandonner</button>
      </section>`,
    actions: {
      async resume() {
        const pause = Date.now() - Date.parse(draft.updatedAt); // ce temps ne compte pas
        await updateLive({ ...draft, started: null, rest: null, pausedMs: (draft.pausedMs ?? 0) + pause });
        refresh();
      },
      save: () => leave(w.toSession(draft, draft.updatedAt)),
      drop: () => dropSession(),
    },
  };
}

export async function workoutPage() {
  const draft = liveDraft();
  if (!draft) return { redirect: "/" };
  const { profile, settings } = await loadContext();
  const sessions = await listSessions(profile.id);
  if (isStale(draft)) return stalePage(draft);

  let item = w.currentItem(draft);
  if (!w.currentSet(item)) {
    const index = w.nextUnfinished(draft);
    item = index < 0 ? null : draft.items[index];
    if (item) await updateLive(w.goTo(draft, index), { quiet: true });
  }
  const set = w.currentSet(item);
  const live = liveDraft();
  const context = { programId: live.programId, objectiveId: live.programId?.replace("objectif-", ""), bodyWeightKg: profile.bodyWeightKg };
  const next = w.nextUnfinished(live);
  const step = weightStep(settings);
  const change = (value) => updateLive(value).then(refresh);
  const flash = justStarted === live.started?.setId && Boolean(justStarted);
  justStarted = null;

  /** Corrige une série, dans cet ordre : la feuille, puis l'enregistrement. */
  async function fix(target, id) {
    const index = target.sets.findIndex((s) => s.id === id);
    const values = await fixSetSheet(target, target.sets[index], index, step, { hints: hintsFor(target, sessions, context) });
    if (!values) return undefined;
    const { weight, ...rest } = values;
    let changed = w.editSet(liveDraft(), target.id, id, rest);
    if (weight !== undefined) changed = target.sets[index].done ? w.editSet(changed, target.id, id, { weight }) : w.setWeight(changed, target.id, id, weight);
    return change(changed);
  }

  return {
    title: live.dayName,
    immersive: true,
    body: html`
      <header class="live-head">
        ${headButton({ icon: "down", label: "Réduire la séance", href: "/" })}
        <p class="live-title">${live.dayName}</p>
        <button type="button" class="icon-btn" data-action="sound" aria-pressed="${!settings.sound}" aria-label="${settings.sound ? "Couper le son" : "Remettre le son"}">${icon(settings.sound ? "sound" : "sound-off")}</button>
        ${item ? html`<button type="button" class="btn btn-small" data-action="finish">Arrêter</button>` : html`<span></span>`}
        <div class="live-progress" role="img" aria-label="${live.items.filter((i) => !w.currentSet(i)).length} exercices faits sur ${live.items.length}">${live.items.map((i) => html`<span class="${!w.currentSet(i) ? "is-done" : i.id === item?.id ? "is-current" : ""}"></span>`)}</div>
      </header>
      <div class="live-main">
        ${!item ? endScreen(live) : live.rest ? restScreen(live, item) : nowCard(live, item, set, flash)}
        ${item && !live.rest && html`<div class="now-more">
          <button type="button" class="btn btn-quiet" data-action="adjust">${item.mode === "time" ? "Changer le temps" : "Changer le poids ou les répétitions"}</button>
          <button type="button" class="btn btn-quiet" data-action="overview">${next >= 0 && live.items[next].id !== item.id ? `Ensuite : ${live.items[next].name}` : "Voir toute la séance"}</button>
        </div>`}
        ${!item && html`<button type="button" class="btn btn-quiet" data-action="overview">Voir toute la séance</button>`}
      </div>`,
    actions: {
      done() {
        const best = recordsFor(sessions)[item.exerciseId]?.max?.value;
        const already = Math.max(0, ...successful(item.sets).map((s) => s.weight ?? 0));
        if (best && set.weight > Math.max(best, already)) showToast(`Nouveau record : ${item.name}, ${formatKg(set.weight)}`);
        return change(w.completeSet(liveDraft()));
      },
      lastFeeling: (el) => {
        const { itemId, setId } = liveDraft().lastDone;
        return change(w.setFeeling(liveDraft(), itemId, setId, el.dataset.value));
      },
      adjust: () => fix(item, set.id),
      restMore: () => liveDraft().rest && change({ ...liveDraft(), rest: shiftRest(liveDraft().rest, 15) }),
      restSkip: () => change({ ...liveDraft(), rest: null }),
      async sound() {
        await updateSettings({ sound: !settings.sound });
        setSound(!settings.sound);
        refresh();
      },
      extra: async () => (await addExtra()) && refresh(),
      overview: () => overview({ item, fix, change, sessions, context }),
      finish: async () => (await finishWorkout(sessions)) || refresh(),
    },
    mount(root) {
      keepAwake(true);
      const counting = item && !live.rest && live.started?.setId !== set.id;
      let endsAt = Date.now() + COUNTDOWN_MS;
      let shown = null;
      const count = root.querySelector(".now-count");
      const timer = counting && setInterval(() => {
        const left = endsAt - Date.now();
        if (document.querySelector("dialog[open]") || document.hidden || left < -1000) {
          endsAt = Date.now() + COUNTDOWN_MS; // une fenêtre est ouverte : on repart de 3
          shown = null;
          return;
        }
        if (left <= 0) {
          clearInterval(timer);
          playGo();
          justStarted = set.id;
          change(w.beginSet(liveDraft()));
          return;
        }
        const number = Math.ceil(left / 1000);
        if (number === shown) return;
        shown = number;
        playCount(number);
        count.textContent = number;
        count.getAnimations().forEach((animation) => animation.cancel());
        if (!matchMedia("(prefers-reduced-motion: reduce)").matches) count.animate([{ transform: "scale(1.25)", opacity: 0.3 }, { transform: "none", opacity: 1 }], { duration: 300, easing: "ease-out" });
      }, 100);

      let lastSecond = null;
      const stop = onLive((type) => {
        const now = liveDraft();
        if (!now) return;
        if (type === "auto") refresh(); // pause ou chrono finis tout seuls
        if (type !== "tick") return;
        const end = now.rest?.endsAt ?? now.started?.endsAt;
        const left = Math.max(0, Math.ceil((end - Date.now()) / 1000));
        if (left === lastSecond) return;
        lastSecond = left;
        if (now.rest && root.querySelector(".ring-count")) {
          root.querySelector(".ring-count").textContent = formatClock(left);
          root.querySelector(".ring-left").style.strokeDashoffset = RING * (1 - Math.max(0, left - 1) / now.rest.total);
          playTick();
        } else if (now.started && root.querySelector("[data-clock]")) {
          root.querySelector("[data-clock]").textContent = clockOf(item, set, left);
          if (set.seconds < 120 || left <= 10) playTick();
        }
      });
      return () => {
        stop();
        clearInterval(timer);
        keepAwake(false);
      };
    },
  };
}
/** Série dont on vient de donner le départ : « Go » s'affiche une seule fois. */
let justStarted = null;

/* ---------- Toute la séance ---------- */

async function overview({ item: shown, fix, change, sessions, context }) {
  const draft = liveDraft();
  const answer = await openSheet({
    title: draft.dayName,
    body: html`
      ${draft.adjustments?.length > 0 && html`<p class="muted small">Adaptée à ${formatMinutes(draft.minutes * 60)} : ${draft.adjustments.join(", ")}.</p>`}
      <ol class="rows">
        ${draft.items.map((item, i) => {
          const done = item.sets.filter((s) => s.done);
          const complete = done.length === item.sets.length;
          const current = item.id === shown?.id;
          const state = item.added ? "Hors programme" : complete ? "Fait" : current ? "En cours" : done.length ? `${done.length} sur ${plural(item.sets.length, "série")}` : formatTarget(item.target ?? { sets: item.sets.length, repsMin: 0, repsMax: 0 }, item.mode);
          return html`<li>
            <div class="row-tools">
              ${complete ? row({ lead: mark(i + 1, true), title: item.name, note: state }) : row({ lead: mark(i + 1), title: item.name, note: item.original ? `${state}, remplace ${item.original}` : state, action: "open", data: { index: i }, current })}
              <button type="button" class="icon-btn" data-action="remove" data-id="${item.id}" aria-label="Retirer ${item.name}">${icon("trash")}</button>
            </div>
            ${done.length > 0 && html`<div class="set-chips">${done.map((s) => html`<button type="button" class="chip" data-action="edit" data-item="${item.id}" data-set="${s.id}" aria-label="Modifier la série ${item.sets.indexOf(s) + 1}">${formatSet(s, item.mode)}</button>`)}</div>`}
            ${current && !complete && html`<button type="button" class="btn btn-quiet" data-action="replace">${icon("rotate")}${["bodyweight", undefined].includes(infoOf(item.exerciseId)?.equipment) ? "Changer d’exercice" : "Matériel pris ? Remplacer"}</button>`}
          </li>`;
        })}
      </ol>
      <div class="sheet-actions"><button type="button" class="btn btn-secondary" data-action="extra">${icon("plus")}J’ai fait un autre exercice</button></div>
      <p class="muted small">Ajouter, remplacer ou retirer ici ne change pas ton programme.</p>`,
    actions: {
      open: (el, close) => close({ open: Number(el.dataset.index) }),
      edit: (el, close) => close({ edit: el.dataset }),
      remove: (el, close) => close({ remove: el.dataset.id }),
      replace: (_, close) => close({ replace: true }),
      extra: (_, close) => close({ extra: true }),
    },
  });
  if (answer?.extra) return (await addExtra()) && refresh();
  if (answer?.open !== undefined) return change({ ...w.goTo(liveDraft(), answer.open), started: null, rest: null });
  if (answer?.edit) return fix(liveDraft().items.find((i) => i.id === answer.edit.item), answer.edit.set);
  if (answer?.replace) return replaceItem(shown, change, sessions, context);
  if (answer?.remove) {
    const item = draft.items.find((i) => i.id === answer.remove);
    const sure = !item.sets.some((s) => s.done) || (await confirmSheet({
      title: `Retirer ${item.name} ?`, text: "Les séries déjà faites sur cet exercice seront perdues.", confirm: "Retirer l’exercice", danger: true,
    }));
    if (!sure) return undefined;
    const left = w.removeExercise(liveDraft(), item.id);
    return change({ ...left, started: left.started?.itemId === item.id ? null : left.started, lastDone: left.lastDone?.itemId === item.id ? null : left.lastDone });
  }
  return undefined;
}

/** Propose les exercices qui travaillent le même muscle, sans reproposer ceux déjà essayés. */
async function replaceItem(item, change, sessions, context) {
  const library = await listExercises();
  const used = new Set([...(item.tried ?? []), ...liveDraft().items.map((i) => i.exerciseId)]);
  const found = (infoOf(item.exerciseId)?.alternatives ?? []).map((id) => library.find((e) => e.id === id)).filter((e) => e && !used.has(e.id) && (e.mode === "time") === (item.mode === "time"));
  if (!found.length) return showToast("Aucun exercice de remplacement pour celui-ci");
  const id = await openSheet({
    title: `Remplacer ${item.name}`,
    body: html`
      ${item.sets.some((s) => s.done) && html`<p class="muted">Les séries déjà faites sur cet exercice seront effacées.</p>`}
      ${rows(found.map((e) => row({ lead: art(e.id), title: e.name, note: e.muscle, action: "choose", data: { id: e.id } })))}`,
    actions: { choose: (el, close) => close(el.dataset.id) },
  });
  if (!id) return undefined;
  const exercise = found.find((e) => e.id === id);
  await change(w.replaceExercise(liveDraft(), item.id, exercise, sessions, context));
  return showToast(`Remplacé par ${exercise.name}`);
}

/* ---------- Fin ---------- */

/** Fin de séance, depuis la séance ou l'accueil. Renvoie true si on a quitté la séance. */
export async function finishWorkout(sessions) {
  const draft = liveDraft();
  const { done, total } = w.progress(draft);
  const finishedAt = done === total ? draft.updatedAt : new Date().toISOString();
  const session = w.toSession(draft, finishedAt);
  if (!session) {
    const quit = await confirmSheet({ title: "Mettre fin à la séance ?", text: "Aucune série n’est faite : il n’y a rien à enregistrer.", confirm: "Supprimer la séance", cancel: "Continuer la séance", danger: true });
    if (quit) await leave(null);
    return quit;
  }
  const totals = sessionTotals(session);
  const records = newRecords(session, sessions);
  const answer = await openSheet({
    title: done === total ? "Enregistrer ma séance" : "Mettre fin à la séance ?",
    body: html`
      ${facts([[formatMinutes(totals.seconds), "Durée"], [totals.sets, totals.sets > 1 ? "Séries" : "Série"], ...(totals.volume ? [[formatVolume(totals.volume), "Soulevés"]] : [])])}
      ${records.length > 0 && rows(records.map((r) => recordRow({ title: r.name, note: `Record, avant ${formatMeasure(r.previous, r.unit)}`, value: formatMeasure(r.value, r.unit) })))}
      ${done < total && html`<p class="muted">Tu as fait ${plural(done, "série")} sur ${total}. Les autres ne seront pas comptées.</p>`}
      <label class="field"><span>Note, si tu veux</span><textarea name="note" rows="2" maxlength="500">${draft.note}</textarea></label>
      <div class="sheet-actions">
        <button type="button" class="btn btn-primary" data-action="save">${done === total ? "Enregistrer" : "Enregistrer et terminer"}</button>
        <button type="button" class="btn btn-quiet" data-action="close">Continuer la séance</button>
        <button type="button" class="btn btn-quiet is-danger" data-action="drop">Supprimer la séance</button>
      </div>`,
    actions: {
      save: (_, close, dialog) => close({ note: dialog.querySelector("textarea").value.trim() }),
      drop: (_, close) => close("drop"),
    },
  });
  if (answer === "drop") return dropSession();
  if (!answer) return false;
  await leave({ ...session, note: answer.note });
  return true;
}

async function dropSession() {
  const count = w.progress(liveDraft()).done;
  const sure = count === 0 || (await confirmSheet({
    title: "Supprimer la séance ?", text: count > 1 ? `Les ${count} séries faites seront perdues.` : "La série faite sera perdue.", confirm: "Supprimer la séance", cancel: "Continuer la séance", danger: true,
  }));
  if (sure) await leave(null);
  return sure;
}

async function leave(session) {
  await closeLive(session);
  go(session ? `/seances/${session.id}` : "/", { replace: true });
  showToast(session ? "Séance enregistrée" : "Séance supprimée");
}
