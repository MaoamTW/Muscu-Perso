/**
 * demo.js : données fictives, uniquement pour montrer l’app remplie.
 * Elles vivent dans une base à part et ne touchent jamais les vraies.
 */
import { setDemo, transact } from "../core/db.js";
import { DATA_STORES, PROGRAM_DEFAULTS } from "./schema.js";
import { defaultData } from "./seed.js";

const WEEKS = 10;
/** exercice, séries, reps min, reps max, repos, [départ Mao, départ Jade], gain par semaine */
const DAYS = [
  ["Haut du corps", [
    ["developpe-couche", 4, 8, 10, 120, [55, 22.5], 1.25],
    ["rowing-barre", 4, 8, 10, 120, [50, 25], 1.25],
    ["elevations-laterales", 3, 12, 15, 60, [8, 4], 0.25],
    ["curl-marteau", 3, 10, 12, 60, [12, 6], 0.25],
  ]],
  ["Bas du corps", [
    ["squat", 4, 8, 10, 150, [70, 40], 2.5],
    ["hip-thrust", 3, 10, 12, 120, [80, 60], 2.5],
    ["leg-curl", 3, 10, 12, 90, [35, 20], 0.75],
    ["gainement-planche", 3, 30, 45, 60, null, 0],
  ]],
  ["Corps complet", [
    ["presse-a-cuisses", 4, 10, 12, 120, [120, 70], 5],
    ["tirage-vertical", 3, 10, 12, 90, [45, 27.5], 1.25],
    ["developpe-militaire", 3, 8, 10, 90, [32.5, 15], 0.5],
    ["pompes", 3, 10, 15, 60, null, 0],
  ]],
];

export function demoData(now = new Date()) {
  const data = { ...defaultData(), programs: [], sessions: [], drafts: [] };
  const iso = now.toISOString();
  const library = new Map(data.exercises.map((exercise) => [exercise.id, exercise]));

  const program = {
    ...PROGRAM_DEFAULTS, id: "exemple", createdAt: iso, updatedAt: iso, name: "Programme d’exemple", note: "", archived: false,
    days: DAYS.map(([name, items], d) => ({
      id: `exemple-${d}`, name,
      items: items.map(([exerciseId, sets, repsMin, repsMax, restSec]) => ({
        id: `exemple-${d}-${exerciseId}`, exerciseId, sets, repsMin, repsMax, restSec, note: "",
      })),
    })),
  };
  data.programs.push(program);
  data.profiles.forEach((profile) => Object.assign(profile, { activeProgramId: program.id, weeklyGoal: 3 }));

  data.profiles.forEach((profile, person) => {
    for (let n = 0; n < WEEKS * 3; n += 1) {
      if ((n * 7 + person * 3) % 11 === 4) continue; // quelques séances manquées
      const week = Math.floor(n / 3);
      const start = new Date(now);
      start.setDate(start.getDate() - Math.round((WEEKS * 3 - n) * 7 / 3) + 1);
      start.setHours(18 - person, 10 + (n % 4) * 7, 0, 0);
      if (start >= now) continue;
      const day = program.days[n % 3];
      const minutes = 48 + ((n * 5) % 17);
      const items = day.items.map((item, i) => {
        const exercise = library.get(item.exerciseId);
        const [, , , , , base, gain] = DAYS[n % 3][1][i];
        const weight = base ? Math.round((base[person] + gain * week * (person ? 0.6 : 1)) * 2) / 2 : null;
        return {
          id: `${item.id}-${n}`, exerciseId: exercise.id, name: exercise.name, muscle: exercise.muscle, mode: exercise.mode, added: false,
          target: { sets: item.sets, repsMin: item.repsMin, repsMax: item.repsMax, restSec: item.restSec },
          sets: Array.from({ length: item.sets }, (_, s) => ({
            id: `${item.id}-${n}-${s}`, weight, done: true, doneAt: start.toISOString(),
            reps: exercise.mode === "time" ? null : Math.max(item.repsMin, item.repsMax - s + ((n + i) % 2)),
            seconds: exercise.mode === "time" ? 30 + week * 2 : null,
          })),
        };
      });
      data.sessions.push({
        id: `exemple-${profile.id}-${n}`, createdAt: start.toISOString(), updatedAt: start.toISOString(), profileId: profile.id,
        startedAt: start.toISOString(), finishedAt: new Date(start.getTime() + minutes * 60000).toISOString(),
        programId: program.id, programName: program.name, dayId: day.id, dayName: day.name, note: "", items,
      });
    }
  });
  return data;
}

export async function enterDemo() {
  setDemo(true); // à partir d’ici, db.js écrit dans la base d’exemple
  const data = demoData();
  await transact(DATA_STORES, (t) => {
    for (const store of DATA_STORES) {
      t.clear(store);
      data[store].forEach((record) => t.put(store, record));
    }
  });
}

export const leaveDemo = () => setDemo(false);
