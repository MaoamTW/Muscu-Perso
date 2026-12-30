/** Sauvegarde et données : exporter, importer, revenir en arrière. */
import { html, setHtml } from "../core/dom.js";
import { isDemo } from "../core/db.js";
import { formatDateCompact, formatDateTime, plural } from "../core/format.js";
import { go, refresh } from "../core/router.js";
import { applyBackup, applyForge, downloadSnapshot, exportBackup, readBackupFile, readForgeFile, restoreSnapshot } from "../data/backup-io.js";
import { summarize } from "../data/backup.js";
import { summarizeForge } from "../data/forge-import.js";
import { deleteSnapshot, eraseAll, listSnapshots, loadContext, readAll, updateSettings } from "../data/repo.js";
import { icon } from "../ui/icons.js";
import { loadLive } from "../ui/live.js";
import { emptyState, pageHead, row, rows } from "../ui/parts.js";
import { confirmSheet, openSheet } from "../ui/sheet.js";
import { showToast } from "../ui/toast.js";
import { quitDemo } from "./actions.js";
import { resetHistoryView } from "./history.js";

async function reloadEverything(message) {
  resetHistoryView();
  await loadLive();
  go("/", { replace: true });
  showToast(message);
}

const period = ({ from, to }) => (from ? `${formatDateCompact(from)} au ${formatDateCompact(to)}` : "Aucune séance");

/** Montre ce qu’il y a dans le fichier, à côté de ce qu’il y a ici. Renvoie "merge", "replace" ou undefined. */
function inspect(backup, here) {
  const there = summarize(backup.data);
  const row = (label, file, phone) => html`<tr><th scope="row">${label}</th><td>${file}</td><td>${phone}</td></tr>`;
  return openSheet({
    title: "Vérifie avant d’importer",
    body: html`
      <p class="muted">Sauvegarde du ${formatDateTime(backup.exportedAt)}. Le fichier est complet et lisible. Rien n’est encore changé.</p>
      <table>
        <thead><tr><td></td><th scope="col">Dans le fichier</th><th scope="col">Sur cet appareil</th></tr></thead>
        <tbody>
          ${there.people.map((p) => row(`Séances de ${p.name}`, p.sessions, here.people.find((h) => h.name === p.name)?.sessions ?? 0))}
          ${row("Programmes", there.programs, here.programs)}
          ${row("Exercices", there.exercises, here.exercises)}
          ${row("Séances en cours", there.drafts, here.drafts)}
          ${row("Période", period(there), period(here))}
        </tbody>
      </table>
      <div class="sheet-actions">
        <button type="button" class="btn btn-primary" data-action="merge">Fusionner</button>
        <p class="muted small">Ajoute ce qui manque, garde tout ce qui est ici. Utile pour réunir deux téléphones.</p>
        <button type="button" class="btn btn-danger" data-action="replace">Remplacer</button>
        <p class="muted small">Cet appareil devient identique au fichier. Utile pour un nouveau téléphone.</p>
        <button type="button" class="btn btn-quiet" data-action="close">Annuler</button>
      </div>`,
    actions: { merge: (_, close) => close("merge"), replace: (_, close) => close("replace") },
  });
}

async function importFile(file) {
  const backup = await readBackupFile(file);
  const mode = await inspect(backup, summarize(await readAll()));
  if (!mode) return;
  if (mode === "replace") {
    const sure = await confirmSheet({
      title: "Tout remplacer ?",
      text: "Les données de cet appareil seront remplacées par celles du fichier. Une copie de sécurité est gardée ici juste avant.",
      confirm: "Remplacer les données", danger: true,
    });
    if (!sure) return;
  }
  await applyBackup(backup, mode);
  // Le fichier qui vient de servir est bien une sauvegarde de ces données.
  if (mode === "replace") await updateSettings({ lastExportAt: backup.exportedAt });
  await reloadEverything(mode === "merge" ? "Fusion terminée et vérifiée" : "Données restaurées et vérifiées");
}

/** Reprend une sauvegarde de l’ancienne app, pour la personne choisie en haut. */
async function importForge(file, profile) {
  const data = await readForgeFile(file, profile);
  const content = summarizeForge(data);
  const sure = await confirmSheet({
    title: "Reprendre mes données de Forge",
    text: `${plural(content.sessions, "séance")}${content.from ? `, du ${period(content)}` : ""}. Elles seront ajoutées au profil de ${profile.name}. Rien de ce qui est déjà ici n’est remplacé.`,
    confirm: `Ajouter au profil de ${profile.name}`,
  });
  if (!sure) return;
  await applyForge(data);
  await reloadEverything("Données de Forge reprises et vérifiées");
}

export async function backupPage() {
  const { settings, profile } = await loadContext();
  if (isDemo()) {
    return {
      title: "Sauvegarde",
      focus: true,
      body: html`${pageHead({ title: "Sauvegarde et données", note: "Mao et Jade ensemble", back: "/profil" })}
        ${emptyState({
          title: "Tu regardes l’exemple", text: "Quitte les données d’exemple pour sauvegarder tes vraies séances.",
          action: html`<button type="button" class="btn btn-primary" data-action="quit">Quitter l’exemple</button>`,
        })}`,
      actions: { quit: quitDemo },
    };
  }
  const [snapshots, persisted] = await Promise.all([listSnapshots(), navigator.storage?.persisted?.().catch(() => false)]);
  return {
    title: "Sauvegarde",
    focus: true,
    body: html`
      ${pageHead({ title: "Sauvegarde et données", note: "Mao et Jade ensemble", back: "/profil" })}
      <div class="columns">
        <div class="stack">
          <section class="card">
            <div class="card-title"><h2>Garder une copie</h2>
            <p class="muted">${settings.lastExportAt ? `Dernière sauvegarde le ${formatDateTime(settings.lastExportAt)}` : "Aucune sauvegarde pour l’instant"}</p></div>
            <p class="muted">Un seul fichier avec tout : Mao, Jade, programmes, séances, records et réglages. Range-le hors du téléphone, dans iCloud ou Google Drive.</p>
            <button type="button" class="btn btn-primary" data-action="export">${icon("upload")}Exporter une sauvegarde</button>
          </section>
          <section class="card">
            <h2>Récupérer une sauvegarde</h2>
            <p class="muted">Choisis ton fichier. Tu verras ce qu’il contient avant de décider.</p>
            <button type="button" class="btn btn-secondary" data-action="import">${icon("download")}Importer une sauvegarde</button>
            <input type="file" accept=".json,application/json" hidden />
            <p class="error" role="alert" hidden></p>
          </section>
          <section class="card" data-forge>
            <h2>Venir de Forge</h2>
            <p class="muted">Dans l’ancienne app : Profil, puis Exporter. Choisis ensuite le fichier ici : tes séances iront dans le profil de ${profile.name}.</p>
            <button type="button" class="btn btn-secondary" data-action="import">${icon("download")}Reprendre mes données de Forge</button>
            <input type="file" accept=".json,application/json" hidden />
            <p class="error" role="alert" hidden></p>
          </section>
        </div>
        <div class="stack">
          ${snapshots.length > 0 && html`
            <section class="card">
              <div class="card-title"><h2>Copies de sécurité</h2>
              <p class="muted">Faites toutes seules avant chaque import ou effacement. Elles restent sur cet appareil : elles ne remplacent pas un export.</p></div>
              ${rows(snapshots.map((s) => row({ lead: icon("copy"), title: s.reason, note: formatDateTime(s.createdAt), action: "snapshot", data: { id: s.id }, end: "next" })))}
            </section>`}
          <section class="card">
            <h2>Sur cet appareil</h2>
            <p class="muted">${persisted
              ? "Le navigateur protège tes données : il ne les effacera pas de lui-même."
              : "Tes données sont enregistrées, mais le navigateur peut les effacer s’il manque de place. Installe l’app et exporte régulièrement."}</p>
            <button type="button" class="btn btn-quiet is-danger" data-action="erase">Tout effacer</button>
          </section>
        </div>
      </div>`,
    actions: {
      async export() {
        if (!(await exportBackup())) return;
        showToast("Sauvegarde créée");
        refresh();
      },
      import: (button) => button.closest(".card").querySelector("input").click(),
      async snapshot(el) {
        const snapshot = snapshots.find((s) => s.id === el.dataset.id);
        const content = summarize(snapshot.backup.data);
        const choice = await openSheet({
          title: snapshot.reason,
          body: html`
            <p class="muted">Copie du ${formatDateTime(snapshot.createdAt)}. ${content.people.map((p) => `${p.name} : ${plural(p.sessions, "séance")}`).join(", ")}.</p>
            <div class="sheet-actions">
              <button type="button" class="btn btn-primary" data-action="restore">Revenir à cette copie</button>
              <button type="button" class="btn btn-secondary" data-action="download">${icon("upload")}Exporter cette copie</button>
              <button type="button" class="btn btn-quiet is-danger" data-action="remove">Supprimer cette copie</button>
            </div>`,
          actions: { restore: (_, close) => close("restore"), download: (_, close) => close("download"), remove: (_, close) => close("remove") },
        });
        if (choice === "download") await downloadSnapshot(snapshot.id);
        if (choice === "restore" && (await confirmSheet({ title: "Revenir à cette copie ?", text: "Les données actuelles seront remplacées. Elles sont elles aussi gardées en copie juste avant.", confirm: "Revenir à cette copie", danger: true }))) {
          await restoreSnapshot(snapshot.id);
          await reloadEverything("Copie restaurée");
        }
        if (choice === "remove" && (await confirmSheet({ title: "Supprimer cette copie ?", text: "Elle ne pourra pas être récupérée. Tes données actuelles ne changent pas.", confirm: "Supprimer la copie", danger: true }))) {
          await deleteSnapshot(snapshot.id);
          refresh();
        }
      },
      async erase() {
        const first = await confirmSheet({ title: "Tout effacer ?", text: "Les séances, les programmes et les réglages de Mao ET de Jade seront effacés de cet appareil.", confirm: "Continuer", danger: true });
        if (!first) return;
        const second = await confirmSheet({ title: "Dernière vérification", text: "Une copie de sécurité reste sur cet appareil, mais elle disparaît si tu supprimes l’app.", confirm: "Effacer toutes les données", danger: true });
        if (!second) return;
        await eraseAll();
        await reloadEverything("Données effacées");
      },
    },
    mount(root) {
      for (const input of root.querySelectorAll('input[type="file"]')) input.addEventListener("change", async () => {
        const error = input.parentElement.querySelector(".error");
        const [file] = input.files;
        error.hidden = true;
        if (!file) return;
        try {
          if (input.closest("[data-forge]")) await importForge(file, profile);
          else await importFile(file);
        } catch (reason) {
          console.error(reason);
          error.textContent = reason.message;
          error.hidden = false;
        }
        input.value = ""; // permet de rechoisir le même fichier
      });
    },
  };
}
