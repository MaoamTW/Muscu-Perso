/**
 * motivation.js : ce qui donne envie d'y retourner. Semaines d'affilée, muscles travaillés, paliers, charges qui montent.
 * Repris de Forge (progressEngine). Tout est recalculé depuis les vraies séances d'un seul profil.
 */
import { infoOf } from "../data/catalog.js";
import { ZONES } from "../data/library/bodyZones.js";
import { dayKey, startOfWeek } from "../core/format.js";
import { performances, practicedExercises, regular, sessionTotals, successful } from "./stats.js";

/** Semaines d'affilée avec une séance. La semaine en cours ne casse rien tant qu'elle n'est pas finie. */
export function weekStreak(sessions, now = new Date()) {
  const weeks = new Set(sessions.map((s) => dayKey(startOfWeek(s.startedAt))));
  const week = startOfWeek(now);
  const back = () => week.setDate(week.getDate() - 7);
  if (!weeks.has(dayKey(week))) back();
  let streak = 0;
  for (; weeks.has(dayKey(week)); back()) streak += 1;
  return streak;
}

const REGIONS = [
  ["les jambes", ["quadriceps", "ischios", "mollets"]],
  ["le dos", ["dos", "trapezes", "lombaires"]],
  ["les pectoraux", ["pectoraux"]],
  ["les abdos", ["abdominaux", "obliques"]],
  ["les épaules", ["epaules"]],
  ["les fessiers", ["fessiers"]],
  ["les bras", ["biceps", "triceps", "avantbras"]],
];

/** Séries par muscle sur les derniers jours : 1 pour le muscle principal, une demie pour les autres. */
export function musclesWorked(sessions, days, now = new Date()) {
  const since = new Date(now);
  since.setHours(0, 0, 0, 0);
  since.setDate(since.getDate() - days + 1);
  const byZone = Object.fromEntries(Object.keys(ZONES).map((id) => [id, 0]));
  for (const session of sessions.filter((s) => new Date(s.startedAt) >= since)) {
    for (const item of session.items) {
      const count = successful(item.sets).length;
      (infoOf(item.exerciseId)?.zones ?? []).forEach((zone, rank) => (byZone[zone] += count * (rank ? 0.5 : 1)));
    }
  }
  const max = Math.max(...Object.values(byZone));
  const top = Object.keys(byZone).find((id) => max && byZone[id] === max);
  const total = ([, zones]) => zones.reduce((sum, id) => sum + byZone[id], 0);
  const least = REGIONS.reduce((a, b) => (total(b) < total(a) ? b : a));
  return {
    levels: Object.fromEntries(Object.entries(byZone).map(([id, sets]) => [id, max ? sets / max : 0])),
    top: top ? { label: ZONES[top].label, sets: Math.round(max) } : null,
    forgotten: { label: least[0], zone: least[1][0], never: total(least) === 0 },
  };
}

const SESSION_STEPS = [1, 5, 10, 25, 50, 100, 200, 365];
/** Repères approximatifs, pour se représenter le poids total soulevé. */
const WEIGHT_STEPS = [
  [500, "un piano à queue"], [1000, "une petite voiture"], [2000, "un gros SUV"], [6000, "un éléphant"],
  [12000, "un bus"], [40000, "un camion chargé"], [120000, "une baleine bleue"], [400000, "un avion géant"],
];

function step(steps, value) {
  const reached = steps.filter((s) => value >= s).length;
  const next = steps[reached] ?? null;
  const from = steps[reached - 1] ?? 0;
  return { value, reached, next, ratio: next ? (value - from) / (next - from) : 1 };
}

export function milestones(sessions) {
  const weight = step(WEIGHT_STEPS.map(([kg]) => kg), sessions.reduce((sum, s) => sum + sessionTotals(s).volume, 0));
  return {
    sessions: { ...step(SESSION_STEPS, regular(sessions).length), steps: SESSION_STEPS },
    weight: { ...weight, nextLabel: WEIGHT_STEPS[weight.reached]?.[1] ?? "", reachedLabel: WEIGHT_STEPS[weight.reached - 1]?.[1] ?? "" },
  };
}

/** Meilleure charge de chaque séance, par exercice : [{ id, name, points, first, best, gain }]. */
export function loadHistory(sessions) {
  return practicedExercises(sessions).map(({ id, name }) => {
    const points = performances(sessions, id)
      .map((p) => ({ date: p.date, weight: Math.max(0, ...successful(p.sets).filter((s) => s.reps).map((s) => s.weight ?? 0)) }))
      .filter((p) => p.weight > 0);
    if (!points.length) return null;
    const best = Math.max(...points.map((p) => p.weight));
    return { id, name, points, first: points[0].weight, best, gain: best - points[0].weight };
  }).filter(Boolean);
}

/** Dernière charge qui a dépassé toutes les précédentes, ou null. */
export function lastRecord(history) {
  let last = null;
  for (const { id, name, points } of history) {
    let best = points[0].weight;
    for (const point of points.slice(1)) {
      if (point.weight <= best) continue;
      best = point.weight;
      if (!last || point.date > last.date) last = { id, name, ...point };
    }
  }
  return last;
}

/** Poids soulevé (ou séries, si aucune charge) des 8 dernières semaines ou des 6 derniers mois. */
export function activity(sessions, period, useSets, now = new Date()) {
  const weekly = period === "week";
  const keyOf = (date) => dayKey(weekly ? startOfWeek(date) : new Date(new Date(date).getFullYear(), new Date(date).getMonth(), 1));
  const totals = new Map();
  for (const s of sessions) {
    const { sets, volume } = sessionTotals(s);
    totals.set(keyOf(s.startedAt), (totals.get(keyOf(s.startedAt)) ?? 0) + (useSets ? sets : volume));
  }
  return Array.from({ length: weekly ? 8 : 6 }, (_, i) => {
    const start = weekly ? startOfWeek(now) : new Date(now.getFullYear(), now.getMonth() - 5 + i, 1);
    if (weekly) start.setDate(start.getDate() - (7 - i) * 7);
    return { start, value: totals.get(dayKey(start)) ?? 0 };
  });
}

/** Exercices faits le plus souvent. */
export function favourites(sessions, limit = 6) {
  const counts = new Map();
  for (const session of sessions) {
    for (const id of new Set(session.items.filter((i) => successful(i.sets).length).map((i) => i.exerciseId))) counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  const names = new Map(practicedExercises(sessions).map((e) => [e.id, e.name]));
  return [...counts].map(([id, count]) => ({ id, name: names.get(id), count })).sort((a, b) => b.count - a.count).slice(0, limit);
}
