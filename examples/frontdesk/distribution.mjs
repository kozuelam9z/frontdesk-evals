// Distribution checks are local. The simulator and historical policies never depend on them.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

const read = (file) => readFileSync(file, "utf8");
const json = (file) => JSON.parse(read(file));
const licenses = new Map([
  ["react", "MIT"],
  ["react-dom", "MIT"],
  ["scheduler", "MIT"],
  ["zod", "MIT"],
  ["lucide-react", "ISC"],
  ["@fontsource-variable/dm-sans", "OFL-1.1"],
  ["esbuild", "MIT"],
]);

// Catch bundled transitive dependencies as well as direct imports.
export function checkBundledInputs(meta) {
  for (const file of Object.keys(meta.inputs)) {
    const pkg = file.replaceAll("\\", "/").split("node_modules/").at(-1);
    if (!file.replaceAll("\\", "/").includes("node_modules/")) continue;
    const name = pkg.split("/").slice(0, pkg.startsWith("@") ? 2 : 1).join("/");
    assert.ok(licenses.has(name), "Review the license before bundling " + name);
  }
}

export function credits() {
  const upstream = json("upstream.json");
  for (const [path, id] of Object.entries(upstream.blobs)) {
    const data = readFileSync(path);
    const blob = createHash("sha1").update("blob " + data.length + "\0").update(data).digest("hex");
    assert.equal(blob, id, "Review changed upstream file and attribution: " + path);
  }
  const lock = json("package-lock.json").packages;
  const parts = [
    "Frontdesk by Connie Lam | Apache-2.0\n" +
    "Unmodified call checks in src/engine and src/report, with the upstream license.\n" +
    "Source: https://github.com/" + upstream.repo + "/tree/" + upstream.commit + "\n" +
    "Synthetic sample calls rendered locally with Kokoro-82M (af_heart and am_michael).\n" +
    "No model weights. Voice provenance: https://huggingface.co/hexgrad/Kokoro-82M\n" +
    "Lucide includes Feather-derived icons. The combined license follows in full.\n" +
    "The Latin DM Sans WOFF2 is embedded unchanged. Zod is bundled with English messages.\n" +
    "These notices cover the distribution as a whole. See CREDITS.md for scope.",
    "LICENSE\n" + read("LICENSE"),
  ];
  for (const [name, license] of licenses) {
    const dir = "node_modules/" + name;
    const pkg = json(dir + "/package.json");
    assert.equal(pkg.name, name);
    assert.equal(pkg.version, lock[dir].version, "Run npm ci to reinstall " + name);
    assert.equal(lock[dir].license, license, "Review license change for " + name);
    const file = dir + (name === "esbuild" ? "/LICENSE.md" : "/LICENSE");
    const contents = read(file);
    assert.ok(contents.trim(), "Missing license text for " + name);
    parts.push(name + "@" + pkg.version + " | " + file + "\n" + contents);
  }
  const text = parts.join("\n\n").replaceAll("\r\n", "\n");
  assert.ok(!text.includes("*/") && !/<\/script/i.test(text), "Review notice escaping");
  return text;
}

export function noticeBlock(text) {
  return '<script id="third-party-notices" type="text/plain">\n' + text + '\n</script>';
}

// Comparison mode never replaces a stale or missing release artifact.
export function emit(file, content) {
  if (process.argv[2] === "--check-dist") {
    const actual = readFileSync(file);
    assert.ok(actual.equals(Buffer.from(content)), "Rebuild with npm run build: " + file);
    console.log("Verified " + file);
  } else {
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, content);
  }
}
