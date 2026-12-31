import { build as bundle } from "esbuild";
import { dirname } from "node:path";
import { checkBundledInputs } from "./distribution.mjs";

// Zod exposes every locale through its barrel. Keep its normal English error map
// and avoid distributing unrelated translations in the self-contained lessons.
const englishValidation = {
  name: "english-validation",
  setup(build) {
    build.onLoad({ filter: /[\\/]zod[\\/]v4[\\/]locales[\\/]index\.js$/ }, ({ path }) => ({
      contents: 'export { default as en } from "./en.js"',
      resolveDir: dirname(path),
    }));
  },
};

export async function build(options) {
  const result = await bundle({
    ...options,
    metafile: true,
    plugins: [englishValidation, ...(options.plugins ?? [])],
  });
  checkBundledInputs(result.metafile);
  return result;
}
