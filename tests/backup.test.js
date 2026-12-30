import test from "node:test";
import assert from "node:assert/strict";
import { buildBackup, crc32, mergeData, migrate, openBackup, parseBackup, summarize } from "../js/data/backup.js";
import { demoData } from "../js/data/demo.js";
import { defaultData } from "../js/data/seed.js";
import { createDraft, DATA_STORES } from "../js/data/schema.js";

const full = () => {
  const data = demoData(new Date("2026-12-30T10:00:00"));
  data.drafts.push(createDraft("jade", { rest: { endsAt: 1, total: 90 } }));
  return data;
};
/** Modifie les données puis recalcule la somme de contrôle, pour tester le contrôle suivant. */
const tampered = (change) => {
  const file = structuredClone(buildBackup(full()));
  change(file.data, file);
  file.checksum = crc32(JSON.stringify(file.data));
  return file;
};

test("export puis import : exactement les mêmes données", () => {
  const data = full();
  const { data: back } = parseBackup(JSON.stringify(buildBackup(data), null, 2));
  assert.deepEqual(back, Object.fromEntries(DATA_STORES.map((s) => [s, data[s]])));
});

test("une app toute neuve peut être exportée et relue", () => {
  parseBackup(JSON.stringify(buildBackup(defaultData())));
});

test("les records sont dans le fichier", () => {
  assert.ok(buildBackup(full()).data.records.mao.squat.max.value > 70);
});

test("refuse les mauvais fichiers", () => {
  const text = JSON.stringify(buildBackup(full()));
  assert.throws(() => parseBackup(text.slice(0, -50)), /illisible/);
  assert.throws(() => parseBackup("[]"), /pas une sauvegarde/);
  assert.throws(() => parseBackup('{"name":"autre"}'), /pas une sauvegarde/);
  assert.throws(() => parseBackup('{"version":2,"sessions":[],"templates":[]}'), /Forge/);
  assert.throws(() => parseBackup(text.replace('"weight":70', '"weight":71')), /modifié ou abîmé/);
  assert.throws(() => openBackup({ ...JSON.parse(text), formatVersion: 99 }), /plus récente/);
});

test("refuse les données incohérentes", () => {
  assert.throws(() => openBackup(tampered((d) => delete d.programs)), /manque/);
  assert.throws(() => openBackup(tampered((d) => (d.sessions[0].startedAt = "hier"))), /Une séance de ce fichier est abîmée/);
  assert.throws(() => openBackup(tampered((d) => (d.sessions[0].items[0].sets[0].weight = -5))), /abîmée/);
  assert.throws(() => openBackup(tampered((d) => (d.sessions[0].profileId = "inconnu"))), /personne/);
  assert.throws(() => openBackup(tampered((d) => d.sessions.push(d.sessions[0]))), /double/);
  assert.throws(() => openBackup(tampered((d) => d.profiles.pop())), /Mao et Jade/);
  assert.throws(() => openBackup(tampered((d) => (d.settings = []))), /réglages/);
});

test("migre une ancienne version étape par étape", () => {
  const steps = { 1: (d) => ({ ...d, a: 1 }), 2: (d) => ({ ...d, b: d.a + 1 }) };
  assert.deepEqual(migrate({}, 1, { target: 3, steps }), { a: 1, b: 2 });
  assert.throws(() => migrate({}, 1, { target: 2, steps: {} }), /ne peut plus/);
});

test("fusion : aucune séance perdue, la plus récente modification gagne", () => {
  const mine = full();
  const other = full();
  const shared = mine.sessions[0];
  mine.sessions = [{ ...shared, note: "corrigée ici", updatedAt: "2027-01-02T00:00:00.000Z" }, { ...shared, id: "ici" }];
  other.sessions = [{ ...shared, note: "ancienne" }, { ...shared, id: "ailleurs" }];
  const merged = mergeData(mine, other);
  assert.deepEqual(merged.sessions.map((s) => s.id).sort(), [shared.id, "ailleurs", "ici"].sort());
  assert.equal(merged.sessions.find((s) => s.id === shared.id).note, "corrigée ici");
});

test("fusion sur une app neuve : retrouve le programme choisi et les exercices renommés", () => {
  const other = full();
  other.exercises.find((e) => e.id === "squat").name = "Squat à la barre";
  other.exercises.find((e) => e.id === "squat").updatedAt = "2026-06-01T00:00:00.000Z";
  const merged = mergeData({ ...defaultData(), programs: [], sessions: [], drafts: [] }, other);
  assert.equal(merged.profiles[0].activeProgramId, "exemple");
  assert.equal(merged.exercises.find((e) => e.id === "squat").name, "Squat à la barre");
});

test("fusion : une séance terminée ne revient pas en cours", () => {
  const mine = full();
  mine.drafts = [];
  const done = mine.sessions[0];
  const other = { ...full(), drafts: [createDraft(done.profileId, { startedAt: done.startedAt })] };
  assert.equal(mergeData(mine, other).drafts.length, 0);
});

test("résumé avant import", () => {
  const summary = summarize(full());
  assert.equal(summary.programs, 1);
  assert.ok(summary.people.every((p) => p.sessions > 20));
});

test("relit une sauvegarde de la version 1, sans rien perdre", () => {
  const old = structuredClone(full());
  old.profiles.forEach((p) => ["bodyWeightKg", "unit", "bodyModel"].forEach((k) => delete p[k]));
  old.programs.forEach((p) => ["objectiveId", "description", "perWeek"].forEach((k) => delete p[k]));
  old.settings.forEach((s) => delete s.dataVersion);
  old.exercises = old.exercises.slice(0, 30);
  const file = { ...buildBackup(old), formatVersion: 1 };
  const { data } = openBackup(file);
  assert.equal(data.sessions.length, old.sessions.length);
  assert.equal(data.exercises.length, 128);
  assert.equal(data.profiles[0].unit, "kg");
});
