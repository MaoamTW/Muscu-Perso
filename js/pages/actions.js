/** actions.js : actions utilisées par plusieurs pages. */
import { go } from "../core/router.js";
import { enterDemo, leaveDemo } from "../data/demo.js";
import { listExercises, listSessions, loadContext } from "../data/repo.js";
import { startFromDay } from "../domain/workout.js";
import { unlockSound } from "../ui/device.js";
import { liveDraft, updateLive } from "../ui/live.js";

/** plan : séance raccourcie, voir adaptItems. program null : séance d’un muscle. */
export async function startDay(program, day, plan) {
  unlockSound();
  if (!liveDraft()) {
    const { profile } = await loadContext();
    const [exercises, sessions] = await Promise.all([listExercises(), listSessions(profile.id)]);
    await updateLive(startFromDay(profile, program, day, exercises, sessions, plan));
  }
  go("/seance");
}

/** Changer de base demande de repartir de zéro : on recharge l’app. */
export async function openDemo() {
  await enterDemo();
  location.hash = "/";
  location.reload();
}

export function quitDemo() {
  leaveDemo();
  location.hash = "/";
  location.reload();
}
