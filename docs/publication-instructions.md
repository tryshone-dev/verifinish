# Publication instructions — final authorization required

These commands are a runbook, not authorization. Do not execute remote-creation, push, visibility, release, or npm-publish steps until every blocker in `docs/publication-checklist.md` is closed and the owner approves the exact final commit and artifact.

## Intended public metadata

- Repository: `verifinish`
- Description: `A lightweight verification layer that requires AI agents to prove completion before reporting success.`
- Release: `v0.1.0-alpha.1`
- npm package: `verifinish`
- License: Apache-2.0
- Topics: `ai-agents`, `agent-reliability`, `typescript`, `outcome-verification`, `idempotency`, `human-in-the-loop`, `execution-receipts`, `agent-tools`, `verification`, `experimental-alpha`

## 1. Resolve blockers locally

1. Replace both owner-contact placeholders in `SECURITY.md` and `CODE_OF_CONDUCT.md`.
2. Record the final Verifinish name-risk decision.
3. Confirm the public Git author name/email and the security response targets.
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

## 3. Create GitHub repository privately

After owner authorization to create the remote:

```sh
gh repo create verifinish --private --description "A lightweight verification layer that requires AI agents to prove completion before reporting success." --source . --remote origin --push
gh repo edit --enable-issues=true --enable-wiki=false
```

Then configure the listed topics in GitHub, enable private vulnerability reporting, require the CI workflow on `main`, prevent force pushes/deletion, require reviewed pull requests, and require signed-off commits or a DCO check. Review the mutable `actions/checkout@v4` and `actions/setup-node@v4` risk; pin reviewed commit SHAs if that is the owner's policy.

Do not make the repository public yet. Confirm that the private remote contains only the intended history and that CI passes from a clean GitHub runner.

## 4. Final public-release authorization

Present the owner with:

- final repository URL and private visibility;
- exact commit SHA;
- Gitleaks working-tree and full-history results;
- CI result;
- package file list and SHA-256 digest;
- final name-review decision; and
- all public contacts and policy text.

Only after explicit final approval:

```sh
gh repo edit --visibility public --accept-visibility-change-consequences
git tag -s v0.1.0-alpha.1 -m "Verifinish 0.1.0-alpha.1"
git push origin v0.1.0-alpha.1
gh release create v0.1.0-alpha.1 --title "Verifinish 0.1.0-alpha.1 — experimental alpha" --notes-file docs/releases/v0.1.0-alpha.1.md
```

If signed tags are unavailable, stop and have the owner choose a documented alternative; do not silently create an unsigned release tag.

## 5. Optional npm publication — separately authorized

Before npm publication, verify the `verifinish` name again, reserve/configure it through an owner-controlled npm account with two-factor authentication, enable trusted publishing/provenance where available, and deliberately remove `private: true` in a reviewed commit. Then inspect the exact tarball and use a prerelease tag:

```sh
npm publish --access public --tag alpha --provenance
```

The GitHub release and npm publication are separate external actions and require separate authorization. Never publish `0.1.0-alpha.1` as npm `latest`.

## Required public claims

Keep these disclosures prominent:

- restarting the process loses in-memory reservations and can permit duplicate execution;
- duplicate suppression applies only inside one live engine instance;
- Verifinish does not provide exactly-once execution;
- evidence authorities, approval authorities, and verifiers are trusted host callbacks, not authenticated trust boundaries;
- audit history is in-memory and not tamper-evident; and
- `0.1.0-alpha.1` is experimental and not production ready.
