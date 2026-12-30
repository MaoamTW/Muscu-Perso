/**
 * backup.js : le format du fichier de sauvegarde (fabrication, contrôle, migrations, fusion).
 * Aucun accès à l’écran ni à la base : tout est testable avec `npm test`.
 */
import { DATA_STORES, DATA_VERSION, MODES, PROFILE_IDS } from "./schema.js";
import { upgradeToV2 } from "./seed.js";
import { recordsFor } from "../domain/stats.js";

export const APP_VERSION = "2.0.0";
export const BACKUP_FORMAT_VERSION = DATA_VERSION;

/**
 * Pour faire évoluer le format : augmenter BACKUP_FORMAT_VERSION et ajouter ici
 * `n: (data) => data` qui transforme les données de la version n vers n + 1.
 * Ne jamais supprimer une étape : une vieille sauvegarde doit toujours pouvoir être relue.
 */
export const MIGRATIONS = { 1: upgradeToV2 };

/** Somme de contrôle : détecte un fichier abîmé ou coupé. */
export function crc32(text) {
  let crc = 0xffffffff;
  for (const byte of new TextEncoder().encode(text)) {
    crc ^= byte;
    for (let i = 0; i < 8; i += 1) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  return ((crc ^ 0xffffffff) >>> 0).toString(16).padStart(8, "0");
}

export function buildBackup(source, exportedAt = new Date().toISOString()) {
  const data = Object.fromEntries(DATA_STORES.map((store) => [store, source[store] ?? []]));
  const records = {};
  for (const profile of data.profiles) {
    records[profile.id] = recordsFor(data.sessions.filter((s) => s.profileId === profile.id));
  }
  const full = { ...data, records };
  return {
    app: "muscu-perso",
    formatVersion: BACKUP_FORMAT_VERSION,
    appVersion: APP_VERSION,
    exportedAt,
    counts: Object.fromEntries(DATA_STORES.map((store) => [store, data[store].length])),
    checksum: crc32(JSON.stringify(full)),
    data: full,
  };
}

/* ---------- Contrôle : rien n’est écrit tant que tout n’est pas bon ---------- */

const isObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const isText = (v) => typeof v === "string";
const isId = (v) => isText(v) && v !== "";
const isDate = (v) => isText(v) && !Number.isNaN(Date.parse(v));
const isBool = (v) => typeof v === "boolean";
const isCount = (v) => Number.isFinite(v) && v >= 0;
const orNull = (test) => (v) => v === null || test(v);
const listOf = (test) => (v) => Array.isArray(v) && v.every(test);
const isMode = (v) => Object.hasOwn(MODES, v);
/** shape({ champ: test }) : tous les champs doivent être présents et corrects. */
const shape = (fields) => (v) => isObject(v) && Object.entries(fields).every(([key, test]) => test(v[key]));

const base = { id: isId, createdAt: isDate, updatedAt: isDate };
const maybe = (test) => (v) => v === undefined || test(v);
const isFeeling = (v) => ["easy", "good", "failed"].includes(v);
const isTarget = shape({ sets: isCount, repsMin: isCount, repsMax: isCount, restSec: isCount });
const isSet = (done) => shape({ id: isId, weight: orNull(isCount), reps: orNull(isCount), seconds: orNull(isCount), done, feeling: maybe(orNull(isFeeling)) });
const workout = (done) => ({
  ...base, profileId: isId, startedAt: isDate, programId: orNull(isId), programName: orNull(isText), dayId: orNull(isId), dayName: isText, note: isText, extra: maybe(isBool), pausedMs: maybe(isCount),
  items: listOf(shape({
    id: isId, exerciseId: isId, name: isText, muscle: isText, mode: isMode, added: isBool, target: orNull(isTarget), sets: listOf(isSet(done)),
  })),
});

const CHECKS = {
  profiles: ["Un profil", shape({ ...base, name: isText, activeProgramId: orNull(isId), weeklyGoal: orNull(isCount), bodyWeightKg: orNull(isCount), unit: (v) => v === "kg" || v === "lb", bodyModel: orNull((v) => v === "male" || v === "female") })],
  exercises: ["Un exercice", shape({ ...base, name: isText, muscle: isText, mode: isMode, archived: isBool })],
  programs: ["Un programme", shape({
    ...base, name: isText, note: isText, archived: isBool, objectiveId: orNull(isId), description: isText, perWeek: orNull(isCount),
    days: listOf(shape({
      id: isId, name: isText,
      items: listOf((item) => shape({ id: isId, exerciseId: isId, note: isText })(item) && isTarget(item)),
    })),
  })],
  sessions: ["Une séance", shape({ ...workout((v) => v === true), finishedAt: isDate })],
  drafts: ["La séance en cours", shape({ ...workout(isBool), currentIndex: isCount, rest: orNull(shape({ endsAt: isCount, total: isCount })) })],
  settings: ["Un réglage", shape({
    ...base, currentProfileId: isId, restDefaultSec: isCount, weightStep: isCount, sound: isBool, lastExportAt: orNull(isDate), dataVersion: isCount,
  })],
};

function checkHeader(file) {
  if (!isObject(file)) throw new Error("Ce fichier n’est pas une sauvegarde Muscu perso.");
  if (file.app !== "muscu-perso") {
    if (Array.isArray(file.templates) && Array.isArray(file.sessions)) {
      throw new Error("Ce fichier vient de Forge, ton ancienne app. Choisis « Reprendre mes données de Forge » pour le lire.");
    }
    throw new Error("Ce fichier n’est pas une sauvegarde Muscu perso.");
  }
  if (!Number.isInteger(file.formatVersion) || file.formatVersion < 1 || !isDate(file.exportedAt) || !isObject(file.data)) {
    throw new Error("Cette sauvegarde est incomplète.");
  }
}

export function checkData(data) {
  for (const store of DATA_STORES) {
    if (!Array.isArray(data[store])) throw new Error("Il manque une partie des données dans ce fichier.");
    const [label, isValid] = CHECKS[store];
    const ids = new Set();
    for (const record of data[store]) {
      if (!isValid(record)) throw new Error(`${label} de ce fichier est abîmé.`.replace(/^(Une séance|La séance en cours)(.*)abîmé\.$/, "$1$2abîmée."));
      if (ids.has(record.id)) throw new Error(`${label} est en double dans ce fichier.`);
      ids.add(record.id);
    }
  }
  const people = new Set(data.profiles.map((p) => p.id));
  if (!PROFILE_IDS.every((id) => people.has(id))) throw new Error("Les profils de Mao et Jade ne sont pas dans ce fichier.");
  if (data.settings.length !== 1 || data.settings[0].id !== "app") throw new Error("Les réglages ne sont pas dans ce fichier.");
  for (const workoutRecord of [...data.sessions, ...data.drafts]) {
    if (!people.has(workoutRecord.profileId)) throw new Error("Une séance de ce fichier n’appartient à personne.");
  }
}

/** Fait passer les données d’une ancienne version à la version actuelle, une étape à la fois. */
export function migrate(data, from, { target = BACKUP_FORMAT_VERSION, steps = MIGRATIONS } = {}) {
  let next = data;
  for (let version = from; version < target; version += 1) {
    if (!steps[version]) throw new Error("Cette ancienne sauvegarde ne peut plus être lue.");
    next = steps[version](structuredClone(next));
  }
  return next;
}

/** Contrôle complet d’un fichier déjà lu. Renvoie { exportedAt, data } prêt à être importé. */
export function openBackup(file, options = {}) {
  checkHeader(file);
  if (file.formatVersion > (options.target ?? BACKUP_FORMAT_VERSION)) {
    throw new Error("Cette sauvegarde vient d’une version plus récente. Mets d’abord l’app à jour.");
  }
  if (crc32(JSON.stringify(file.data)) !== file.checksum) {
    throw new Error("Ce fichier a été modifié ou abîmé. Rien n’a été importé.");
  }
  const { records, ...data } = migrate(file.data, file.formatVersion, options); // les records seront recalculés
  checkData(data);
  return { exportedAt: file.exportedAt, data };
}

export function parseBackup(text, options) {
  let file;
  try {
    file = JSON.parse(text);
  } catch {
    throw new Error("Ce fichier est illisible ou incomplet.");
  }
  return openBackup(file, options);
}

/** Ce que contient une sauvegarde, à montrer avant de confirmer. */
export function summarize(data) {
  const dates = data.sessions.map((s) => s.startedAt).sort();
  return {
    people: data.profiles.map((p) => ({ name: p.name, sessions: data.sessions.filter((s) => s.profileId === p.id).length })),
    programs: data.programs.filter((p) => !p.archived).length,
    exercises: data.exercises.filter((e) => !e.archived).length,
    drafts: data.drafts.length,
    from: dates[0] ?? null,
    to: dates.at(-1) ?? null,
  };
}

/* ---------- Fusion ---------- */

/** Garde ce qui est là, complète seulement ce qui est vide (règle de Forge pour le profil). */
function fillEmpty(current, incoming) {
  const merged = { ...incoming };
  for (const [key, value] of Object.entries(current)) if (value !== null && value !== "") merged[key] = value;
  return merged;
}

/** Ajoute ce qui manque. Pour un même élément, la version modifiée en dernier gagne. Aucune séance n’est perdue. */
export function mergeData(current, incoming) {
  const merged = {};
  for (const store of DATA_STORES) {
    const byId = new Map(current[store].map((record) => [record.id, record]));
    for (const record of incoming[store]) {
      const mine = byId.get(record.id);
      if (!mine) byId.set(record.id, record);
      else if (store === "profiles") byId.set(record.id, fillEmpty(mine, record));
      else if (store === "drafts" || store === "settings") continue; // la séance et les réglages de ce téléphone restent
      else if (Date.parse(record.updatedAt) > Date.parse(mine.updatedAt)) byId.set(record.id, record);
    }
    merged[store] = [...byId.values()];
  }
  // Une séance déjà terminée ailleurs ne doit pas revenir « en cours ».
  const finished = new Set(merged.sessions.map((s) => `${s.profileId} ${s.startedAt}`));
  merged.drafts = merged.drafts.filter((d) => !finished.has(`${d.profileId} ${d.startedAt}`));
  return merged;
}
