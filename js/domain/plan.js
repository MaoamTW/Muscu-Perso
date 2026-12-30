/**
 * plan.js : objectif vers programme, durée d'une séance, semaine en cours et échauffement.
 * Règles reprises de Forge (durationAdapter, weekPlan, warmupGenerator). Logique pure, testée.
 */
import { infoOf, toItem } from "../data/catalog.js";
import { OBJECTIVE_GROUPS } from "../data/library/objectives.js";
import { PROGRAM_TEMPLATES } from "../data/library/programTemplates.js";
import { BODY_EXERCISES } from "../data/library/bodyExercises.js";
import { ZONES } from "../data/library/bodyZones.js";
import { startOfWeek } from "../core/format.js";
import { createProgram, newId } from "../data/schema.js";
import { nextDay, regular } from "./stats.js";

/* ---------- Objectifs ---------- */

export const findObjective = (id) => OBJECTIVE_GROUPS.flatMap((g) => g.items).find((item) => item.id === id) ?? null;
export const programIdOf = (objectiveId) => `objectif-${objectiveId}`;

/** Remplace les raccourcis des modèles par une phrase lisible. */
const readable = (text) => String(text ?? "").replace(/ — /g, ", ").replace(/ → /g, ", ").replace(/ & /g, " et ");

/** Le programme complet d'un objectif, prêt à enregistrer. Les identifiants sont fixes : Mao et Jade partagent le même. */
export function programFor(objectiveId) {
  const rule = PROGRAM_TEMPLATES[objectiveId];
  const id = programIdOf(objectiveId);
  return {
    ...createProgram(findObjective(objectiveId).label),
    id,
    objectiveId,
    description: readable(rule.description),
    note: readable(rule.note),
    perWeek: Number(rule.frequencyLabel.match(/\d+/)[0]),
    days: rule.days.map((day, d) => ({
      id: `${id}-${d}`, name: readable(day.name), items: day.exercises.map((ex, i) => ({ id: `${id}-${d}-${i}`, ...toItem(ex) })),
    })),
  };
}

/** Séance type d'un muscle : les 4 premiers exercices. equipment : "gear" ou "body". */
export function zoneDay(zoneId, equipment) {
  const { label } = ZONES[zoneId];
  return {
    id: `corps-${zoneId}-${equipment}`,
    name: equipment === "gear" ? label : `${label}, poids du corps`,
    items: BODY_EXERCISES[zoneId][equipment].slice(0, 4).map((ex) => ({ id: newId(), ...toItem(ex) })),
  };
}

/* ---------- Durée ---------- */

const SET_SEC = 40; // une série en répétitions
const MOVE_SEC = 45; // passer d'un exercice à l'autre
const MIN_REST_RATIO = 0.4;
const MIN_REST_SEC = 20;
const MIN_SETS = 2;
export const DURATIONS = [30, 45, 60, 90];

const isTime = (item, modes) => (modes?.get(item.exerciseId) ?? infoOf(item.exerciseId)?.mode) === "time";
const itemSeconds = (item, modes) =>
  item.sets * (isTime(item, modes) ? item.repsMax : SET_SEC) + Math.max(0, item.sets - 1) * item.restSec;

/** modes : Map(exerciseId, mode) pour les exercices créés à la main. */
export const estimateSeconds = (items, modes) =>
  items.reduce((sum, item) => sum + itemSeconds(item, modes), 0) + Math.max(0, items.length - 1) * MOVE_SEC;

/**
 * Fait tenir une séance dans le temps disponible, du plus doux au plus radical :
 * repos plus courts, puis moins de séries, puis moins d'exercices.
 */
export function adaptItems(original, minutes, modes) {
  let items = original.map((item) => ({ ...item }));
  if (!minutes) return { items, adjustments: [] };
  const limit = minutes * 60;
  const total = () => estimateSeconds(items, modes);
  const inReps = (item) => !isTime(item, modes);

  if (total() > limit) {
    const rest = items.reduce((sum, i) => (inReps(i) ? sum + Math.max(0, i.sets - 1) * i.restSec : sum), 0);
    const ratio = rest ? Math.max(MIN_REST_RATIO, Math.min(1, (limit - (total() - rest)) / rest)) : 1;
    items = items.map((i) => (inReps(i) && i.restSec ? { ...i, restSec: Math.min(i.restSec, Math.max(MIN_REST_SEC, Math.round((i.restSec * ratio) / 5) * 5)) } : i));
  }
  while (total() > limit) {
    const most = Math.max(...items.filter((i) => inReps(i) && i.sets > MIN_SETS).map((i) => i.sets));
    if (!Number.isFinite(most)) break;
    const target = items.find((i) => inReps(i) && i.sets === most);
    items = items.map((i) => (i === target ? { ...i, sets: i.sets - 1 } : i));
  }
  while (total() > limit && items.length > 1) items = items.slice(0, -1);

  const dropped = original.length - items.length;
  return {
    items,
    adjustments: [
      items.some((i, n) => i.restSec < original[n].restSec) && "repos plus courts",
      items.some((i, n) => i.sets < original[n].sets) && "moins de séries",
      dropped > 0 && `${dropped} ${dropped > 1 ? "exercices retirés" : "exercice retiré"}`,
    ].filter(Boolean),
  };
}

/* ---------- La semaine du programme ---------- */

export const weeklyGoalOf = (profile, program) => profile.weeklyGoal || program?.perWeek || program?.days.length || 3;

/**
 * { slots: [{ day, status: "done" | "current" | "todo", session }], next, done, week }
 * next : rang de la séance en cours ou de la prochaine (-1 si la semaine est finie).
 */
export function buildWeek(program, goal, sessions, draft, now = new Date()) {
  const days = program.days.filter((d) => d.items.length);
  const monday = startOfWeek(now);
  const slots = regular(sessions)
    .filter((s) => s.programId === program.id && new Date(s.startedAt) >= monday && days.some((d) => d.id === s.dayId))
    .sort((a, b) => a.startedAt.localeCompare(b.startedAt))
    .map((session) => ({ day: days.find((d) => d.id === session.dayId), status: "done", session }));
  const done = slots.length;
  let index = days.findIndex((d) => d.id === nextDay(program, sessions)?.id);
  const current = draft?.programId === program.id ? days.findIndex((d) => d.id === draft.dayId) : -1;
  if (current >= 0) {
    slots.push({ day: days[current], status: "current" });
    index = (current + 1) % days.length;
  }
  while (days.length && slots.length < goal) {
    slots.push({ day: days[index], status: "todo" });
    index = (index + 1) % days.length;
  }
  const first = startOfWeek(program.createdAt);
  return { slots, next: slots.findIndex((s) => s.status !== "done"), done, week: Math.max(1, Math.round((monday - first) / 6048e5) + 1) };
}

/** Illustration d'une séance, choisie selon les muscles vraiment travaillés : images/zones/<nom>.webp */
export function dayFigure(items) {
  const zones = items.flatMap((item) => infoOf(item.exerciseId)?.zones ?? []);
  const share = (list) => zones.filter((z) => list.includes(z)).length / (zones.length || 1);
  const legs = share(["quadriceps", "ischios", "fessiers", "mollets"]);
  if (legs > 0.6) return "bas-du-corps";
  if (legs > 0.15 || !zones.length) return "full-body";
  if (share(["pectoraux", "epaules", "triceps"]) > 0.9) return "push";
  if (share(["dos", "trapezes", "lombaires", "biceps"]) > 0.8) return "pull";
  return "haut-du-corps";
}

/* ---------- Échauffement : 10 min de cardio léger, 5 min ciblées ---------- */

export function warmupFor(objectiveId, items) {
  const infos = items.map((item) => infoOf(item.exerciseId)).filter(Boolean);
  const upper = infos.some((i) => ["Pectoraux", "Dos", "Épaules", "Bras"].includes(i.muscle));
  const lower = infos.some((i) => ["Jambes", "Fessiers"].includes(i.muscle));
  const cardio = ["cardio", "endurance", "seche"].includes(objectiveId);
  const recovery = ["recuperation", "mobilite", "souplesse"].includes(objectiveId);
  const zone = lower && !upper ? "du bas du corps : hanches, chevilles, quadriceps" : upper && !lower ? "du haut du corps : épaules, dos, poignets" : "du haut et du bas du corps";
  const main = recovery ? null : infos.find((i) => i.mode !== "time");
  return [
    {
      seconds: 600,
      name: cardio ? "Vélo elliptique ou rameur, allure modérée" : recovery ? "Marche ou vélo très léger" : "Vélo elliptique ou corde à sauter, allure légère",
      examples: cardio ? ["velo-elliptique", "rameur"] : recovery ? [] : ["velo-elliptique"],
    },
    {
      seconds: 300,
      name: `Mobilité et étirements ${zone}`,
      note: main ? `Finis par quelques répétitions légères : ${main.name}, à la moitié de ta charge habituelle.` : "",
      examples: lower && !upper ? ["rotations-de-hanches", "mobilite-chevilles-genou-au-mur"] : upper && !lower ? ["rotations-d-epaules-au-baton", "chat-vache-dos"] : ["rotations-de-hanches", "rotations-d-epaules-au-baton"],
    },
  ];
}
