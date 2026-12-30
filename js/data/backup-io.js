/** backup-io.js : fichier, partage et restauration. Le fonctionnement vient de Forge, avec des contrôles en plus. */
import { isDemo } from "../core/db.js";
import { dayKey } from "../core/format.js";
import { DATA_STORES } from "./schema.js";
import { buildBackup, checkData, mergeData, openBackup, parseBackup } from "./backup.js";
import { forgeToData, parseForge } from "./forge-import.js";
import { listSnapshots, readAll, replaceAll, updateSettings } from "./repo.js";

const MAX_BYTES = 50 * 1024 * 1024;

function refuseDemo() {
  if (isDemo()) throw new Error("Quitte d’abord les données d’exemple.");
}

/** La date et l’heure sont dans le nom : une nouvelle sauvegarde ne remplace jamais une ancienne. */
function fileName(prefix, date = new Date()) {
  const time = [date.getHours(), date.getMinutes(), date.getSeconds()].map((n) => String(n).padStart(2, "0"));
  return `${prefix}-${dayKey(date)}-${time[0]}h${time[1]}m${time[2]}.json`;
}

/** Téléphone : feuille de partage (Fichiers, AirDrop, Messages). Ailleurs : téléchargement. false = annulé. */
async function deliver(backup, name) {
  const file = new File([JSON.stringify(backup, null, 2)], name, { type: "application/json" });
  const isTouch = matchMedia("(pointer: coarse)").matches;
  if (isTouch && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return true;
    } catch (error) {
      if (error.name === "AbortError") return false;
    }
  }
  const url = URL.createObjectURL(file);
  const link = Object.assign(document.createElement("a"), { href: url, download: name });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
  return true;
}

export async function exportBackup() {
  refuseDemo();
  const done = await deliver(buildBackup(await readAll()), fileName("muscu-perso-sauvegarde"));
  if (done) await updateSettings({ lastExportAt: new Date().toISOString() });
  return done;
}

export async function readBackupFile(file) {
  refuseDemo();
  if (file.size > MAX_BYTES) throw new Error("Ce fichier est trop lourd pour être une sauvegarde.");
  return parseBackup(await file.text());
}

const canonical = (data) =>
  JSON.stringify(DATA_STORES.map((store) => [...data[store]].sort((a, b) => (a.id < b.id ? -1 : 1))));

/** mode "merge" ou "replace". Une copie de sécurité est gardée, puis le résultat est relu et comparé. */
export async function applyBackup({ data }, mode) {
  refuseDemo();
  const next = mode === "merge" ? mergeData(await readAll(), data) : data;
  await replaceAll(next, mode === "merge" ? "Avant une fusion" : "Avant un remplacement");
  if (canonical(await readAll()) !== canonical(next)) {
    throw new Error("La relecture ne correspond pas. Reprends la dernière copie de sécurité.");
  }
}

/** Lit une sauvegarde de Forge et la convertit pour un profil. Rien n’est encore écrit. */
export async function readForgeFile(file, profile) {
  refuseDemo();
  if (file.size > MAX_BYTES) throw new Error("Ce fichier est trop lourd pour être une sauvegarde.");
  return forgeToData(parseForge(await file.text()), profile, (await readAll()).exercises);
}

/** Ajoute les données de Forge à celles d’ici. Rien de ce qui existe déjà n’est remplacé. */
export async function applyForge({ profile, exercises, programs, sessions }) {
  refuseDemo();
  const current = await readAll();
  const missing = (store, records) => records.filter((r) => !current[store].some((mine) => mine.id === r.id));
  const next = {
    ...current,
    profiles: current.profiles.map((p) => (p.id === profile.id ? profile : p)),
    exercises: [...current.exercises, ...missing("exercises", exercises)],
    programs: [...current.programs, ...missing("programs", programs)],
    sessions: [...current.sessions, ...missing("sessions", sessions)],
  };
  checkData(next);
  await replaceAll(next, "Avant la reprise de Forge");
  if (canonical(await readAll()) !== canonical(next)) throw new Error("La relecture ne correspond pas. Reprends la dernière copie de sécurité.");
}

async function findSnapshot(id) {
  const snapshot = (await listSnapshots()).find((s) => s.id === id);
  if (!snapshot) throw new Error("Cette copie de sécurité n’existe plus.");
  return snapshot;
}

export async function restoreSnapshot(id) {
  refuseDemo();
  const { data } = openBackup((await findSnapshot(id)).backup);
  await replaceAll(data, "Avant un retour en arrière");
}

export async function downloadSnapshot(id) {
  const snapshot = await findSnapshot(id);
  return deliver(snapshot.backup, fileName("muscu-perso-copie", new Date(snapshot.createdAt)));
}
