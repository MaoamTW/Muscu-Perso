/** families.js : les grandes parties du corps, pour ranger les listes. Repris de Forge, sans les couleurs. */
export const FAMILIES = [
  { id: "poitrine", label: "Poitrine et épaules", short: "Poitrine", groups: ["Pectoraux", "Épaules"] },
  { id: "dos", label: "Dos", short: "Dos", groups: ["Dos"] },
  { id: "bras", label: "Bras", short: "Bras", groups: ["Bras"] },
  { id: "abdos", label: "Abdos", short: "Abdos", groups: ["Abdominaux"] },
  { id: "jambes", label: "Jambes et fessiers", short: "Jambes", groups: ["Jambes", "Fessiers"] },
  { id: "cardio", label: "Cardio et mobilité", short: "Cardio", groups: ["Cardio", "Mobilité"] },
];

export const familyOf = (muscle) => FAMILIES.find((family) => family.groups.includes(muscle)) ?? null;
/** Noms courts, sans doublon, dans l'ordre fixe : ["Poitrine", "Dos"]. */
export const familyNames = (muscles) => FAMILIES.filter((family) => muscles.some((m) => family.groups.includes(m))).map((f) => f.short);
