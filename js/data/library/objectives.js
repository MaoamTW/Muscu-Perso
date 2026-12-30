/**
 * objectives.js — Catalogue des objectifs proposés à l'onboarding.
 * Liste alignée sur les 16 catégories validées pour la gestion des programmes.
 * Chaque objectif a un programme correspondant défini dans
 * js/data/programTemplates.js et généré par js/engine/programGenerator.js.
 */
export const OBJECTIVE_GROUPS = [
  {
    title: "Objectifs physiologiques",
    items: [
      { id: "prise-masse", label: "Prise de masse", hint: "Développer ta musculature" },
      { id: "force", label: "Force", hint: "Augmenter tes performances" },
      { id: "cardio", label: "Cardio", hint: "Améliorer ton endurance cardiaque" },
      { id: "endurance", label: "Endurance", hint: "Tenir plus longtemps à l’effort" },
      { id: "seche", label: "Sèche", hint: "Réduire ton taux de masse grasse" },
      { id: "hypertrophie", label: "Hypertrophie", hint: "Prendre du volume musculaire" },
      { id: "recomposition", label: "Recomposition corporelle", hint: "Perdre du gras et gagner du muscle" },
      { id: "mobilite", label: "Mobilité", hint: "Améliorer ton amplitude de mouvement" },
      { id: "souplesse", label: "Souplesse", hint: "Gagner en aisance et en flexibilité" },
      { id: "recuperation", label: "Récupération", hint: "Optimiser ton repos et ta progression" },
    ],
  },
  {
    title: "Objectifs par split",
    items: [
      { id: "full-body", label: "Full Body", hint: "Tout le corps" },
      { id: "haut-du-corps", label: "Haut du corps", hint: "Pectoraux, dos, épaules, bras" },
      { id: "bas-du-corps", label: "Bas du corps", hint: "Cuisses, fessiers, mollets" },
      { id: "push", label: "Push", hint: "Pectoraux, épaules, triceps" },
      { id: "pull", label: "Pull", hint: "Dos, biceps" },
      { id: "legs", label: "Legs", hint: "Jambes, fessiers, mollets" },
    ],
  },
];

export function findObjectiveById(id) {
  for (const group of OBJECTIVE_GROUPS) {
    const found = group.items.find((item) => item.id === id);
    if (found) return found;
  }
  return null;
}
