// Copie Geist (variable) dans la coquille : l'écran de démarrage doit fonctionner hors ligne.
const fs = require("fs");
const path = require("path");
const src = path.resolve(__dirname, "../../node_modules/@fontsource-variable/geist/files");
const out = path.resolve(__dirname, "../splash/fonts");
fs.mkdirSync(out, { recursive: true });
fs.copyFileSync(path.join(src, "geist-latin-wght-normal.woff2"), path.join(out, "geist.woff2"));
for (const f of ["plex-400.woff2", "plex-600.woff2"]) fs.rmSync(path.join(out, f), { force: true });
console.log("polices copiées");
