/** format.js : nombres, dates et textes en français. */

const DASH = "–";

/** "62,5" ou "62.5" donne 62.5 ; un texte vide ou faux donne null. */
export function parseDecimal(value) {
  const text = String(value ?? "").replace(/\s/g, "").replace(",", ".");
  if (!/^\d+(\.\d*)?$|^\.\d+$/.test(text)) return null;
  return Number(text);
}

export const formatNumber = (value) => Number(value).toLocaleString("fr-FR", { maximumFractionDigits: 2 });

/* Poids : toujours gardé en kg. Seul l’affichage suit le choix du profil. */
const LB_PER_KG = 2.2046226218;
let unit = "kg";
export const setUnit = (next) => (unit = next === "lb" ? "lb" : "kg");
export const weightUnit = () => unit;
const decimals = (value, count) => Math.round(value * 10 ** count) / 10 ** count;
export const toUnit = (kg) => (kg == null ? null : unit === "lb" ? decimals(kg * LB_PER_KG, 1) : kg);
export const fromUnit = (value) => (value == null ? null : unit === "lb" ? value / LB_PER_KG : value);
export const formatKg = (kg) => (kg == null ? DASH : `${formatNumber(toUnit(kg))} ${unit}`);
/** Gros poids : "800 kg", puis "1,2 t". */
export const formatVolume = (kg) => (unit === "kg" && kg >= 1000 ? `${decimals(kg / 1000, 1).toLocaleString("fr-FR")} t` : `${formatNumber(Math.round(toUnit(kg)))} ${unit}`);
/** Valeur d’une mesure de stats.js, avec son unité. */
export const formatMeasure = (value, measure) => (measure === "kg" ? formatKg(value) : `${formatNumber(value)} ${measure}`);

export const plural = (count, one, many = `${one}s`) => `${formatNumber(count)} ${count > 1 ? many : one}`;

/** 95 donne "1:35" : pour un minuteur. */
export function formatClock(seconds) {
  const total = Math.max(0, Math.round(seconds));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

/** 95 donne "1 min 35 s", 3900 donne "1 h 05" : pour une durée. */
export function formatDuration(seconds) {
  const total = Math.max(0, Math.round(seconds));
  if (total < 60) return `${total} s`;
  if (total < 3600) return `${Math.floor(total / 60)} min${total % 60 ? ` ${total % 60} s` : ""}`;
  return `${Math.floor(total / 3600)} h ${String(Math.floor((total % 3600) / 60)).padStart(2, "0")}`;
}

export const formatMinutes = (seconds) => (seconds < 3600 ? `${Math.max(1, Math.round(seconds / 60))} min` : formatDuration(seconds));

const dateFormat = (options) => (date) => new Date(date).toLocaleDateString("fr-FR", options);
export const formatDay = dateFormat({ weekday: "long", day: "numeric", month: "long" });
export const formatDate = dateFormat({ day: "numeric", month: "long", year: "numeric" });
export const formatDateShort = dateFormat({ day: "numeric", month: "short" });
export const formatDateCompact = dateFormat({ day: "numeric", month: "short", year: "numeric" });
export const formatMonth = dateFormat({ month: "long", year: "numeric" });
export const formatDateTime = (date) =>
  new Date(date).toLocaleString("fr-FR", { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" });

export const capitalize = (text) => text.charAt(0).toUpperCase() + text.slice(1);

/** Jour LOCAL sous la forme 2026-12-30 (jamais en UTC, sinon une séance du soir change de jour). */
export function dayKey(date = new Date()) {
  const d = new Date(date);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Lundi à minuit, heure locale. */
export function startOfWeek(date = new Date()) {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d;
}

/** Une série en clair, selon le type d’exercice : "60 kg × 10", "12 répétitions", "45 s". */
export function formatSet(set, mode) {
  if (mode === "time") return set.seconds == null ? DASH : formatDuration(set.seconds);
  if (mode === "bodyweight") {
    if (set.reps == null) return DASH;
    return set.weight ? `${set.reps} rép. + ${formatKg(set.weight)}` : `${set.reps} rép.`;
  }
  if (set.weight == null) return set.reps == null ? DASH : `${set.reps} rép.`;
  return `${formatKg(set.weight)} × ${set.reps ?? DASH}`;
}

/** Plusieurs séries : "60 kg × 10, 9, 8" quand le poids ne change pas. */
export function formatSets(sets, mode) {
  const sameWeight = mode === "weight" && sets.every((s) => s.weight != null && s.reps != null && s.weight === sets[0].weight);
  if (!sameWeight || !sets.length) return sets.map((s) => formatSet(s, mode)).join(", ");
  return `${formatKg(sets[0].weight)} × ${sets.map((s) => s.reps).join(", ")}`;
}

/** L’objectif d’un exercice : "4 séries de 8 à 10", "3 séries de 45 s", "20 min", "3 séries au maximum". */
export function formatTarget(target, mode) {
  const { sets, repsMin, repsMax } = target;
  if (mode === "time" && repsMin === repsMax) return sets === 1 ? formatDuration(repsMax) : `${plural(sets, "série")} de ${formatDuration(repsMax)}`;
  if (repsMax === 0) return `${plural(sets, "série")} au maximum`;
  const range = repsMin === repsMax ? `${repsMin}` : `${repsMin} à ${repsMax}`;
  return `${plural(sets, "série")} de ${range}${mode === "time" ? " s" : ""}`;
}
