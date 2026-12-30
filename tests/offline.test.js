import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";

const root = new URL("../", import.meta.url);
const listed = [...readFileSync(new URL("service-worker.js", root), "utf8").match(/const FILES = \[([\s\S]*?)\];/)[1].matchAll(/"(.+?)"/g)].map((m) => m[1]);

test("hors ligne : tous les fichiers de l'app sont dans la liste", () => {
  for (const folder of ["css", "js", "icons", "images"]) {
    for (const file of readdirSync(new URL(folder, root), { recursive: true })) {
      if (/\.(js|css|svg|png|webp)$/.test(file) && !file.startsWith("exercices")) assert.ok(listed.includes(`${folder}/${file}`), `${folder}/${file} manque dans service-worker.js`);
    }
  }
});

test("hors ligne : aucun fichier de la liste ne manque sur le disque", () => {
  for (const file of listed) assert.ok(existsSync(new URL(file, root)), file);
});
