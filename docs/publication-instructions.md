# Publication instructions — final authorization required

These commands are a runbook, not authorization. Do not execute remote-creation, push, visibility, release, or npm-publish steps until every blocker in `docs/publication-checklist.md` is closed and the owner approves the exact final commit and artifact.

## Intended public metadata

- Account: `tryshone-dev`
- Repository: `verifinish`
- Visibility: Public
- Description: `A lightweight verification layer that requires AI agents to prove completion before reporting success.`
- Release: `v0.1.0-alpha.1`
- npm package: `verifinish`
- License: Apache-2.0
- Topics: `ai-agents`, `agent-reliability`, `typescript`, `outcome-verification`, `idempotency`, `human-in-the-loop`, `execution-receipts`, `agent-tools`, `verification`, `experimental-alpha`

## 1. Resolve blockers locally

1. Confirm that `verifinish@gmail.com` is monitored for private security and conduct reports.
2. Approve `legal/VERIFINISH-NAME-RISK-ACCEPTANCE.md` or obtain professional name clearance.
3. Confirm the five-business-day acknowledgement and ten-business-day triage targets.
4. Keep `private: true` until a separate npm publication decision.

## 2. Reproduce the release checks

From the repository root:

```sh
npm ci
npm --prefix integrations/openai-agents ci
npm run verify:release
npm audit
npm --prefix integrations/openai-agents audit
gitleaks dir --redact --no-banner .
gitleaks git --redact --no-banner --log-opts="--all" .
npm pack --dry-run
git status --short
git log -1 --show-signature --format=fuller
```

Build the actual tarball with an isolated npm cache if the local cache is not trustworthy, compute its SHA-256 digest, install it in an empty temporary ESM project, and import the documented public API. Record the exact commit and digest in the final authorization record.

## 3. Confirm the exact candidate

Before asking for publication authorization, require an empty `git status --short`, record `git rev-parse HEAD`, inspect the tarball, and record its SHA-256. Confirm that GitHub CLI is authenticated as the authorized account:

```sh
gh api user --jq .login
```

The result must be exactly `tryshone-dev`. Repeat the GitHub and npm exact-name checks immediately before publication. Stop if `tryshone-dev/verifinish` has become unavailable or any candidate file changes.

## 4. Public GitHub publication — do not run without final authorization

Present the owner with:

- final repository URL and private visibility;
- exact commit SHA;
- Gitleaks working-tree and full-history results;
- CI result;
- package file list and SHA-256 digest;
- final name-review decision; and
- all public contacts and policy text.

Only after explicit approval of the exact commit and package SHA-256, run the following from the clean repository root. These commands create a public repository; they are intentionally not executed during release preparation.

```sh
git tag -a v0.1.0-alpha.1 -m "Verifinish 0.1.0-alpha.1"
gh repo create tryshone-dev/verifinish --public --description "A lightweight verification layer that requires AI agents to prove completion before reporting success." --source . --remote origin --push
git push origin v0.1.0-alpha.1
gh repo edit tryshone-dev/verifinish --enable-issues=true --enable-wiki=false --add-topic ai-agents,agent-reliability,typescript,outcome-verification,idempotency,human-in-the-loop,execution-receipts,agent-tools,verification,experimental-alpha
gh api --method PUT repos/tryshone-dev/verifinish/private-vulnerability-reporting
gh release create v0.1.0-alpha.1 --repo tryshone-dev/verifinish --title "Verifinish 0.1.0-alpha.1 — experimental alpha" --notes-file docs/releases/v0.1.0-alpha.1.md
```

If the authenticated account is not `tryshone-dev`, the repository is no longer available, or any command fails, stop. Do not change accounts, choose another repository, or publish a partial release. If the owner requires cryptographic tag signing, replace the annotated-tag command with `git tag -s` only after confirming a trusted signing key is configured.

After creation, confirm the detected license is Apache-2.0, enable required CI and branch protection for `main`, prevent force pushes and branch deletion, and require reviewed pull requests and signed-off commits or a DCO check. Confirm the public CI run passes before announcing the release. Review the mutable `actions/checkout@v4` and `actions/setup-node@v4` risk; pin reviewed commit SHAs if that is the owner's policy.

## 5. npm publication remains disabled

`package.json` retains `private: true`. Do not run `npm publish`, remove that field, or reserve the package as part of this GitHub release. Any future npm publication requires a separate owner decision, a reviewed commit, a new artifact digest, and a new authorization.

Never publish `0.1.0-alpha.1` as npm `latest`.

## Required public claims

Keep these disclosures prominent:

- restarting the process loses in-memory reservations and can permit duplicate execution;
- duplicate suppression applies only inside one live engine instance;
- Verifinish does not provide exactly-once execution;
- evidence authorities, approval authorities, and verifiers are trusted host callbacks, not authenticated trust boundaries;
- audit history is in-memory and not tamper-evident; and
- `0.1.0-alpha.1` is experimental and not production ready.
