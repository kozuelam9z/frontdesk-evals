# Credits and reuse

Frontdesk is an evaluation project by Connie Lam. The [Apache 2.0 license](LICENSE) covers the original project code, documentation, diagrams and fictional exercises to the extent the contributors hold those rights. Third-party components keep their own terms. The scope of the recorded examples is described below.

## Code and distribution

| Material | Source and scope | What to preserve |
| --- | --- | --- |
| Call checks | [Pinned source revision](https://github.com/DevanshuNEU/overhear/tree/589025f1a0b3db35b06a43fe4a90ee39d862f3c6) for `src/engine/` and `src/report/`. The [manifest](upstream.json) records the upstream license and all 36 source files. | The original [license](LICENSE), origin and attribution. See [Apache 2.0 section 4](https://www.apache.org/licenses/LICENSE-2.0) when distributing changes. |
| User interface | React and React DOM 19.2.8, Scheduler 0.27.0, Zod 4.6.7. The web builds select the English Zod messages. | MIT copyright and permission notices. |
| Icons | [Lucide React](https://lucide.dev/license) 1.48.0, including icons derived from Feather. | Lucide ISC and the accompanying MIT notice for Feather. |
| Typography | DM Sans from `@fontsource-variable/dm-sans` 5.3.1. The web pages embed the original Latin variable WOFF2. | Font copyright and [SIL Open Font License 1.1](https://openfontlicense.org/open-font-license-official-text/). The font retains its own license. |
| Build tools | esbuild 0.28.2 compiles and bundles the app. TypeScript and the declaration packages are development dependencies. | The MIT notice for esbuild is included. The compiler executables and dependency directories stay outside the release. |

The [full license texts](examples/frontdesk/THIRD_PARTY.txt) come from the installed packages and the project license. Each HTML page carries them in a non-executable text block. Each bundled Node tool carries them in a trailing comment. Keep these notices with copies, including standalone downloads.

Run `npm ci` and then `npm run verify:dist` on a clean checkout. It checks the source pins, compares the five shipped files and their notices, and flags an unreviewed package in a bundle. To regenerate the distribution, use [the build instructions](GUIDE.md#installation-and-builds).

## Speech and recordings

- **Sample calls.** The [19 scripted lines](examples/frontdesk/audio/lines.json) were rendered locally with [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M) using [af_heart and am_michael](https://huggingface.co/hexgrad/Kokoro-82M/blob/main/VOICES.md). They are synthetic performances of fictional calls. The model card identifies the weights as Apache 2.0. The release contains the rendered MP3s and no voice packs, model weights or claim to a speaker's identity.
- **Speech study.** [V9](examples/frontdesk/lab/restaurant/live/v9/README.md) compares five scripted utterances with a transcription path. The repository preserves the study evidence and selected observations. The original microphone files and the private recording archive stay outside it.
- **Optional local recognition.** The [voice setup](examples/frontdesk/lab/restaurant/README.md#reproduce-on-a-new-computer) installs [faster-whisper](https://github.com/SYSTRAN/faster-whisper) and separately downloads [small.en](https://huggingface.co/Systran/faster-whisper-small.en). Both projects identify their licenses as MIT. Those packages, model files and any browser-provided voices are separate from these downloads.

## Research data and model outputs

- **Scenarios.** The restaurant fixtures, example guests, simulated reservations and [practice dialogue](examples/frontdesk/lab/restaurant/scenarios/README.md) are fictional. The [source index](examples/frontdesk/lab/restaurant/scenarios/sources.json) links to surveys, policies and reports that informed the exercises. Linked publications remain with their respective owners.
- **Recorded trials.** OpenAI and Anthropic models generated decisions and replies for [scripted cases](examples/frontdesk/lab/restaurant/live/README.md). The project preserves model labels, errors, grading decisions and aggregate results for evaluation. The English first-round copy changes one reviewer annotation. It retains the original grades. These are simulated actions. Check any factual claim independently before relying on it.
- **Reuse.** The project license grants only rights the contributors can grant. It cannot guarantee exclusive rights in model output or grant rights in third-party materials. For provider terms, see the [OpenAI Services Agreement](https://openai.com/policies/services-agreement/), [publication policy](https://openai.com/policies/sharing-publication-policy/) and [Anthropic Commercial Terms](https://www.anthropic.com/legal/commercial-terms). Your own live runs use your provider account and its terms.
