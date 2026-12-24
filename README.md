# Mathematician.ai

[Visit the website](https://mathematician.ai) · [OpenAI Math archive](https://mathematician.ai/#updates/openai) · [Blog](https://mathematician.ai/blog) · [Send private feedback](https://mathematician.ai/#feedback)

How good is AI as a mathematician? Mathematician.ai follows discoveries, conjectures, public proof claims, independent checks, corrections and benchmarks. Jasper Zhang maintains the site.

## Contribute

**Pull requests are welcome across the entire website.** Improve the layout on your phone, make the charts easier to read, improve keyboard navigation, fix the blog, suggest a better way to search, repair a data importer or document a missing result. See [CONTRIBUTING.md](CONTRIBUTING.md) for details.

## Run locally

Use Node.js 24 and npm. Python 3.10 or newer is useful for refreshing data.

```sh
npm ci
npm test
npm run dev
```

Open [the local preview](http://127.0.0.1:4173). Restart the command after changing files. The preview uses memory for feedback and cached posts. It reads Jasper’s public Medium feed, falling back to the bundled article. No production credentials are needed.

## Where to start

| Area | Files |
| --- | --- |
| Design, navigation, accessibility, feedback | public/index.html, public/style.css, public/app.js |
| Discoveries and source review | public/progress.js, public/tracker.js |
| Benchmarks | public/chart.js, scripts/refresh.py, [data notes](DATA.md) |
| Blog and image handling | worker/medium.js, worker/blog.js, public/blog.css, public/blog-menu.js |
| Feedback handling | worker/feedback.js, db/schema.ts, drizzle/ |
| Server, build and tests | worker/index.js, scripts/build.mjs, scripts/test.mjs, scripts/worker-test.mjs |

## Data and publication

The JSON files in public/ are a development snapshot. The [live edition](https://mathematician.ai/edition.json) changes independently. Run `python3 scripts/openai_math.py edition.json` against a copy of the public edition to compare the upstream archive. Catalog membership and formal proof coverage are separate from editorial verification.

This is the public contribution repository. Maintainers review proposals before incorporating them into the hosted site. Production configuration, publishing credentials, visitor submissions and private repository history are excluded.

Benchmark records are adapted from Epoch AI under CC BY 4.0. Font and icon licenses accompany the assets. Third-party marks and linked papers remain with their respective owners.
