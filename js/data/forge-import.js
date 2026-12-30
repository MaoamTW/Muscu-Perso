/**
 * forge-import.js : relit une sauvegarde de Forge, l’ancienne app, pour un seul profil.
 * Les identifiants viennent du fichier : importer deux fois ne crée pas de doublon.
 */
import { MUSCLES, createExercise } from "./schema.js";
import { idOf, infoOf } from "./catalog.js";
import { findObjective, programFor, programIdOf } from "../domain/plan.js";

const isObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
const validDate = (value) => typeof value === "string" && !Number.isNaN(Date.parse(value));

/** Vérifie le format Forge avant de commencer la conversion. */
export function parseForge(text) {
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error("Ce fichier n’est pas une sauvegarde Forge.");
  }
  if (isObject(data) && data.app === "muscu-perso") {
    throw new Error("Ce fichier n’est pas une sauvegarde Forge.");
  }
  try {
    validateForge(data);
  } catch {
    throw new Error("Cette sauvegarde Forge est abîmée.");
  }
  return data;
}

function validateForge(data) {
  if (!isObject(data) || (!Array.isArray(data.sessions) && !Array.isArray(data.profile))) throw new Error();
  for (const store of ["profile", "exercises", "sessions", "templates", "records", "suggestions"]) {
    if (data[store] === undefined) continue;
    if (!Array.isArray(data[store]) || data[store].some((row) => !isObject(row) || typeof row.id !== "string" || !row.id)) throw new Error();
  }
  for (const session of data.sessions ?? []) {
    const invalidExercise = (exercise) => !isObject(exercise) || typeof exercise.name !== "string" ||
      (exercise.sets != null && (!Array.isArray(exercise.sets) || exercise.sets.some((set) => !isObject(set))));
    if (!validDate(session.startedAt) || !Array.isArray(session.exercises) || session.exercises.some(invalidExercise)) throw new Error();
  }
  if ((data.exercises ?? []).some((exercise) => typeof exercise.name !== "string" || typeof exercise.muscleGroup !== "string")) throw new Error();
  if ((data.templates ?? []).some((template) => !Array.isArray(template.days) || template.days.some((day) => !isObject(day) || !Array.isArray(day.exercises)))) throw new Error();
}

const normalized = (name) => String(name ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("fr").trim();
const slugOf = (name) => normalized(name).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "exercice";
const stableId = (value) => String(value ?? "").replace(/[^a-zA-Z0-9_-]+/g, "-");
const numberOrNull = (value) => value === "" || value == null || !Number.isFinite(Number(value)) ? null : Math.max(0, Number(value));
const integerOrZero = (value) => Math.max(0, Math.floor(numberOrNull(value) ?? 0));
const readableDay = (value) => String(value ?? "").replace(/ — /g, ", ").replace(/ → /g, ", ").replace(/ & /g, " et ");

function targetBounds(label) {
  const text = String(label ?? "");
  if (/max/i.test(text)) return [0, 0];
  const numbers = text.match(/\d+(?:[.,]\d+)?/g)?.map((part) => Number(part.replace(",", "."))) ?? [];
  return numbers.length ? [Math.floor(numbers[0]), Math.floor(numbers.at(-1))] : [0, 0];
}

function libraryExercise(library, name) {
  return library.find((exercise) => normalized(exercise.name) === normalized(name)) ?? null;
}

function exerciseDefinition(name, forgeExercise, sessionExercises, library) {
  const found = libraryExercise(library, name);
  if (found) return { id: found.id, name: found.name, muscle: found.muscle, mode: found.mode, added: false, custom: false };
  const catalogId = idOf(name);
  const info = infoOf(catalogId);
  if (info) return { id: info.id, name: info.name, muscle: info.muscle, mode: info.mode, added: false, custom: false };

  const source = forgeExercise ?? {};
  const muscle = source.muscleGroup === "Souplesse" ? "Mobilité" : MUSCLES.includes(source.muscleGroup) ? source.muscleGroup :
    sessionExercises.some((exercise) => exercise.name === name && exercise.type === "duration") ? "Cardio" : "Mobilité";
  const type = sessionExercises.find((exercise) => exercise.name === name)?.type;
  const hasLoad = sessionExercises.some((exercise) => exercise.name === name && (exercise.sets ?? []).some((set) => Number(set.weight) > 0));
  const mode = source.isCustom ? "weight" : type === "duration" || type === "hold" ? "time" : hasLoad ? "weight" : "bodyweight";
  return { id: `forge-${slugOf(name)}`, name, muscle, mode, added: true, custom: Boolean(source.isCustom) };
}

function makeSession(forgeSession, profileId, definitions, objective) {
  const startedAt = forgeSession.startedAt;
  const duration = integerOrZero(forgeSession.durationSeconds);
  const finishedAt = validDate(forgeSession.finishedAt) ? forgeSession.finishedAt : new Date(Date.parse(startedAt) + duration * 1000).toISOString();
  let program = null;
  let dayId = null;
  if (objective && !String(forgeSession.objectiveId ?? "").startsWith("zone-")) {
    program = programFor(forgeSession.objectiveId);
    const wanted = readableDay(forgeSession.dayName);
    dayId = program.days.find((day) => day.name === wanted)?.id ?? null;
  }
  const items = [];
  (forgeSession.exercises ?? []).forEach((exercise, exerciseIndex) => {
    const def = definitions.get(exercise.name);
    if (!def) return;
    const sourceSets = exercise.sets ?? (exercise.validated === true ? [{ index: 0, targetLabel: exercise.durationMinutes ? `${exercise.durationMinutes} min` : "0", validated: true }] : []);
    const sets = sourceSets.map((set, setIndex) => {
      if (set.status == null && set.validated !== true) return null;
      const bounds = targetBounds(set.targetLabel);
      const reps = numberOrNull(set.reps) ?? (set.reps === undefined ? bounds[0] || null : null);
      const seconds = def.mode === "time" ? (exercise.type === "duration" ? integerOrZero(exercise.durationMinutes) * 60 : bounds[0]) : null;
      return {
        id: `forge-${stableId(forgeSession.id)}-set-${exerciseIndex}-${setIndex}`,
        weight: def.mode === "time" ? null : numberOrNull(set.weight),
        reps: def.mode === "time" ? null : reps,
        seconds,
        done: true,
        feeling: { easy: "easy", hard: "good", failed: "failed" }[set.status] ?? "good",
      };
    }).filter(Boolean);
    if (!sets.length) return;
    const minutes = integerOrZero(exercise.durationMinutes) * 60;
    const bounds = exercise.type === "duration" ? [minutes, minutes] : targetBounds(exercise.sets?.[0]?.targetLabel);
    const target = {
      sets: integerOrZero(sourceSets.length),
      repsMin: integerOrZero(bounds[0]),
      repsMax: integerOrZero(bounds[1]),
      restSec: integerOrZero(exercise.restSeconds),
    };
    items.push({
      id: `forge-${stableId(forgeSession.id)}-item-${exerciseIndex}`,
      exerciseId: def.id,
      name: def.name,
      muscle: def.muscle,
      mode: def.mode,
      added: false,
      target,
      sets,
    });
  });
  if (!items.length) return null;
  return {
    id: `forge-${forgeSession.id}`,
    profileId,
    createdAt: finishedAt,
    updatedAt: finishedAt,
    startedAt,
    finishedAt,
    programId: program?.id ?? null,
    programName: program?.name ?? null,
    dayId,
    dayName: forgeSession.dayName ?? "Séance",
    note: "",
    extra: false,
    pausedMs: integerOrZero(forgeSession.pausedMs),
    items,
  };
}

/** Convertit un export Forge en données d’un seul profil de l’application. */
export function forgeToData(forge, profile, library = []) {
  const forgeProfile = forge.profile?.[0] ?? {};
  const exercisesByName = new Map((forge.exercises ?? []).map((exercise) => [exercise.name, exercise]));
  const names = new Set((forge.exercises ?? []).map((exercise) => exercise.name));
  for (const session of forge.sessions ?? []) for (const exercise of session.exercises ?? []) names.add(exercise.name);
  const done = (forge.sessions ?? []).flatMap((session) => session.exercises ?? []);
  const definitions = new Map([...names].map((name) => [name, exerciseDefinition(name, exercisesByName.get(name), done, library)]));

  // Les répétitions ne peuvent pas être enregistrées dans un mouvement chronométré.
  for (const session of forge.sessions ?? []) for (const exercise of session.exercises ?? []) {
    const def = definitions.get(exercise.name);
    if (def?.mode === "time" && exercise.type === "reps") {
      const name = `${exercise.name} (répétitions)`;
      if (!definitions.has(name)) definitions.set(name, { id: `forge-${slugOf(name)}`, name, muscle: def.muscle, mode: (exercise.sets ?? []).some((set) => Number(set.weight) > 0) ? "weight" : "bodyweight", added: true, custom: false });
    }
  }
  const additions = [...definitions.values()].filter((definition) => definition.added);
  const timestamp = validDate(forge.exportedAt) ? forge.exportedAt : "1970-01-01T00:00:00.000Z";
  const exerciseRecords = additions.map((definition) => ({
    ...createExercise({ id: definition.id, name: definition.name, muscle: definition.muscle, mode: definition.mode }),
    createdAt: timestamp,
    updatedAt: timestamp,
  }));
  const objective = findObjective(forgeProfile.objective);
  const sessions = (forge.sessions ?? []).map((session) => {
    const defs = new Map();
    for (const exercise of session.exercises ?? []) {
      const base = definitions.get(exercise.name);
      const resolvedName = base?.mode === "time" && exercise.type === "reps" ? `${exercise.name} (répétitions)` : exercise.name;
      defs.set(exercise.name, definitions.get(resolvedName) ?? base);
    }
    return makeSession(session, profile.id, defs, findObjective(session.objectiveId));
  }).filter(Boolean);
  const incomingProfile = {
    ...profile,
    ...(profile.bodyWeightKg == null && numberOrNull(forgeProfile.bodyWeightKg) != null ? { bodyWeightKg: numberOrNull(forgeProfile.bodyWeightKg) } : {}),
    ...(profile.bodyModel == null && ["male", "female"].includes(forgeProfile.bodyModel) ? { bodyModel: forgeProfile.bodyModel } : {}),
    ...(profile.activeProgramId == null && objective ? { activeProgramId: programIdOf(objective.id) } : {}),
    ...(forgeProfile.unit === "kg" || forgeProfile.unit === "lb" ? { unit: forgeProfile.unit } : {}),
  };
  const programs = objective ? [{ ...programFor(objective.id), createdAt: timestamp, updatedAt: timestamp }] : [];
  return { profile: incomingProfile, exercises: exerciseRecords, programs, sessions };
}

/** Résumé compact du contenu converti. */
export function summarizeForge(data) {
  const dates = data.sessions.map((session) => session.startedAt).sort();
  return { sessions: data.sessions.length, exercises: data.exercises.length, from: dates[0] ?? null, to: dates.at(-1) ?? null };
}
