/* Run after ANY change to the site:   node tools/bump.js
   It gives app.css, app.js and data.js a ?v= fingerprint taken from their contents, puts those addresses
   in index.html, teacher.html and sw.js, and sets the service worker's VERSION. Students' phones then
   download only the files that really changed. The site checks (tests/smoke.js) fail if you forget. */
const fs = require("fs"), path = require("path"), crypto = require("crypto");
const ROOT = path.join(__dirname, "..");
const FILES = ["app.css", "app.js", "data.js"];
const read = f => fs.readFileSync(path.join(ROOT, f), "utf8");
const hash = s => crypto.createHash("sha1").update(s).digest("hex").slice(0, 10);
const v = {}; FILES.forEach(f => v[f] = hash(read(f)));
const esc = f => f.replace(".", "\\.");
let changed = [];
for (const page of ["index.html", "teacher.html", "sw.js"]) {
  let s = read(page), before = s;
  FILES.forEach(f => { s = s.replace(new RegExp(esc(f) + "\\?v=[\\w]+", "g"), f + "?v=" + v[f]); });
  if (page === "sw.js") {
    const all = hash(read("index.html") + read("manifest.webmanifest") + FILES.map(f => v[f]).join());
    s = s.replace(/const VERSION = "fount-alevel-[^"]*";/, `const VERSION = "fount-alevel-${all}";`);
  }
  if (s !== before) { fs.writeFileSync(path.join(ROOT, page), s); changed.push(page); }
}
module.exports = v;
if (require.main === module) console.log(changed.length ? "Updated " + changed.join(", ") : "Already up to date", FILES.map(f => `${f}?v=${v[f]}`).join("  "));
