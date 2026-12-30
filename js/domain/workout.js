/**
 * workout.js : la séance en cours. Chaque fonction reçoit la séance et en renvoie une nouvelle.
 * Le programme n’est que copié au départ : rien ici ne peut le modifier.
 */
import { createDraft, newId } from "../data/schema.js";
import { adviceFor } from "./advice.js";
import { startRest } from "./rest.js";

function makeItem(exercise, target, { previous = [], weight = null, note = "", added = false } = {}) {
  const count = target?.sets ?? Math.max(1, previous.length);
  return {
    id: newId(),
    exerciseId: exercise.id,
    name: exercise.name,
    muscle: exercise.muscle,
    mode: exercise.mode,
    added,
    target,
    note,
    sets: Array.from({ length: count }, (_, i) => makeSet(exercise.mode, target, previous[i] ?? previous.at(-1), weight)),
  };
}

/**
 * Répétitions préremplies au minimum prévu, poids au conseil du jour. 0 = « autant que possible », donc rien de prérempli.
 * Un temps suit toujours le programme : c’est la durée du chrono.
 */
function makeSet(mode, target, previous, weight) {
  const time = mode === "time";
  return {
    id: newId(),
    weight: weight ?? previous?.weight ?? null,
    reps: time ? null : (target?.repsMin || previous?.reps) ?? null,
    seconds: time ? (target?.repsMax || previous?.seconds) ?? null : null,
    done: false,
    feeling: null,
  };
}

/** Le poids conseillé n’est inventé nulle part : il vient des séances passées, ou d’une estimation affichée comme telle. */
function plannedItem(exercise, { sets, repsMin, repsMax, restSec, note }, sessions, context) {
  return makeItem(exercise, { sets, repsMin, repsMax, restSec }, { weight: adviceFor(sessions, exercise, context)?.weight ?? null, note: note ?? "" });
}

/**
 * plan : { items, adjustments, minutes } quand la séance a été raccourcie.
 * program peut être null : séance d’un muscle, depuis Corps.
 */
export function startFromDay(profile, program, day, exercises, sessions, plan = {}) {
  const library = new Map(exercises.map((e) => [e.id, e]));
  const context = { programId: program?.id, objectiveId: program?.objectiveId, bodyWeightKg: profile.bodyWeightKg };
  const items = (plan.items ?? day.items)
    .filter((item) => library.has(item.exerciseId))
    .map((item) => plannedItem(library.get(item.exerciseId), item, sessions, context));
  return createDraft(profile.id, {
    programId: program?.id ?? null, programName: program?.name ?? null, dayId: program ? day.id : null, dayName: day.name,
    items, minutes: plan.minutes ?? null, adjustments: plan.adjustments ?? [],
  });
}

const mapItem = (draft, itemId, change) => ({ ...draft, items: draft.items.map((i) => (i.id === itemId ? change(i) : i)) });
const mapSet = (draft, itemId, setId, change) =>
  mapItem(draft, itemId, (item) => ({ ...item, sets: item.sets.map((s) => (s.id === setId ? change(s) : s)) }));

export const editSet = (draft, itemId, setId, values) => mapSet(draft, itemId, setId, (s) => ({ ...s, ...values }));

/** Il faut au moins des répétitions ou un temps. Le poids peut rester vide. */
export const isComplete = (set, mode) => (mode === "time" ? set.seconds > 0 : set.reps > 0);

/** La série affichée part : chrono pour un temps, sans limite pour des répétitions. */
export function beginSet(draft, now = Date.now()) {
  const item = currentItem(draft);
  const set = currentSet(item);
  return { ...draft, rest: null, started: { itemId: item.id, setId: set.id, endsAt: set.seconds ? now + set.seconds * 1000 : null } };
}

/**
 * La série en cours est faite : « Bien » par défaut, à préciser pendant la pause.
 * Lance la pause, puis passe à l’exercice suivant quand celui-ci est fini.
 */
export function completeSet(draft, now = Date.now()) {
  const { itemId, setId } = draft.started;
  const next = mapSet(draft, itemId, setId, (s) => ({ ...s, done: true, doneAt: new Date(now).toISOString(), feeling: "good" }));
  const index = next.items.findIndex((i) => i.id === itemId);
  const item = next.items[index];
  const placed = { ...next, currentIndex: index, started: null, lastDone: { itemId, setId } };
  const following = currentSet(item) ? index : nextUnfinished(placed);
  return { ...placed, currentIndex: following < 0 ? index : following, rest: following < 0 ? null : startRest(item.target?.restSec ?? 90, now) };
}

export const setFeeling = (draft, itemId, setId, feeling) => mapSet(draft, itemId, setId, (s) => ({ ...s, feeling }));

/** Remplace un exercice (matériel pris) : mêmes séries, nouvel exercice. */
export function replaceExercise(draft, itemId, exercise, sessions, context) {
  const old = draft.items.find((i) => i.id === itemId);
  const planned = plannedItem(exercise, old.target ?? { sets: old.sets.length, repsMin: 0, repsMax: 0, restSec: 90 }, sessions, context);
  const next = { ...planned, id: old.id, original: old.original ?? old.name, tried: [...(old.tried ?? [old.exerciseId]), exercise.id] };
  return { ...mapItem(draft, itemId, () => next), started: null, lastDone: null, rest: null };
}

/** Un exercice déjà fait, avec toutes ses séries. Sert pendant la séance, après, ou tout seul. */
export function doneItem(exercise, { sets, reps = null, seconds = null, weight = null }, at = new Date().toISOString()) {
  const item = makeItem(exercise, null, { added: true });
  const values = exercise.mode === "time" ? { seconds, reps: null } : { reps, seconds: null };
  return { ...item, sets: Array.from({ length: sets }, () => ({ id: newId(), weight, ...values, done: true, doneAt: at, feeling: null })) };
}

/** Séance qui ne contient que des exercices faits en dehors du programme. */
export const extraSession = (profileId, item, at) => {
  const { currentIndex, rest, started, lastDone, ...base } = createDraft(profileId, { dayName: "Hors programme", startedAt: at, finishedAt: at, extra: true, items: [item] });
  return { ...base, id: newId() };
};

/** Change le poids de la série en cours ; les suivantes qui avaient le même poids suivent. */
export function setWeight(draft, itemId, setId, weight) {
  const item = draft.items.find((i) => i.id === itemId);
  const index = item.sets.findIndex((s) => s.id === setId);
  const old = item.sets[index].weight;
  return mapItem(draft, itemId, (i) => ({
    ...i,
    sets: i.sets.map((s, n) => (n === index || (n > index && !s.done && s.weight === old) ? { ...s, weight } : s)),
  }));
}

export const uncheckSet = (draft, itemId, setId) => mapSet(draft, itemId, setId, ({ doneAt, ...s }) => ({ ...s, done: false }));
export const removeSet = (draft, itemId, setId) => mapItem(draft, itemId, (i) => ({ ...i, sets: i.sets.filter((s) => s.id !== setId) }));
export const addSet = (draft, itemId) =>
  mapItem(draft, itemId, (i) => ({ ...i, sets: [...i.sets, makeSet(i.mode, i.target, i.sets.at(-1), null)] }));

export function removeExercise(draft, itemId) {
  const items = draft.items.filter((i) => i.id !== itemId);
  return { ...draft, items, currentIndex: Math.max(0, Math.min(draft.currentIndex, items.length - 1)) };
}

export const goTo = (draft, index) => ({ ...draft, currentIndex: Math.max(0, Math.min(index, draft.items.length - 1)) });
export const currentItem = (draft) => draft.items[draft.currentIndex] ?? null;
export const currentSet = (item) => item?.sets.find((s) => !s.done) ?? null;

/** Prochain exercice qui a encore des séries à faire, ou -1. */
export function nextUnfinished(draft) {
  const pending = (item) => item.sets.some((s) => !s.done);
  const after = draft.items.findIndex((item, i) => i > draft.currentIndex && pending(item));
  return after >= 0 ? after : draft.items.findIndex((item, i) => i !== draft.currentIndex && pending(item));
}

export function progress(draft) {
  const sets = draft.items.flatMap((i) => i.sets);
  const done = sets.filter((s) => s.done).length;
  return { done, total: sets.length, ratio: sets.length ? done / sets.length : 0 };
}

/** Ce qui entre dans l’historique : seulement les séries validées. null si rien n’a été fait. */
export function toSession(draft, finishedAt = new Date().toISOString()) {
  const items = draft.items.map((i) => ({ ...i, sets: i.sets.filter((s) => s.done) })).filter((i) => i.sets.length);
  if (!items.length) return null;
  const { currentIndex, rest, started, lastDone, ...session } = draft;
  return { ...session, id: newId(), finishedAt, items };
}
