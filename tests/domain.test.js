import test from "node:test";
import assert from "node:assert/strict";
import * as workout from "../js/domain/workout.js";
import * as stats from "../js/domain/stats.js";
import { remaining, shiftRest, startRest } from "../js/domain/rest.js";
import { dayKey, formatClock, formatDuration, formatSet, formatTarget, parseDecimal, startOfWeek } from "../js/core/format.js";
import { buildBackup, openBackup } from "../js/data/backup.js";
import { OBJECTIVE_GROUPS } from "../js/data/library/objectives.js";
import { adviceFor, nextWeight } from "../js/domain/advice.js";
import * as plan from "../js/domain/plan.js";
import { demoData } from "../js/data/demo.js";

const demo = demoData(new Date("2026-12-30T10:00:00"));
const of = (id) => demo.sessions.filter((s) => s.profileId === id).sort((a, b) => b.startedAt.localeCompare(a.startedAt));
const program = demo.programs[0];
const start = () => workout.startFromDay("mao", program, program.days[0], demo.exercises, of("mao"));

test("nombres français", () => {
  assert.equal(parseDecimal("62,5"), 62.5);
  assert.equal(parseDecimal("62.5"), 62.5);
  for (const bad of ["", "abc", "-5", "1,2,3", null]) assert.equal(parseDecimal(bad), null);
  assert.equal(formatClock(95), "1:35");
  assert.equal(formatDuration(3900), "1 h 05");
  assert.equal(formatSet({ weight: 62.5, reps: 8 }, "weight"), "62,5 kg × 8");
  assert.equal(formatTarget({ sets: 4, repsMin: 8, repsMax: 10 }, "weight"), "4 séries de 8 à 10");
});

test("semaine : commence le lundi, même au changement d'heure", () => {
  assert.equal(dayKey(startOfWeek(new Date(2026, 2, 29, 23, 0))), "2026-03-23");
  const weeks = stats.weeklyCounts([{ startedAt: new Date(2026, 2, 23, 6).toISOString() }], 2, new Date(2026, 2, 30, 8));
  assert.deepEqual(weeks.map((w) => w.count), [1, 0]);
});

test("Mao et Jade : résultats séparés", () => {
  const mao = stats.recordsFor(of("mao")).squat.max.value;
  const jade = stats.recordsFor(of("jade")).squat.max.value;
  assert.ok(mao > jade);
});

test("sans séance, rien ne plante", () => {
  assert.deepEqual(stats.recordsFor([]), {});
  assert.deepEqual(stats.recentProgress([]), []);
  assert.equal(stats.nextDay(null, []), null);
  assert.equal(stats.nextDay(program, []).id, program.days[0].id);
});

test("séance suivante : tourne dans l'ordre", () => {
  assert.equal(stats.nextDay(program, [{ programId: program.id, dayId: program.days[2].id }]).id, program.days[0].id);
});

test("1RM estimée", () => {
  assert.equal(stats.oneRepMax({ weight: 100, reps: 1 }), 100);
  assert.equal(stats.oneRepMax({ weight: 60, reps: 10 }), 80);
  assert.equal(stats.oneRepMax({ weight: 60, reps: 20 }), null);
});

test("séance complète : décompte, série faite, pause, ressenti, enregistrée", () => {
  let draft = start();
  const item = workout.currentItem(draft);
  assert.equal(item.sets.length, 4);
  assert.ok(item.sets[0].weight > 55, "reprend le poids de la dernière fois");
  draft = workout.setWeight(draft, item.id, item.sets[0].id, 90);
  assert.ok(draft.items[0].sets.every((s) => s.weight === 90), "les séries suivantes suivent");
  draft = workout.completeSet(workout.beginSet(draft, 0), 1000);
  assert.equal(workout.progress(draft).done, 1);
  assert.equal(draft.rest.endsAt, 1000 + item.target.restSec * 1000);
  draft = workout.setFeeling(draft, draft.lastDone.itemId, draft.lastDone.setId, "easy");
  const session = workout.toSession(draft);
  assert.equal(session.items.length, 1);
  assert.equal(session.items[0].sets.length, 1);
  assert.equal(session.items[0].sets[0].feeling, "easy");
  for (const key of ["rest", "currentIndex", "started", "lastDone"]) assert.ok(!(key in session));
  assert.equal(stats.newRecords(session, of("mao"))[0].value, 90);
});

test("séance entière : passe d'un exercice à l'autre et finit sans pause", () => {
  let draft = start();
  const total = workout.progress(draft).total;
  for (let i = 0; i < total; i += 1) draft = workout.completeSet(workout.beginSet(draft, i), i);
  assert.equal(workout.progress(draft).ratio, 1);
  assert.equal(draft.rest, null);
});

test("rien de validé : rien à enregistrer", () => assert.equal(workout.toSession(start()), null));

test("exercice hors programme : compté partout, sans toucher au programme ni à la rotation", () => {
  const before = structuredClone(program);
  const dips = demo.exercises.find((e) => e.id === "dips");
  const item = workout.doneItem(dips, { sets: 3, reps: 12 });
  assert.deepEqual(item.sets.map((s) => [s.reps, s.done]), [[12, true], [12, true], [12, true]]);
  const extra = workout.extraSession("mao", item, new Date().toISOString());
  const sessions = [extra, ...of("mao")];
  assert.equal(stats.nextDay(program, sessions).id, stats.nextDay(program, of("mao")).id);
  assert.equal(stats.recordsFor(sessions).dips.reps.value, 12);
  assert.equal(stats.regular(sessions).length, of("mao").length);
  assert.deepEqual(program, before);
  const data = { ...demo, sessions: [...demo.sessions, extra] };
  assert.equal(openBackup(buildBackup(data)).data.sessions.length, data.sessions.length);
});

test("une série ratée ne compte pas dans les records", () => {
  const item = workout.doneItem(demo.exercises.find((e) => e.id === "squat"), { sets: 1, reps: 5, weight: 300 });
  item.sets[0].feeling = "failed";
  assert.equal(stats.recordsFor([workout.extraSession("mao", item, new Date().toISOString())]).squat.max, undefined);
});

test("les 16 objectifs donnent un programme complet et enregistrable", () => {
  const ids = OBJECTIVE_GROUPS.flatMap((g) => g.items.map((i) => i.id));
  assert.equal(ids.length, 16);
  const known = new Set(demo.exercises.map((e) => e.id));
  const programs = ids.map(plan.programFor);
  for (const p of programs) for (const d of p.days) for (const i of d.items) assert.ok(known.has(i.exerciseId), i.exerciseId);
  openBackup(buildBackup({ ...demo, programs }));
});

test("séance raccourcie : tient dans le temps, sans toucher à l'original", () => {
  const day = plan.programFor("prise-masse").days[0];
  const before = structuredClone(day.items);
  for (const minutes of [30, 45]) {
    const { items, adjustments } = plan.adaptItems(day.items, minutes);
    assert.ok(plan.estimateSeconds(items) <= minutes * 60);
    if (minutes === 30) assert.ok(adjustments.length);
  }
  assert.deepEqual(day.items, before);
});

test("charge conseillée : facile monte, ratée baisse, bien reste", () => {
  assert.equal(nextWeight(60, "easy"), 63);
  assert.equal(nextWeight(60, "failed"), 54);
  assert.equal(nextWeight(60, "good"), 60);
  assert.equal(adviceFor([], { id: "squat", mode: "weight" }, { bodyWeightKg: 70, objectiveId: "force" }).source, "initial");
  assert.equal(adviceFor([], { id: "squat", mode: "weight" }), null);
});

test("repos : calculé sur l'heure de fin", () => {
  const rest = startRest(90, 0);
  assert.equal(remaining(rest, 30_000), 60);
  assert.equal(remaining(rest, 999_000), 0);
  assert.equal(remaining(shiftRest(rest, 15, 0), 0), 105);
  assert.equal(shiftRest(rest, -15, 80_000), null);
});
