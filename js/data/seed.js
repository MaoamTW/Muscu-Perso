/** seed.js : premier lancement (deux profils, les réglages, les exercices) et passage des données à la version actuelle. */
import { get, getAll, transact } from "../core/db.js";
import { CATALOG } from "./catalog.js";
import { createExercise, createProfile, createSettings, DATA_STORES, DATA_VERSION, PROFILE_DEFAULTS, PROGRAM_DEFAULTS } from "./schema.js";

/** Date ancienne et fixe : lors d’une fusion, un exercice modifié par Mao gagne toujours sur celui d’origine. */
const SEED_DATE = "2026-01-01T00:00:00.000Z";

/** Les 128 exercices de Forge. L’identifiant ne doit jamais changer : il relie l’historique et les images. */
export const defaultExercises = () =>
  [...CATALOG.values()].map(({ id, name, muscle, mode }) => ({
    ...createExercise({ id, name, muscle, mode }),
    createdAt: SEED_DATE,
    updatedAt: SEED_DATE,
  }));

export const defaultData = () => ({
  profiles: [createProfile("mao", "Mao"), createProfile("jade", "Jade")],
  settings: [createSettings()],
  exercises: defaultExercises(),
});

/**
 * Version 1 vers 2 : ajoute les champs repris de Forge et les exercices manquants.
 * Ne change aucune valeur déjà présente. Sert aussi à relire les anciennes sauvegardes.
 */
export function upgradeToV2(data) {
  const known = new Set(data.exercises.map((e) => e.id));
  return {
    ...data,
    profiles: data.profiles.map((p) => ({ ...PROFILE_DEFAULTS, ...p })),
    programs: data.programs.map((p) => ({ ...PROGRAM_DEFAULTS, ...p })),
    exercises: [...data.exercises, ...defaultExercises().filter((e) => !known.has(e.id))],
    settings: data.settings.map((s) => ({ ...s, dataVersion: 2 })),
  };
}

/** Premier lancement, ou données d’une ancienne version. Sinon ne fait rien : ce qui a été renommé ou retiré le reste. */
export async function seedIfNeeded() {
  const settings = await get("settings", "app");
  if (settings && (settings.dataVersion ?? 1) >= DATA_VERSION) return;
  let data = defaultData();
  if (settings) {
    const lists = await Promise.all(DATA_STORES.map((store) => getAll(store)));
    data = upgradeToV2(Object.fromEntries(DATA_STORES.map((store, i) => [store, lists[i]])));
  }
  await transact(Object.keys(data), (t) => {
    for (const [store, records] of Object.entries(data)) records.forEach((record) => t.put(store, record));
  });
}
