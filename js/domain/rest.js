/** rest.js : temps de repos. Calculé depuis l’heure de fin, donc juste même si le téléphone s’est endormi. */

export const startRest = (seconds, now = Date.now()) => (seconds > 0 ? { endsAt: now + seconds * 1000, total: seconds } : null);

export const remaining = (rest, now = Date.now()) => (rest ? Math.max(0, Math.ceil((rest.endsAt - now) / 1000)) : 0);

/** Ajoute (ou retire) du temps. Renvoie null si le repos est alors terminé. */
export function shiftRest(rest, seconds, now = Date.now()) {
  const endsAt = rest.endsAt + seconds * 1000;
  if (endsAt <= now) return null;
  return { endsAt, total: Math.max(rest.total, Math.ceil((endsAt - now) / 1000)) };
}
