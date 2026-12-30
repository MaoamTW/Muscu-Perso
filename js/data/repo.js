/** repo.js : le seul passage entre les pages et les données. */
import * as db from "../core/db.js";
import { DATA_STORES, newId } from "./schema.js";
import { buildBackup } from "./backup.js";
import { setUnit } from "../core/format.js";
import { programFor, programIdOf } from "../domain/plan.js";
import { defaultData } from "./seed.js";

const stamped = (record) => ({ ...record, updatedAt: new Date().toISOString() });
async function save(store, record) {
  const next = stamped(record);
  await db.put(store, next);
  return next;
}

/* Profil et réglages */
export async function loadContext() {
  const [settings, profiles] = await Promise.all([db.get("settings", "app"), db.getAll("profiles")]);
  profiles.sort((a, b) => (a.id === "mao" ? -1 : b.id === "mao" ? 1 : a.name.localeCompare(b.name)));
  const profile = profiles.find((p) => p.id === settings.currentProfileId) ?? profiles[0];
  setUnit(profile.unit);
  return { settings, profiles, profile };
}
export async function updateSettings(changes) {
  return save("settings", { ...(await db.get("settings", "app")), ...changes });
}
export async function updateProfile(id, changes) {
  return save("profiles", { ...(await db.get("profiles", id)), ...changes });
}

/* Exercices */
const byName = (a, b) => a.name.localeCompare(b.name, "fr");
export const listExercises = async () => (await db.getAll("exercises")).sort(byName);
export const saveExercise = (exercise) => save("exercises", exercise);

/* Programmes */
export const listPrograms = async () =>
  (await db.getAll("programs")).filter((p) => !p.archived).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
export const getProgram = (id) => db.get("programs", id);
/** Le programme suivi par ce profil, ou null. */
export async function activeProgram(profile) {
  const program = profile.activeProgramId && (await getProgram(profile.activeProgramId));
  return program && !program.archived ? program : null;
}
/** Suit le programme d’un objectif. S’il existe déjà (Mao l’a peut-être modifié), il est gardé tel quel. */
export async function followObjective(profileId, objectiveId, changes = {}) {
  const existing = await getProgram(programIdOf(objectiveId));
  if (!existing || existing.archived) await saveProgram(existing ? { ...existing, archived: false } : programFor(objectiveId));
  return updateProfile(profileId, { ...changes, activeProgramId: programIdOf(objectiveId) });
}
export const saveProgram = (program) => save("programs", program);

/* Séances terminées, de la plus récente à la plus ancienne */
export const listSessions = async (profileId) =>
  (await db.getAllByProfile(profileId)).sort((a, b) => b.startedAt.localeCompare(a.startedAt));
export const getSession = (id) => db.get("sessions", id);
export const saveSession = (session) => save("sessions", session);
export const deleteSession = (id) => db.remove("sessions", id);

/* Séance en cours : écritures en file, une ancienne ne peut pas passer après une récente */
let draftQueue = Promise.resolve();
function queueDraft(job) {
  const run = draftQueue.then(job);
  draftQueue = run.catch(() => {});
  return run;
}
export const getDraft = (profileId) => db.get("drafts", profileId);
export const saveDraft = (draft) => queueDraft(() => save("drafts", draft));
export const discardDraft = (profileId) => queueDraft(() => db.remove("drafts", profileId));
/** La séance est ajoutée à l’historique et le brouillon effacé ensemble : jamais l’un sans l’autre. */
export const finishDraft = (profileId, session) =>
  queueDraft(() =>
    db.transact(["drafts", "sessions"], (t) => {
      t.put("sessions", stamped(session));
      t.remove("drafts", profileId);
    }),
  );

/* Ensemble des données : utilisé par la sauvegarde et l’effacement */
export async function readAll() {
  const lists = await Promise.all(DATA_STORES.map((store) => db.getAll(store)));
  return Object.fromEntries(DATA_STORES.map((store, i) => [store, lists[i]]));
}

/**
 * Remplace toutes les données, après avoir gardé une copie de sécurité de
 * l’état actuel. Une seule transaction : si quoi que ce soit échoue, rien n’a changé.
 */
export async function replaceAll(data, reason) {
  await draftQueue;
  const current = await readAll();
  const snapshot = { id: newId(), createdAt: new Date().toISOString(), reason, backup: buildBackup(current) };
  await db.transact([...DATA_STORES, "snapshots"], (t) => {
    t.put("snapshots", snapshot);
    for (const store of DATA_STORES) {
      t.clear(store);
      (data[store] ?? []).forEach((record) => t.put(store, record));
    }
  });
}
export const eraseAll = () => replaceAll(defaultData(), "Avant l’effacement");

/* Copies de sécurité */
export const listSnapshots = async () =>
  (await db.getAll("snapshots")).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
export const deleteSnapshot = (id) => db.remove("snapshots", id);
