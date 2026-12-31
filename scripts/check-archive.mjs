// Run on the extracted source before installing dependencies. Never read undeclared files.
import assert from "node:assert/strict";
import { lstatSync, readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

process.chdir(fileURLToPath(new URL("../", import.meta.url)));
const list = ".github/release-files.txt";
assert(lstatSync(".github").isDirectory() && lstatSync(list).isFile(), "Unsafe manifest");
const approved = readFileSync(list, "utf8").trimEnd().split(/\r?\n/);
const expected = new Set(approved);
assert.deepEqual(approved, [...expected].sort(), "Sort the release list and remove duplicate paths");
assert.equal(new Set(approved.map((p) => p.toLowerCase())).size, approved.length, "Path collision");

const directories = new Set();
const privateNames = /^(?:\.git|\.env.*|\.venv|\.DS_Store|node_modules|reports|__pycache__|holdout\.json|cases\.csv|first-round\.json|CLAUDE\.md|DEMO\.md|.+\.(?:pem|key|log|wav|m4a|webm|flac|mp4|ogg))$/i;
for (const file of approved) {
  const parts = file.split("/");
  assert(parts.every((item) => /^[\w.-]+$/.test(item) && !/^\.+$/.test(item) && !privateNames.test(item)), "Private or unsafe release path");
  assert(file !== "examples/frontdesk/lab/PLAN.md", "Private portfolio notes");
  if (file.endsWith(".mp3")) assert(/^examples\/frontdesk\/audio\/line-(?:0[1-9]|1[0-9])\.mp3$/.test(file), "Unreviewed sample");
  for (let i = 1; i < parts.length; i++) directories.add(parts.slice(0, i).join("/"));
}

const pending = new Set(expected);
function visit(dir) {
  for (const entry of readdirSync(dir || ".", { withFileTypes: true })) {
    const path = dir ? dir + "/" + entry.name : entry.name;
    if (entry.isDirectory()) {
      assert(directories.has(path), "Unexpected directory in archive. Run before installing in a clean extraction.");
      visit(path);
    } else {
      assert(entry.isFile() && pending.delete(path), "Unlisted file or link in release. Review " + list);
    }
  }
}
visit("");
assert.equal(pending.size, 0, "Missing release paths: " + [...pending].join(", "));

// Keep private data out of diagnostics. The full pre-publication review runs separately.
const credential = /-----BEGIN (?:[A-Z ]+ )?PRIVATE KEY-----|\b(?:sk-(?:proj-|ant-)?|gh[pousr]_|github_pat_)[A-Za-z0-9_-]{24,}/;
for (const file of approved) {
  if (file.endsWith(".mp3")) continue;
  assert(!credential.test(readFileSync(file, "utf8")), "Review possible credential in " + file);
}
console.log("Verified " + approved.length + " release paths. No symlinks or extra files.");
