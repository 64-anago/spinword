const fs = require("node:fs");
const crypto = require("node:crypto");
const path = require("node:path");
const hash = crypto.createHash("sha256");
function visit(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true }).sort((a,b) => a.name.localeCompare(b.name))) {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) visit(file);
    else { hash.update(file); hash.update(fs.readFileSync(file)); }
  }
}
visit("app");
visit("lib");
visit("public/icons");
hash.update(fs.readFileSync("public/manifest.webmanifest"));
const file = "public/sw.js";
const source = fs.readFileSync(file, "utf8");
hash.update(source.replace(/spin-word-shell-[a-z0-9]+/g, "spin-word-shell-VERSION"));
fs.writeFileSync(file, source.replace(/spin-word-shell-[a-z0-9]+/, "spin-word-shell-" + hash.digest("hex").slice(0, 16)));
