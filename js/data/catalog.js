/**
 * catalog.js : tout ce qu'on sait des 128 exercices repris de Forge, rangé par identifiant.
 * L'identifiant est aussi le nom du dessin (images/exercices/<id>.webp) : renommer un exercice garde ses images.
 */
import { BODY_EXERCISES } from "./library/bodyExercises.js";
import { ZONES } from "./library/bodyZones.js";
import { DRAWINGS } from "./library/drawings.js";
import { getEquipmentInfo } from "./library/equipment.js";
import { EXERCISE_TIPS } from "./library/exerciseTips.js";
import { EXERCISE_WEIGHT_RATIOS } from "./library/exerciseWeightRatios.js";
import { EXERCISE_MUSCLES, MUSCLES_SHEET } from "./library/muscles.js";
import { PROGRAM_TEMPLATES } from "./library/programTemplates.js";

export const idOf = (name) => DRAWINGS[name]?.id ?? null;

const zoneLists = Object.values(BODY_EXERCISES).flatMap((zone) => Object.values(zone));
const planned = [...zoneLists.flat(), ...Object.values(PROGRAM_TEMPLATES).flatMap((p) => p.days.flatMap((d) => d.exercises))];
const timed = new Set(planned.filter((ex) => ex.holdSeconds != null || ex.durationMinutes != null).map((ex) => ex.name));
const tips = new Map(zoneLists.flat().filter((ex) => ex.tip).map((ex) => [ex.name, ex.tip]));

function modeOf(name, { equipment, muscleGroup }) {
  if (timed.has(name) || muscleGroup === "Cardio") return "time";
  if (name === "Relevé de genoux à la chaise") return "bodyweight"; // un appareil, mais sans charge à régler
  return ["bodyweight", "pull-up-bar", "mobility"].includes(equipment) ? "bodyweight" : "weight";
}

const sheetOrder = Object.keys(EXERCISE_MUSCLES);

export const CATALOG = new Map(Object.entries(DRAWINGS).map(([name, drawing]) => {
  const info = getEquipmentInfo(name);
  const rank = sheetOrder.indexOf(name);
  return [drawing.id, {
    id: drawing.id,
    name,
    muscle: info.muscleGroup === "Souplesse" ? "Mobilité" : info.muscleGroup,
    mode: modeOf(name, info),
    equipment: info.equipment,
    alternatives: info.alternatives.map(idOf).filter(Boolean),
    zones: EXERCISE_MUSCLES[name] ?? [],
    tip: tips.get(name) ?? EXERCISE_TIPS[name] ?? "Garde un mouvement contrôlé et arrête si tu ressens une douleur.",
    ratio: EXERCISE_WEIGHT_RATIOS[name] ?? 0,
    drawing,
    /** Position de l'illustration dans images/muscles.webp, en pourcentage. */
    art: { x: ((rank % MUSCLES_SHEET.cols) * 100) / (MUSCLES_SHEET.cols - 1), y: (Math.floor(rank / MUSCLES_SHEET.cols) * 100) / (MUSCLES_SHEET.rows - 1) },
  }];
}));

export const infoOf = (exerciseId) => CATALOG.get(exerciseId) ?? null;
export const musclesLabel = (exerciseId) => (infoOf(exerciseId)?.zones ?? []).map((zone) => ZONES[zone].label).join(", ");

/**
 * Un exercice écrit à la façon de Forge ("8-10", "16 par jambe", "max", 45 s, 20 min) devient une ligne de programme.
 * 0 répétition = autant que possible.
 */
export function toItem(ex) {
  const info = infoOf(idOf(ex.name));
  const base = { exerciseId: info.id, sets: ex.sets ?? 1, restSec: ex.restSeconds ?? (ex.holdSeconds ? 15 : 0), note: ex.note ?? "" };
  const seconds = ex.durationMinutes ? ex.durationMinutes * 60 : ex.holdSeconds;
  if (seconds) return { ...base, repsMin: seconds, repsMax: seconds };
  const numbers = (String(ex.reps).match(/\d+/g) ?? ["0"]).map(Number);
  const side = String(ex.reps).match(/par (jambe|côté|bras)/)?.[0] ?? "";
  return { ...base, repsMin: numbers[0], repsMax: numbers.at(-1), note: [base.note, side && side[0].toUpperCase() + side.slice(1)].filter(Boolean).join(", ") };
}
