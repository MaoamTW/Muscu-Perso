import test from "node:test";
import assert from "node:assert/strict";
import { forgeToData, parseForge, summarizeForge } from "../js/data/forge-import.js";
import { checkData, mergeData } from "../js/data/backup.js";
import { defaultData } from "../js/data/seed.js";

const forge = () => ({
  exportedAt: "2026-12-30T12:00:00.000Z",
  version: 2,
  profile: [{ id: "user", firstName: "Camille", unit: "lb", objective: "endurance", objectiveLabel: "Endurance", bodyWeightKg: 64, bodyModel: "female" }],
  exercises: [
    { id: "custom", name: "Tirage maison", muscleGroup: "Dos", isCustom: true },
    { id: "cat", name: "Chat-vache (dos)", muscleGroup: "Souplesse", isCustom: false },
    { id: "cardio", name: "Vélo inventé", muscleGroup: "Cardio", isCustom: false },
    { id: "press", name: "Développé couché", muscleGroup: "Pectoraux", isCustom: false },
  ],
  sessions: [
    {
      id: "a1", objectiveId: "endurance", objectiveLabel: "Endurance", dayName: "Full Body — Endurance", startedAt: "2026-12-01T10:00:00.000Z", finishedAt: "2026-12-01T11:00:00.000Z", durationSeconds: 3600,
      exercises: [
        { name: "Développé couché", type: "reps", restSeconds: 90, sets: [
          { index: 0, targetLabel: "8-10", reps: "9", weight: "20", status: "easy" },
          { index: 1, targetLabel: "8-10", reps: 8, weight: 22.5, status: "hard" },
          { index: 2, targetLabel: "8-10", reps: 7, weight: 25, status: "failed" },
          { index: 3, targetLabel: "8-10", reps: "", weight: "", status: null },
        ] },
        { name: "Gainage inventé", type: "hold", restSeconds: 20, sets: [{ index: 0, targetLabel: "45s", weight: "", status: null, validated: true }] },
        { name: "Vélo inventé", type: "duration", durationMinutes: 12, restSeconds: 0, sets: [{ index: 0, targetLabel: "12 min", status: "hard" }] },
        { name: "Tirage maison", type: "reps", sets: [{ index: 0, targetLabel: "max", reps: "", weight: "", status: "easy" }] },
        { name: "Développé couché", originalName: "Pompes", isSubstituted: true, type: "reps", sets: [{ index: 0, targetLabel: "8", status: "hard", reps: "8", weight: "" }] },
      ],
    },
    { id: "old", objectiveId: "zone-pectoraux", dayName: "Pectoraux", startedAt: "2025-02-01T09:00:00.000Z", durationSeconds: 600, exercises: [{ name: "Chat-vache (dos)", type: "reps", sets: [{ index: 0, targetLabel: "8-10", status: "easy" }] }] },
    { id: "empty", objectiveId: "endurance", startedAt: "2026-12-02T10:00:00.000Z", exercises: [{ name: "Absent", type: "reps", sets: [{ index: 0, targetLabel: "max", status: null }] }] },
  ],
  templates: [],
  records: [],
  suggestions: [],
});

const profile = { ...defaultData().profiles[0], activeProgramId: null, bodyWeightKg: null, bodyModel: null };

test("parseForge accepte Forge, refuse Muscu perso et les fichiers abîmés", () => {
  const raw = forge();
  assert.deepEqual(parseForge(JSON.stringify(raw)), raw);
  assert.throws(() => parseForge("{"), /Ce fichier n’est pas une sauvegarde Forge/);
  assert.throws(() => parseForge('{"app":"muscu-perso"}'), /Ce fichier n’est pas une sauvegarde Forge/);
  assert.throws(() => parseForge('{"sessions":[{"id":"s","startedAt":"hier","exercises":[]}]}'), /Cette sauvegarde Forge est abîmée/);
});

test("convertit les séances et exercices Forge avec des identifiants stables", () => {
  const input = forge();
  const before = structuredClone(input);
  const library = [
    { id: "developpe-couche", name: "Développé couché", muscle: "Pectoraux", mode: "weight" },
    { id: "chat-vache", name: "Chat-vache (dos)", muscle: "Mobilité", mode: "time" },
  ];
  const converted = forgeToData(input, profile, library);
  assert.deepEqual(input, before);
  assert.deepEqual(converted, forgeToData(input, profile, library));
  assert.equal(converted.profile.id, "mao");
  assert.equal(converted.profile.name, "Mao");
  assert.equal(converted.profile.unit, "lb");
  assert.equal(converted.profile.bodyWeightKg, 64);
  assert.equal(converted.profile.activeProgramId, "objectif-endurance");
  assert.deepEqual(converted.programs.map((program) => program.id), ["objectif-endurance"]);
  assert.equal(converted.exercises.find((exercise) => exercise.name === "Tirage maison").mode, "weight");
  assert.equal(converted.exercises.find((exercise) => exercise.name === "Vélo inventé").mode, "time");
  assert.equal(converted.exercises.find((exercise) => exercise.name === "Vélo inventé").muscle, "Cardio");
  assert.equal(converted.exercises.find((exercise) => exercise.name === "Gainage inventé").muscle, "Mobilité");
  assert.deepEqual(converted.sessions.map((session) => session.id), ["forge-a1", "forge-old"]);

  const session = converted.sessions[0];
  assert.equal(session.dayId, "objectif-endurance-0");
  assert.equal(session.items[0].sets.length, 3);
  assert.deepEqual(session.items[0].sets.map((set) => set.feeling), ["easy", "good", "failed"]);
  assert.equal(session.items[0].sets[0].weight, 20);
  assert.equal(session.items.find((item) => item.name === "Vélo inventé").sets[0].seconds, 720);
  assert.equal(session.items.find((item) => item.name === "Gainage inventé").sets[0].seconds, 45);
  assert.equal(session.items.find((item) => item.name === "Tirage maison").sets[0].reps, null);
  assert.equal(session.items.find((item) => item.name === "Gainage inventé").sets.length, 1);
  assert.equal(converted.sessions[1].programId, null);
  assert.equal(converted.sessions[1].finishedAt, "2025-02-01T09:10:00.000Z");
  assert.equal(converted.sessions[1].items[0].sets[0].reps, 8);
  assert.ok(converted.exercises.some((exercise) => exercise.name === "Chat-vache (dos) (répétitions)"));

  const base = defaultData();
  const data = {
    ...base,
    profiles: base.profiles.map((item) => item.id === profile.id ? converted.profile : item),
    exercises: [...base.exercises, ...converted.exercises],
    programs: converted.programs,
    sessions: converted.sessions,
    drafts: [],
  };
  checkData(data);
  const complete = { ...data, drafts: [], settings: base.settings };
  const current = { ...defaultData(), programs: [], sessions: [], drafts: [] };
  assert.doesNotThrow(() => checkData(mergeData(current, complete)));
});

test("résume le nombre de séances et d’exercices", () => {
  const converted = forgeToData(forge(), profile, []);
  assert.deepEqual(summarizeForge(converted), {
    sessions: 2,
    exercises: converted.exercises.length,
    from: "2025-02-01T09:00:00.000Z",
    to: "2026-12-01T10:00:00.000Z",
  });
});
