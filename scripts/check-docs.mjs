// Offline checks for the inline Markdown links, headings and npm examples used in this project.
import { readFileSync } from "node:fs";
import { posix as path } from "node:path";
import { fileURLToPath } from "node:url";

process.chdir(fileURLToPath(new URL("../", import.meta.url)));
const read = (file) => readFileSync(file, "utf8");
const files = new Set(read(".github/release-files.txt").trim().split(/\r?\n/));
const scripts = JSON.parse(read("package.json")).scripts;
const index = "docs/experiments.md";
const indexed = new Set();
const errors = [];
const docs = new Map();
const counts = { relative: 0, anchors: 0, local: 0, external: 0, commands: 0 };
const ports = new Map([
  ["4173", ["npm start", [""]]],
  ["4188", ["npm run lesson", ["voice", "sample", "scenarios", "cancellation", "audit", "grader", "reliability", "failures", "llm", "regression", "metrics", "locations"]]],
  ["4189", ["npm run lesson:voice", ["v9", "v10", "v11"]]],
]);

// Account for duplicate headings, visible text in inline links and explicit named anchors.
function anchors(lines) {
  const result = new Set();
  for (const line of lines) {
    const heading = /^#{1,6} +(.+)$/.exec(line);
    if (heading) {
      const slug = heading[1].replace(/!?\[([^\]]+)\]\([^)]+\)/g, "$1").replace(/<[^>]+>/g, "")
        .trim().toLowerCase().replace(/[^\p{L}\p{M}\p{N}\- _]/gu, "").replaceAll(" ", "-");
      let next = slug;
      for (let i = 1; result.has(next); i++) next = slug + "-" + i;
      result.add(next);
    }
    for (const m of line.matchAll(/<a\s+(?:name|id)="([^"]+)"/g)) result.add(m[1]);
  }
  return result;
}

for (const file of files) {
  if (!file.endsWith(".md")) continue;
  const lines = read(file).split(/\r?\n/);
  let fence = "";
  const prose = lines.map((line) => {
    const marker = /^ {0,3}(`{3,}|~{3,})/.exec(line)?.[1];
    if (marker) {
      if (!fence) fence = marker;
      else if (marker.startsWith(fence)) fence = "";
      return "";
    }
    return fence ? "" : line;
  });
  if (fence) errors.push(file + " has an unclosed code fence");
  docs.set(file, { lines, prose, anchors: anchors(prose) });
}

function checkLink(file, line, href, before) {
  const fail = (what) => errors.push(file + ":" + line + " " + what);
  try {
    if (/^(?:[a-z]+:|\/\/)/i.test(href)) {
      const url = new URL(href);
      if (url.username || url.password) return fail("credentials in a URL");
      if (["127.0.0.1", "localhost"].includes(url.hostname)) {
        counts.local++;
        const spec = ports.get(url.port);
        const view = url.searchParams.get("view") || "";
        if (!spec || url.protocol !== "http:" || url.pathname !== "/" || !spec[1].includes(view)) {
          return fail("unknown local route " + href);
        }
        if (!before.includes("`" + spec[0] + "`")) fail("missing startup instructions for " + url.port);
      } else {
        if (url.protocol !== "https:") fail("use HTTPS for external references");
        counts.external++;
      }
      return;
    }
    const [raw, fragment] = href.split("#");
    const relative = decodeURIComponent(raw.split("?")[0]);
    if (relative.startsWith("/") || relative.includes("\\")) return fail("use a portable relative path");
    const target = relative ? path.join(path.dirname(file), relative).replace(/\/$/, "") : file;
    counts.relative++;
    if (!files.has(target) && ![...files].some((f) => f.startsWith(target + "/"))) fail("missing " + target);
    if (file === index) indexed.add(target);
    if (fragment && docs.has(target)) {
      counts.anchors++;
      if (!docs.get(target).anchors.has(decodeURIComponent(fragment))) fail("missing heading " + href);
    }
  } catch {
    fail("invalid Markdown URL");
  }
}

for (const [file, { lines, prose }] of docs) {
  let before = "";
  for (const [i, line] of lines.entries()) {
    for (const m of line.matchAll(/\bnpm run (?:--silent )?([\w:-]+)/g)) {
      counts.commands++;
      if (!Object.hasOwn(scripts, m[1])) errors.push(file + ":" + (i + 1) + " unknown npm script " + m[1]);
    }
    for (const m of prose[i].matchAll(/\]\(\s*([^\s)]+)\)/g)) {
      checkLink(file, i + 1, m[1], before + line.slice(0, m.index));
    }
    before += prose[i] + "\n";
  }
}
const readmes = [...docs.keys()].filter((p) => path.basename(p) === "README.md");
for (const file of readmes) {
  if (!indexed.has(file)) errors.push("Add " + file + " to " + index);
}
if (errors.length) {
  console.error(errors.join("\n"));
  process.exitCode = 1;
} else {
  console.log("Checked", docs.size, "documents and", readmes.length, "indexed READMEs", counts);
  console.log("External URLs are checked for syntax only. No network requests.");
}
