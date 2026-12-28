#!/usr/bin/env node
// Makes a copy of ./public in ./dist-hosted that loads Three.js from a CDN
// instead of ./vendor. Use it when the place you publish to prefers libraries
// from a CDN, or when you would rather not ship the 690 KB vendor file.
//
//   node tools/make-hosted.mjs
//
// Everything else is copied as it is: there is no bundling or minifying.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const src = path.join(root, "public"), out = path.join(root, "dist-hosted");
const CDN = "https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.min.js";

fs.rmSync(out, { recursive: true, force: true });
fs.cpSync(src, out, { recursive: true, filter: (p) => !p.includes(path.join("public", "vendor")) });
fs.writeFileSync(
  path.join(out, "js/lib/three.js"),
  `// Three.js r170, pinned, loaded from a CDN. Every other module imports Three.js from this file.\nexport * from "${CDN}";\n`,
);
const files = [];
(function walk(dir) { for (const f of fs.readdirSync(dir, { withFileTypes: true })) f.isDirectory() ? walk(path.join(dir, f.name)) : files.push(path.relative(out, path.join(dir, f.name))); })(out);
console.log(`dist-hosted: ${files.length} files`);
for (const f of files.sort()) console.log("  " + f);
