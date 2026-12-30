/** schema.js : la forme des données. Voir docs/ARCHITECTURE.md. */

export const DB_NAME = "muscu-perso-db";
export const DEMO_DB_NAME = "muscu-perso-demo-db";
export const DB_VERSION = 1;

/** Version des données (à ne pas confondre avec DB_VERSION, qui change la liste des tables). Voir seed.js. */
export const DATA_VERSION = 2;

/** Tables qui partent dans une sauvegarde. `snapshots` (copies locales) n’en fait pas partie. */
export const DATA_STORES = ["profiles", "exercises", "programs", "sessions", "drafts", "settings"];
export const STORES = [...DATA_STORES, "snapshots"];

export const PROFILE_IDS = ["mao", "jade"];
export const MUSCLES = ["Pectoraux", "Dos", "Épaules", "Bras", "Jambes", "Fessiers", "Abdominaux", "Cardio", "Mobilité"];
export const MODES = {
  weight: "Avec du poids",
  bodyweight: "Au poids du corps",
  time: "Au temps",
};

/** randomUUID n’existe pas sur une adresse http locale, d’où le repli. */
export const newId = () =>
  globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;

const now = () => new Date().toISOString();
const entity = (id = newId()) => ({ id, createdAt: now(), updatedAt: now() });

/** Ce que la version 2 ajoute à un profil. Le poids est toujours gardé en kg, seul l'affichage change. */
export const PROFILE_DEFAULTS = { bodyWeightKg: null, unit: "kg", bodyModel: null };
/** Ce que la version 2 ajoute à un programme. objectiveId : repris du catalogue d'objectifs, null s'il est créé à la main. */
export const PROGRAM_DEFAULTS = { objectiveId: null, description: "", perWeek: null };

export const createProfile = (id, name) => ({ ...entity(id), name, activeProgramId: null, weeklyGoal: null, ...PROFILE_DEFAULTS });

export const createSettings = () => ({
  ...entity("app"),
  dataVersion: DATA_VERSION,
  currentProfileId: "mao",
  restDefaultSec: 90,
  weightStep: 2.5,
  sound: true,
  lastExportAt: null,
});

export const createExercise = ({ id, name, muscle, mode }) => ({ ...entity(id), name, muscle, mode, archived: false });
export const createProgram = (name) => ({ ...entity(), name, note: "", archived: false, days: [], ...PROGRAM_DEFAULTS });
export const createDay = (name) => ({ id: newId(), name, items: [] });

export const createProgramItem = (exercise, restSec = 90) => ({
  id: newId(),
  exerciseId: exercise.id,
  sets: 3,
  repsMin: exercise.mode === "time" ? 30 : 8,
  repsMax: exercise.mode === "time" ? 45 : 12,
  restSec,
  note: "",
});

export const createDraft = (profileId, fields = {}) => ({
  ...entity(profileId),
  profileId,
  startedAt: now(),
  finishedAt: null,
  programId: null,
  programName: null,
  dayId: null,
  dayName: "Séance",
  note: "",
  items: [],
  currentIndex: 0,
  rest: null,
  extra: false, // true : seulement des exercices faits en dehors du programme
  pausedMs: 0,
  started: null, // série commencée { itemId, setId, endsAt|null }
  lastDone: null, // dernière série faite { itemId, setId } : la pause demande comment elle était
  ...fields,
});
