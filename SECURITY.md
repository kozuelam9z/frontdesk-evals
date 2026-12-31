# Reporting a security issue

Report exposures of API keys, recordings, transcripts or private evaluation data in private. The same applies to unintended access to a local server or a booking action that could affect an actual guest. A grading disagreement in a fictional case can use the public bug form.

## Private contact

1. When the repository offers **Security → Report a vulnerability**, use [GitHub’s private reporting form](https://docs.github.com/en/code-security/how-tos/report-and-fix-vulnerabilities/report-privately).
2. If the form is unavailable, use the **Email** link on [Connie Lam’s contact page](https://askconnie.vercel.app/). Address the subject to **Frontdesk security**. Use email directly and keep private details out of the site chat.
3. Include the affected revision, operating system, component, expected boundary and observed effect. A short synthetic example is useful. Leave out working credentials, customer data, personal audio, raw provider responses and private answer keys.

The maintainer will review the report privately, request a minimal reproduction if needed and coordinate a fix and disclosure with the reporter. Please keep sensitive details out of public issues, pull requests and CI logs.

## Scope and safe testing

- Start with the latest source and bundled files. Include the exact revision if you are reviewing a historical snapshot. Historical experiments are preserved for comparison.
- Use the simulated restaurant and fictional records. Reproduce problems on a local copy you control. Keep the demo on loopback.
- The [offline checks](GUIDE.md#installation-and-builds) do not need provider credentials. Keep local secrets, microphone captures and generated reports outside commits. If a key was exposed, revoke it through the provider and replace it before using it again.
