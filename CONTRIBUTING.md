# Improve Mathematician.ai

We welcome contributions throughout the website. Examples include clearer explanations, a better mobile layout, accessibility fixes, blog formatting, search, charts, benchmark coverage, testing and research updates.

## Send a pull request

1. Fork this repository and create a branch with a descriptive name.
2. Run `npm ci` and `npm run dev` with Node.js 24. Make a focused change. Use the local preview for feedback tests.
3. Run `npm test`. For interface changes, check a phone-sized screen and a desktop screen, including keyboard controls. Add a regression test for a bug when practical.
4. Open a pull request against main. Describe the user impact, changes and checks. For visual changes include before and after screenshots without personal information.

Jasper reviews contributions before merging. His merges into `main` start deployment checks. Keep production configuration out of your changes. The [live version](https://mathematician.ai/version.json) identifies the deployed code and research revision.

## Propose a result or correction

Link to a primary paper, proof archive, expert check or official correction. Give the public date, exact scope, AI model and provider if known, and human contributors with their roles. Distinguish a manuscript claim from a checked formal statement, independent mathematical review and any prize decision. Include the existing entry URL for corrections. Preserve historical milestones and add dated follow-ups.

A proposal can use an issue or a pull request with the smallest relevant change to the public JSON snapshot. Avoid unrelated changes to scores or review dates. Do not edit the generated repository comparison data or `.github/edition.json`. The publisher checks the proposed changes against the live edition and primary sources before signing an update. Conflicts require reconciliation and never replace a newer edition.

## Privacy

Issues and pull requests are public. Leave out private messages, personal data, credentials and deployment files. Use [private feedback](https://mathematician.ai/#feedback) for a website suggestion you prefer to keep off GitHub. For security concerns describe the affected area privately without sharing secrets.
