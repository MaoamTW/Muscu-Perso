/** device.js : son, vibration, écran allumé, et le bas de l’écran sur iPhone. */

let audio = null;
let sound = true;

/** Réglage « Son » : coupe tout, bips, tics et boutons. */
export function setSound(on) {
  sound = on;
}

/** À appeler pendant un appui : iPhone n’autorise le son qu’après un geste. */
export function unlockSound() {
  if (!sound) return;
  const Context = window.AudioContext ?? window.webkitAudioContext;
  if (!Context) return;
  audio ??= new Context();
  if (audio.state !== "running") audio.resume().catch(() => {});
}
document.addEventListener("pointerup", unlockSound);

/** Une note : from glisse vers to, puis s’éteint. */
function note({ from, to = from, volume, length, delay = 0 }) {
  if (!sound || audio?.state !== "running") return;
  const start = audio.currentTime + delay;
  const wave = audio.createOscillator();
  const gain = audio.createGain();
  wave.frequency.setValueAtTime(from, start);
  if (to !== from) wave.frequency.exponentialRampToValueAtTime(to, start + length * 0.6);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(volume, start + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + length);
  wave.connect(gain).connect(audio.destination);
  wave.start(start);
  wave.stop(start + length + 0.02);
}

/** Vibrations, de la plus discrète à la plus forte. Android seulement : un site ne peut pas faire vibrer un iPhone. */
const VIBRATIONS = { tap: 12, slide: 20, count3: 60, count2: 100, count1: 160, go: 320, end: [200, 100, 200] };
export const vibrate = (kind) => navigator.vibrate?.(VIBRATIONS[kind]);

/** 3, 2, 1 : un bip par chiffre, de plus en plus fort au toucher. */
export function playCount(number) {
  vibrate(`count${number}`);
  note({ from: 440, volume: 0.25, length: 0.12 });
}
export function playGo() {
  vibrate("go");
  note({ from: 880, volume: 0.25, length: 0.45 });
}
export function playEnd() {
  vibrate("end");
  note({ from: 660, volume: 0.25, length: 0.14 });
  note({ from: 880, volume: 0.25, length: 0.18, delay: 0.16 });
}
/** Chaque seconde d’un minuteur : un tic d’horloge très discret. */
export const playTick = () => note({ from: 920, to: 700, volume: 0.045, length: 0.05 });

/** Boutons : un « toc » feutré, jamais deux fois la même note, plus faible quand on tape vite. */
const NOTES = [392, 440, 494, 587, 659];
let lastNote = 2;
let lastTap = 0;
let loudness = 1;
function playTap(kind, rank) {
  const now = performance.now();
  loudness = now - lastTap < 500 ? Math.max(0.35, loudness * 0.75) : 1;
  lastTap = now;
  const near = [-2, -1, 1, 2].map((step) => lastNote + step).filter((n) => NOTES[n]);
  lastNote = kind === "tab" ? rank : kind === "back" ? 0 : near[Math.floor(Math.random() * near.length)];
  const pitch = NOTES[lastNote] * (0.985 + Math.random() * 0.03);
  const volume = 0.06 * loudness;
  if (kind === "back") return note({ from: pitch * 1.25, to: pitch * 0.9, volume, length: 0.12 });
  note({ from: pitch * 1.12, to: pitch, volume, length: 0.1 });
  if (kind === "main") note({ from: pitch * 1.6, to: pitch * 1.5, volume: volume * 0.7, length: 0.14, delay: 0.07 });
  return undefined;
}

/** Réponse à chaque vrai appui : ni les glissements, ni les clics lancés par le code. */
export function watchTaps() {
  document.addEventListener("click", (event) => {
    const target = event.isTrusted && event.target.closest("button, a[href], summary");
    if (!target || target.dataset.action === "sound") return;
    vibrate("tap");
    if (target.matches(".tab")) playTap("tab", [...target.parentElement.children].indexOf(target));
    else if (target.matches('[aria-label="Retour"], [data-action="close"]')) playTap("back");
    else playTap(target.matches(".btn-primary") ? "main" : "tap");
  });
}

let wantAwake = false;
let lock = null;
async function applyWakeLock() {
  if (!wantAwake || document.hidden || !navigator.wakeLock || (lock && !lock.released)) return;
  try {
    const next = await navigator.wakeLock.request("screen");
    if (wantAwake) lock = next;
    else next.release();
  } catch {
    // Refusé (batterie faible) : pas bloquant.
  }
}
export function keepAwake(active) {
  wantAwake = active;
  if (active) applyWakeLock();
  else if (lock) {
    lock.release().catch(() => {});
    lock = null;
  }
}
document.addEventListener("visibilitychange", applyWakeLock);

/**
 * App installée sur iPhone : sur une page courte, iOS croit l’écran plus petit et
 * la barre du bas remonte. On mesure l’écart (solution reprise de Forge).
 */
export function watchScreenGap() {
  const probe = document.createElement("div");
  probe.className = "screen-probe";
  document.body.append(probe);
  const measure = () => {
    const installed = navigator.standalone === true;
    const upright = matchMedia("(orientation: portrait)").matches;
    const gap = installed && upright ? window.screen.height - probe.getBoundingClientRect().bottom : 0;
    document.documentElement.style.setProperty("--gap", `${gap > 0 && gap < 120 ? gap : 0}px`);
  };
  measure();
  window.addEventListener("resize", measure);
  window.addEventListener("pageshow", measure);
}
