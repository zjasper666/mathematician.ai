# Mathematician.ai

This guide applies to the public repository. Start with the [project map](README.md) and [contribution guide](CONTRIBUTING.md). Keep each change focused on one visitor need or one research correction.

## Run and test locally

Use Node.js 24 and npm. Data scripts require Python 3.10 or newer.

1. Run `npm ci` from the repository root.
2. Run `npm run dev` and open [the local preview](http://127.0.0.1:4173). Restart the command after edits. The build embeds assets and data, so edit the source files and leave `dist/` alone.
3. Run `npm test` before submitting. It runs the browser DOM tests, rebuilds the site and tests the Worker. Add a regression test for a bug when practical.

## Change the website

- Keep every breakthrough visible by default on phones and desktops. Separate results visually. Show the date, status, model, organization and human contributions before expansion. Check search, filters, keyboard navigation and links to individual entries.
- For navigation changes, check the homepage and a blog post. `scripts/build.mjs` derives the blog header from `public/index.html`. For Medium import changes, check links, images and the fallback when the feed is unavailable.
- Test feedback locally with synthetic submissions. The preview stores them in memory. Keep submissions private and out of the public edition, logs, fixtures, screenshots and pull requests. Treat submitted text and links as untrusted.

## Propose a research update

1. Look for an existing problem and timeline entry in `public/tracker.json`. Preserve IDs, links and prior milestones. Add dated follow-ups for revisions, independent checks, corrections and withdrawals. Keep all seven Millennium problems together and exotic 4-spheres separate.
2. Follow social posts and catalog entries to primary sources. Cite a dated HTTPS link to the paper, proof archive, independent check or official decision. State the exact result, assumptions and what remains open. Credit models, providers and human roles only where documented.
3. Distinguish a claim, partial result, formal verification, independent review and prize decision. A Lean build checks the encoded statement. Explain who checked that it matches the mathematical claim. Leave `discovery` false for an unverified claim.
4. Propose the smallest relevant JSON diff. Check related entries in `public/research.json`. Preserve review history and unrelated scores. Leave `openaiMath` and `.github/edition.json` to the publisher.

For [OpenAI Math](https://github.com/openai/math), save a local copy of the [live edition](https://mathematician.ai/edition.json) as `edition.json` and run `python3 scripts/openai_math.py edition.json`. Review the changes since the recorded commit, including revised papers within existing families. Check the release history, preprints, Lean scope and independent checks before proposing a milestone.

For benchmark work, read [DATA.md](DATA.md) before running `npm run refresh`. It rewrites `public/ranks.json`. Check model versions, effort settings, dates and ties. Compare scores within a benchmark and distinguish evaluation dates from model release dates.

## Submit for review

Open a focused pull request to `main` using the [PR template](.github/PULL_REQUEST_TEMPLATE.md). Include the visitor impact, checks run and any gaps. Include before and after screenshots for visual changes. Keep credentials, production configuration and private data out of Git.

Jasper's merges start deployment checks. Research publication is separate. Use the [live version](https://mathematician.ai/version.json) to verify the deployed code and edition. A daily data update can put GitHub ahead of the deployed code commit.
