/**
 * advice.js : la charge conseillée. Règles reprises de Forge.
 * Toutes les séries faciles : +5 %. Une série ratée : −10 %. Sinon la charge est conservée.
 * Jamais fait : estimation à partir du poids du corps et de l'objectif.
 */
import { infoOf } from "../data/catalog.js";
import { OBJECTIVE_WEIGHT_MULTIPLIERS } from "../data/library/exerciseWeightRatios.js";
import { performances } from "./stats.js";

const toHalf = (kg) => Math.round(kg * 2) / 2;

export function outcomeOf(sets) {
  const feelings = sets.map((s) => s.feeling).filter(Boolean);
  if (!feelings.length) return null;
  if (feelings.includes("failed")) return "failed";
  return feelings.every((f) => f === "easy") ? "easy" : "good";
}

export function nextWeight(kg, outcome) {
  if (!kg) return null;
  if (outcome === "easy") return toHalf(kg * 1.05);
  if (outcome === "failed") return toHalf(kg * 0.9);
  return kg;
}

export function startingWeight(exerciseId, bodyWeightKg, objectiveId) {
  const ratio = infoOf(exerciseId)?.ratio;
  if (!ratio || !bodyWeightKg) return null;
  return Math.max(2.5, Math.round((bodyWeightKg * ratio * (OBJECTIVE_WEIGHT_MULTIPLIERS[objectiveId] ?? 1)) / 2.5) * 2.5);
}

/**
 * Conseil avant un exercice : { weight, source: "history" | "last" | "initial", outcome } ou null.
 * Le même programme compte d'abord : 5 répétitions lourdes et 20 légères ne se comparent pas.
 */
export function adviceFor(sessions, exercise, { programId = null, objectiveId = null, bodyWeightKg = null } = {}) {
  if (exercise.mode === "time") return null;
  const same = programId ? performances(sessions.filter((s) => s.programId === programId), exercise.id).at(-1) : null;
  const last = same ?? performances(sessions, exercise.id).at(-1);
  if (last) {
    const weights = last.sets.map((s) => s.weight).filter((w) => w > 0);
    if (!weights.length) return null;
    const outcome = outcomeOf(last.sets);
    if (!same || !outcome) return { weight: last.sets[0].weight || weights[0], source: "last", outcome: null };
    return { weight: nextWeight(toHalf(weights.reduce((a, b) => a + b, 0) / weights.length), outcome), source: "history", outcome };
  }
  const weight = exercise.mode === "weight" ? startingWeight(exercise.id, bodyWeightKg, objectiveId) : null;
  return weight ? { weight, source: "initial", outcome: null } : null;
}
