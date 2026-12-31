import { build } from "./english-build.mjs";
import { readFileSync } from "node:fs";
import { credits, emit, noticeBlock } from "./distribution.mjs";
import { fileURLToPath } from "node:url";
process.chdir(fileURLToPath(new URL("../..", import.meta.url)));
const p = "examples/frontdesk/";
const out = p + "dist/";
const notices = credits();
const opts = {
  target: "es2022",
  charset: "utf8",
  bundle: true,
  legalComments: "inline",
  tsconfig: "tsconfig.json",
};
for (const [source, target] of [
  ["server.ts", "server"],
  ["eval/cli.ts", "eval"],
  ["tests/all.ts", "test"],
]) {
  const tool = await build({
    ...opts,
    entryPoints: [p + source],
    platform: "node",
    format: "esm",
    outfile: out + target + ".mjs",
    minify: true,
    write: false,
  });
  emit(out + target + ".mjs", tool.outputFiles[0].text + "/*\n" + notices + "\n*/\n");
}
const audio = JSON.parse(readFileSync(p + "audio/lines.json", "utf8"));
const samples = Object.fromEntries(
  Object.entries(audio).map(([text, file]) => [text, readFileSync(p + "audio/" + file).toString("base64")])
);
const web = await build({
  ...opts,
  define: { SAMPLE_AUDIO: JSON.stringify(samples) },
  entryPoints: [p + "ui/App.tsx"],
  platform: "browser",
  format: "iife",
  minify: true,
  write: false,
});
const script = web.outputFiles[0].text.replace(/<\/script/gi, "<\\/script");
const font = readFileSync(
  "node_modules/@fontsource-variable/dm-sans/files/dm-sans-latin-standard-normal.woff2"
).toString("base64");
const css = readFileSync(p + "ui/style.css", "utf8").replace("__FONT__", font);
emit(p + "THIRD_PARTY.txt", notices);
emit(
  out + "Frontdesk.html",
  `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Frontdesk · Can you trust the booking?</title><link rel="icon" href="data:,"><style>${css}</style></head><body><div id="app"></div><noscript>Open this file in a browser with JavaScript enabled.</noscript><script>${script}</script>${noticeBlock(notices)}</body></html>`
);
// One command builds both offline pages, all three Node tools and the notices.
await import("./lab/build.mjs");
