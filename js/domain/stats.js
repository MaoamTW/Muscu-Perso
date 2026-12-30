/**
 * stats.js : tout ce qui se calcule depuis les séances. Rien n’est stocké.
 * Les fonctions reçoivent les séances D’UN SEUL profil, de la plus récente à la plus ancienne.
 */
import { startOfWeek, dayKey } from "../core/format.js";

/** 1RM estimée (formule d’Epley), fiable seulement jusqu’à 12 répétitions. */
export function oneRepMax({ weight, reps }) {
  if (!weight || !reps || reps > 12) return null;
  return reps === 1 ? weight : Math.round(weight * (1 + reps / 30) * 10) / 10;
}

const best = (values) => values.reduce((max, v) => (v != null && (max === null || v > max) ? v : max), null);
const sum = (values) => values.reduce((total, v) => total + (v ?? 0), 0);
/** Une série ratée reste dans l’historique, mais ne compte ni dans les records ni dans les totaux. */
export const successful = (sets) => sets.filter((s) => s.done !== false && s.feeling !== "failed");
/** Vraies séances : sans les exercices notés à part, hors programme. */
export const regular = (sessions) => sessions.filter((s) => !s.extra);

const setVolume = (set) => (set.weight ?? 0) * (set.reps ?? 0);

/** Chaque mesure ignore les séries ratées. */
const measured = (list) => list.map((metric) => ({ ...metric, of: (sets) => metric.of(successful(sets)) }));

/** Ce qu’on suit pour chaque type d’exercice. La première mesure est la principale. */
export const METRICS = {
  weight: measured([
    { id: "max", label: "Charge max", unit: "kg", of: (sets) => best(sets.map((s) => (s.reps ? s.weight : null))) },
    { id: "rm", label: "1RM estimée", unit: "kg", of: (sets) => best(sets.map(oneRepMax)) },
    { id: "volume", label: "Volume", unit: "kg", of: (sets) => sum(sets.map(setVolume)) },
  ]),
  bodyweight: measured([
    { id: "reps", label: "Meilleure série", unit: "rép.", of: (sets) => best(sets.map((s) => s.reps)) },
    { id: "total", label: "Total", unit: "rép.", of: (sets) => sum(sets.map((s) => s.reps)) },
  ]),
  time: measured([
    { id: "longest", label: "Plus long", unit: "s", of: (sets) => best(sets.map((s) => s.seconds)) },
    { id: "total", label: "Temps total", unit: "s", of: (sets) => sum(sets.map((s) => s.seconds)) },
  ]),
};

/** Toutes les fois où un exercice a été fait, de la plus ancienne à la plus récente. */
export function performances(sessions, exerciseId) {
  return sessions
    .map((session) => {
      const items = session.items.filter((item) => item.exerciseId === exerciseId);
      return { sessionId: session.id, date: session.startedAt, dayName: session.dayName, mode: items[0]?.mode, sets: items.flatMap((i) => i.sets) };
    })
    .filter((performance) => performance.sets.length)
    .sort((a, b) => a.date.localeCompare(b.date));
}

export const lastSets = (sessions, exerciseId) => performances(sessions, exerciseId).at(-1)?.sets ?? [];

/** Exercices déjà faits, le plus récent d’abord. */
export function practicedExercises(sessions) {
  const seen = new Map();
  for (const session of sessions) {
    for (const { exerciseId, name, muscle, mode } of session.items) {
      if (!seen.has(exerciseId)) seen.set(exerciseId, { id: exerciseId, name, muscle, mode });
    }
  }
  return [...seen.values()];
}

/** { exerciceId: { mesure: { value, date, sessionId } } } */
export function recordsFor(sessions) {
  const records = {};
  for (const session of [...sessions].sort((a, b) => a.startedAt.localeCompare(b.startedAt))) {
    for (const item of session.items) {
      const own = (records[item.exerciseId] ??= {});
      for (const metric of METRICS[item.mode]) {
        const value = metric.of(item.sets);
        if (value && value > (own[metric.id]?.value ?? 0)) own[metric.id] = { value, date: session.startedAt, sessionId: session.id };
      }
    }
  }
  return records;
}

/** Records battus par une séance (mesure principale). La toute première fois n’est pas un record. */
export function newRecords(session, sessions) {
  const before = recordsFor(sessions.filter((s) => s.id !== session.id && s.startedAt < session.startedAt));
  const beaten = new Map();
  for (const item of session.items) {
    const metric = METRICS[item.mode][0];
    const value = metric.of(item.sets.filter((s) => s.done));
    const previous = before[item.exerciseId]?.[metric.id]?.value;
    if (previous && value > previous) beaten.set(item.exerciseId, { exerciseId: item.exerciseId, name: item.name, value, previous, unit: metric.unit });
  }
  return [...beaten.values()];
}

export function sessionTotals(session) {
  const sets = session.items.flatMap((item) => item.sets.filter((s) => s.done));
  const end = session.finishedAt ? Date.parse(session.finishedAt) : Date.now();
  return {
    sets: sets.length,
    volume: sum(successful(sets).map(setVolume)),
    seconds: session.extra ? 0 : Math.max(0, (end - Date.parse(session.startedAt) - (session.pausedMs ?? 0)) / 1000), // hors programme : durée inconnue
  };
}

/** Nombre de séances par semaine, la semaine actuelle en dernier. */
export function weeklyCounts(sessions, weeks, now = new Date()) {
  const result = Array.from({ length: weeks }, (_, i) => {
    const start = startOfWeek(now);
    start.setDate(start.getDate() - (weeks - 1 - i) * 7);
    return { start, count: 0 };
  });
  const byKey = new Map(result.map((week) => [dayKey(week.start), week]));
  for (const session of sessions) {
    const week = byKey.get(dayKey(startOfWeek(session.startedAt)));
    if (week) week.count += 1;
  }
  return result;
}

/** Avant / maintenant, pour les derniers exercices faits au moins deux fois. */
export function recentProgress(sessions, limit = 3) {
  const result = [];
  for (const exercise of practicedExercises(sessions)) {
    const history = performances(sessions, exercise.id);
    if (history.length < 2) continue;
    const metric = METRICS[exercise.mode][0];
    result.push({ ...exercise, unit: metric.unit, before: metric.of(history.at(-2).sets), now: metric.of(history.at(-1).sets) });
    if (result.length === limit) break;
  }
  return result;
}

/** Séance suivante du programme : celle qui vient après la dernière faite. */
export function nextDay(program, sessions) {
  const days = (program?.days ?? []).filter((day) => day.items.length);
  if (!days.length) return null;
  const last = sessions.find((s) => s.programId === program.id && days.some((d) => d.id === s.dayId));
  return days[(days.findIndex((d) => d.id === last?.dayId) + 1) % days.length];
}
