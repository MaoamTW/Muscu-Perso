/** Profil : Mao ou Jade, informations, objectif, préférences, sauvegarde. */
import { html } from "../core/dom.js";
import { isDemo } from "../core/db.js";
import { formatDate, formatNumber, setUnit, toUnit } from "../core/format.js";
import { refresh } from "../core/router.js";
import { APP_VERSION } from "../data/backup.js";
import { activeProgram, loadContext, updateProfile, updateSettings } from "../data/repo.js";
import { playGo, setSound, unlockSound } from "../ui/device.js";
import { scene } from "../ui/figures.js";
import { hasIcon, icon } from "../ui/icons.js";
import { pageHead, row, rows, segments } from "../ui/parts.js";
import { openSheet } from "../ui/sheet.js";
import { bindSteppers, stepper } from "../ui/stepper.js";
import { showToast } from "../ui/toast.js";
import { openDemo, quitDemo } from "./actions.js";
import { readBodyWeight } from "./goal.js";

export async function profilePage() {
  const { profile, settings } = await loadContext();
  const program = await activeProgram(profile);
  const goalIcon = `goal-${program?.objectiveId}`;
  return {
    title: "Profil",
    body: html`
      ${scene("profil")}
      ${pageHead({ title: "Profil", note: "Ton espace personnel" })}
      <div class="columns">
        <div class="stack">
          <section class="card identity">
            <span class="avatar is-big" aria-hidden="true">${profile.name.charAt(0)}</span>
            <div class="card-title"><h2>${profile.name}</h2><p class="muted">${program ? program.name : "Pas encore d’objectif"}</p></div>
            <button type="button" class="btn btn-small" data-action="openProfile">Changer</button>
          </section>
          <form class="card" id="info" novalidate>
            <h2>Informations</h2>
            <div class="pair">
              <label class="field"><span>Prénom</span><input name="name" value="${profile.name}" maxlength="30" autocomplete="given-name" autocapitalize="words" enterkeyhint="done" /></label>
              <label class="field"><span>Poids (${profile.unit})</span><input name="weight" inputmode="decimal" value="${profile.bodyWeightKg ? formatNumber(toUnit(profile.bodyWeightKg)) : ""}" autocomplete="off" enterkeyhint="done" /></label>
            </div>
            <div class="field"><span>Unité</span>${segments("unit", [["kg", "kg"], ["lb", "lb"]], profile.unit, "Unité")}</div>
            <button type="submit" class="btn btn-primary">Enregistrer</button>
          </form>
          <section class="card">
            ${rows([
              row({ lead: icon(hasIcon(goalIcon) ? goalIcon : "target"), title: "Mon objectif", note: program?.name ?? "Non défini", href: "/objectif" }),
              row({ lead: icon("shield"), title: "Sauvegarde et données", note: settings.lastExportAt ? `Dernière sauvegarde le ${formatDate(settings.lastExportAt)}` : "Aucune sauvegarde pour l’instant", href: "/profil/sauvegarde" }),
              row({ lead: icon("phone"), title: "Installer sur le téléphone", note: "iPhone et Android", action: "install", end: "next" }),
            ])}
          </section>
        </div>
        <div class="stack">
          <section class="card" data-goal>
            <h2>Objectif de la semaine</h2>
            ${stepper({ name: "weeklyGoal", label: "Séances par semaine", value: profile.weeklyGoal ?? 0, max: 14 })}
            <p class="muted small">À 0, l’app suit le rythme conseillé par ton programme${program?.perWeek ? ` (${program.perWeek})` : ""}.</p>
          </section>
          <section class="card" data-workout>
            <h2>Préférences</h2>
            <div class="field"><span>Son : bips, tic du minuteur et boutons</span>${segments("sound", [["on", "Activé"], ["off", "Coupé"]], settings.sound ? "on" : "off", "Son")}</div>
            ${profile.unit === "kg" && html`<div class="field"><span>Écart des boutons de poids</span>${segments("step", [1, 1.25, 2.5, 5].map((v) => [v, `${formatNumber(v)} kg`]), settings.weightStep, "Écart des boutons de poids")}</div>`}
            ${stepper({ name: "restDefaultSec", label: "Repos proposé dans un nouveau programme", unit: "s", value: settings.restDefaultSec, step: 15, max: 900 })}
          </section>
          <section class="card">
            <h2>Données d’exemple</h2>
            <p class="muted">Pour découvrir l’app remplie. Elles sont rangées à part et ne touchent pas à tes vraies séances.</p>
            <button type="button" class="btn btn-secondary" data-action="demo">${isDemo() ? "Quitter l’exemple" : "Voir l’exemple"}</button>
          </section>
          <p class="muted small">Muscu perso, version ${APP_VERSION}</p>
        </div>
      </div>`,
    actions: {
      demo: () => (isDemo() ? quitDemo() : openDemo()),
      install: showInstallHelp,
      async unit(el) {
        await updateProfile(profile.id, { unit: el.dataset.value });
        refresh();
      },
      async step(el) {
        await updateSettings({ weightStep: Number(el.dataset.value) });
        refresh();
      },
      async sound(el) {
        const on = el.dataset.value === "on";
        setSound(on);
        unlockSound();
        await updateSettings({ sound: on });
        playGo(); // fait entendre le résultat (rien si le son est coupé)
        refresh();
      },
    },
    mount(root) {
      bindSteppers(root.querySelector("[data-goal]"), (_, value) => updateProfile(profile.id, { weeklyGoal: value || null }));
      bindSteppers(root.querySelector("[data-workout]"), (name, value) => updateSettings({ [name]: value ?? 90 }));
      root.querySelector("#info").addEventListener("submit", async (event) => {
        event.preventDefault();
        const { name, weight } = event.target.elements;
        try {
          setUnit(profile.unit);
          if (!name.value.trim()) throw new Error("Écris ton prénom");
          await updateProfile(profile.id, { name: name.value.trim(), bodyWeightKg: readBodyWeight(weight.value) });
          showToast("Profil enregistré");
          refresh();
        } catch (error) {
          showToast(error.message);
        }
      });
    },
  };
}

const showInstallHelp = () => openSheet({
  title: "Installer sur le téléphone",
  body: html`
    <h3>iPhone</h3>
    <ol class="steps"><li>Ouvre l’adresse de l’app dans Safari.</li><li>Touche le bouton Partager.</li><li>Choisis « Sur l’écran d’accueil ».</li></ol>
    <h3>Android</h3>
    <ol class="steps"><li>Ouvre l’adresse de l’app dans Chrome.</li><li>Touche le menu aux trois points.</li><li>Choisis « Installer l’application ».</li></ol>
    <p class="muted">Installe-la avant ta première vraie séance : sur iPhone, l’app installée a son propre stockage, séparé de Safari.</p>`,
});
