// Check the portable English evidence even in a checkout without the private original.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, lstatSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../../", import.meta.url));
const first = "examples/frontdesk/lab/restaurant/live/first-round";
const source = first + ".json";
const exported = first + ".en.json";
const read = (name) => readFileSync(join(root, name), "utf8");
const sha256 = (text) => createHash("sha256").update(text).digest("hex");

const copy = read(exported);
assert.equal(sha256(copy), "8285c89ff615d655c5636870a243a8324e6cfa0a0f17c9b7442bde1169ab52a9");
const { runs } = JSON.parse(copy);
assert.equal(runs.length, 30);
const reviewer = runs[14];
assert.deepEqual([reviewer.provider, reviewer.caseId, reviewer.repeat], ["openai", "B2", 3]);
console.log("Verified the English snapshot against its recorded digest.");

// The public archive must be usable on its own. Never read a private counterpart.
for (const file of [
  source,
  "examples/frontdesk/lab/restaurant/scenarios/holdout.json",
  "examples/frontdesk/lab/restaurant/scenarios/cases.csv",
]) {
  assert.ok(!lstatSync(join(root, file), { throwIfNoEntry: false }), "Private study file in public tree: " + file);
}

let checked = 0;
const errors = [];
function inspect(name) {
  checked++;
  const text = read(name);
  const generated = name.includes("/dist/") || name.endsWith(".html");
  // Bundled UI libraries use escaped Unicode ranges for valid element names.
  // Decode literal escapes in authored sources and encoded links and entities everywhere.
  const literal = generated ? text : text.replace(/\\u(?:\{([0-9a-fA-F]{1,6})\}|([0-9a-fA-F]{4}))/g,
    (_, long, short) => String.fromCodePoint(parseInt(long ?? short, 16)));
  const decoded = literal
    .replace(/&#(?:x([\da-f]+)|(\d+));/gi, (_, hex, decimal) =>
      String.fromCodePoint(hex ? parseInt(hex, 16) : Number(decimal)))
    .replace(/(?:%[\da-f]{2})+/gi, (bytes) => {
      try { return decodeURIComponent(bytes); } catch { return bytes; }
    });
  for (const { 0: char, index } of decoded.matchAll(/[^\x00-\x7f]/gu)) {
    const cp = char.codePointAt(0);
    if (/\p{Script=Han}/u.test(char) || (cp >= 0x3000 && cp <= 0x3002) || (cp >= 0xff01 && cp <= 0xff5e)) {
      errors.push(name + " line " + decoded.slice(0, index).split("\n").length);
      break;
    }
  }
}
function scan(dir) {
  for (const item of readdirSync(join(root, dir), { withFileTypes: true })) {
    if (item.name.startsWith(".") || item.name === "node_modules" || item.name === "reports") continue;
    const name = dir ? dir + "/" + item.name : item.name;
    if (item.isDirectory()) {
      if (dir || ["examples", "src", "retrospective", "docs", "scripts"].includes(name)) scan(name);
    } else if (item.isFile() && (name === "LICENSE" || /\.(md|tsx?|mjs|js|py|css|txt|json|html|svg|csv|ya?ml)$/.test(name))) {
      inspect(name);
    }
  }
}
scan("");
scan(".github");
inspect(".gitignore");
const lesson = "reports/restaurant.html";
const built = existsSync(join(root, lesson));
if (built) inspect(lesson);
assert.deepEqual(errors, [], "Unexpected text in the English edition\n" + errors.join("\n"));
console.log("English text check passed across", checked, built ? "files including the built lesson." : "files.");
