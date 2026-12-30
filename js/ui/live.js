/**
 * live.js : la séance en cours, gardée en mémoire et enregistrée à chaque action.
 * Le repos est suivi ici, donc il continue quand on change de page.
 */
import { discardDraft, finishDraft, getDraft, loadContext, saveDraft } from "../data/repo.js";
import { remaining } from "../domain/rest.js";
import { completeSet } from "../domain/workout.js";
import { playEnd, setSound } from "./device.js";
import { showToast } from "./toast.js";

let draft = null;
const listeners = new Set();
const emit = (type) => listeners.forEach((listener) => listener(type));

export const liveDraft = () => draft;
export const onLive = (listener) => (listeners.add(listener), () => listeners.delete(listener));

/** Séance oubliée : rien fait depuis 4 heures. On demande quoi en faire avant de continuer. */
const STALE_MS = 4 * 3600 * 1000;
export const isStale = (live) => Date.now() - Date.parse(live.updatedAt) > STALE_MS;

/** À appeler au démarrage, après un changement de profil ou un import. */
export async function loadLive() {
  const { profile, settings } = await loadContext();
  setSound(settings.sound);
  draft = (await getDraft(profile.id)) ?? null;
  if (draft?.rest && !remaining(draft.rest)) draft = { ...draft, rest: null };
  if (draft && isStale(draft)) draft = { ...draft, started: null };
  emit("change");
}

/** quiet : la valeur est enregistrée sans redessiner (pendant la saisie). */
export async function updateLive(next, { quiet = false } = {}) {
  draft = { ...next, updatedAt: new Date().toISOString() };
  if (!quiet) emit("change");
  try {
    await saveDraft(draft);
  } catch (error) {
    console.error(error);
    showToast("La séance n’a pas pu être enregistrée. Ne ferme pas l’app et réessaie.");
  }
}

export async function closeLive(session = null) {
  const { profileId } = draft;
  if (session) await finishDraft(profileId, session);
  else await discardDraft(profileId);
  draft = null;
  emit("change");
}

/** La pause et le chrono d’une série finissent ici, même si on regarde une autre page. */
function tick() {
  if (!draft) return;
  const end = draft.rest?.endsAt ?? draft.started?.endsAt;
  if (!end || isStale(draft)) return;
  if (end > Date.now()) {
    emit("tick");
    return;
  }
  if (Date.now() - end < 5000) playEnd(); // pas de son si le téléphone dormait
  updateLive(draft.rest ? { ...draft, rest: null } : completeSet(draft, end));
  emit("auto");
}
setInterval(tick, 250);
document.addEventListener("visibilitychange", () => !document.hidden && tick());
