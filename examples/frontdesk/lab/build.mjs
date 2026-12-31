import { build } from "../english-build.mjs";
import { credits, emit, noticeBlock } from "../distribution.mjs";
import { execFileSync, spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
process.chdir(fileURLToPath(new URL("../../../", import.meta.url)));

const base = "examples/frontdesk/";
const lesson = process.argv.includes("--restaurant");
const folder = lesson ? "restaurant/" : "";
async function bundle(file, platform, define = {}) {
  const result = await build({
    entryPoints: [base + "lab/" + file],
    bundle: true,
    write: false,
    target: "es2022",
    charset: "utf8",
    tsconfig: "tsconfig.json",
    platform,
    define,
    minify: platform === "browser",
    legalComments: "inline",
  });
  return result.outputFiles[0].text;
}

const exercise = new Map([
  ["--scenarios", "scenarios"],
  ["--locations", "locations"],
  ["--failures", "failures"],
  ["--grader", "grader"],
  ["--metrics", "metrics"],
  ["--reliability", "reliability"],
  ["--regression", "regression"],
  ["--cancel", "cancellation"],
  ["--audit", "audit"],
  ["--llm", "live"],
  ["--c1-five", "live/c1"],
  ["--v4", "live/v4"],
  ["--v5", "live/v5"],
  ["--v6", "live/v6"],
  ["--v7", "live/v7"],
  ["--v8", "live/v8"],
  ["--v9", "live/v9"],
  ["--v10", "live/v10"],
  ["--v11", "live/v11"],
]).get(process.argv[3]);
if (lesson && exercise) {
  const cli = await bundle("restaurant/" + exercise + "/cli.ts", "node");
  // A regression is a reported check failure. Preserve its exit status without a second stack trace.
  const result = spawnSync(process.execPath, ["--input-type=commonjs", "-", ...process.argv.slice(4)], {
    input: cli,
    stdio: ["pipe", "inherit", "inherit"],
  });
  if (result.error) throw result.error;
  process.exit(result.status ?? 1);
}
const sample = lesson && process.argv.includes("--sample");
const program = await bundle(folder + (sample ? "sample.ts" : "checks.ts"), "node");
execFileSync(process.execPath, ["--input-type=commonjs"], {
  input: program,
  stdio: ["pipe", "inherit", "inherit"],
});
if (sample || process.argv.includes("--test")) process.exit(0);

const read = (file) => readFileSync(file, "utf8");
const font = readFileSync(
  "node_modules/@fontsource-variable/dm-sans/files/dm-sans-latin-standard-normal.woff2"
).toString("base64");
const css =
  read(base + "lab/style.css").replace("__FONT__", font) +
  (lesson ? read(base + "lab/restaurant/style.css") : "");
// Run the Node grader at build time so the offline page needs no Node APIs or cached report.
const define = {};
if (lesson) {
  define.__R01_AUDIO__ = JSON.stringify(readFileSync(base + "audio/line-04.mp3").toString("base64"));
  define.__GRADER_REPORT__ = execFileSync(process.execPath, ["--input-type=commonjs", "-", "--embed"], {
    input: await bundle("restaurant/grader/cli.ts", "node"),
    encoding: "utf8",
  });
  for (const round of ["v4", "v5", "v6", "v7", "v8", "v10", "v11"]) {
    define["__" + round.toUpperCase() + "_REPORT__"] = execFileSync(process.execPath, ["--input-type=commonjs", "-", "--embed"], {
      input: await bundle("restaurant/live/" + round + "/cli.ts", "node"),
      encoding: "utf8",
    });
  }
}
const js = (await bundle(folder + "App.tsx", "browser", define)).replace(/<\/script/gi, "<\\/script");
const output = lesson ? "reports/restaurant.html" : base + "dist/IntentLab.html";
emit(
  output,
  [
    "<!doctype html><html lang='en'><meta charset='utf-8'><meta name='viewport' content='width=device-width,initial-scale=1'>",
    "<title>Frontdesk · " +
      (lesson ? "Restaurant booking · text and voice" : "Did the booking match the call?") +
      "</title><link rel='icon' href='data:,'><style>",
    css,
    "</style><body><div id='app'></div><noscript>Enable JavaScript to run the local cases.</noscript><script>",
    js,
    "</script>",
    noticeBlock(credits()),
    "</body></html>",
  ].join("\n")
);
if (process.argv[2] !== "--check-dist") console.log("Built " + output);
