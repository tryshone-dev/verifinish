# Publication record and maintenance instructions

Verifinish `0.1.0-alpha.1` was published on 2026-11-30 as an experimental GitHub prerelease:

- repository: [`tryshone-dev/verifinish`](https://github.com/tryshone-dev/verifinish)
- release: [`v0.1.0-alpha.1`](https://github.com/tryshone-dev/verifinish/releases/tag/v0.1.0-alpha.1)
- release commit: `790eefb09ac7329350bade2f54c40eec873ef430`
- artifact: `verifinish-0.1.0-alpha.1.tgz`
- artifact SHA-256: `31189d353f1f4795add8d35cdd3d7771765c1c360dfdacdf668f73ac6a55e379`
- license: Apache-2.0

The original public-creation runbook has been completed and should not be rerun.

## Preserve the published release

Do not move or overwrite tag `v0.1.0-alpha.1`, replace its attached artifact, or amend its release commit. Documentation corrections and future development belong in reviewed pull requests. Any changed package artifact requires a new version, a new checksum, complete verification, and explicit release authorization.

## Protected maintenance workflow

Start changes from current public `main` and use a branch:

```sh
git fetch origin main
git switch -c <descriptive-branch> origin/main
npm ci
npm --prefix integrations/openai-agents ci
npm run verify:release
git diff --check
git commit -s
git push -u origin <descriptive-branch>
gh pr create --repo tryshone-dev/verifinish
```

Wait for required `verify` CI and review before merging. `main` requires a current CI result, one approval, resolved conversations, linear history, and DCO sign-off for web commits. Force pushes and branch deletion are disabled.

## Security and governance

Private vulnerability reporting is enabled. If it is unavailable, reports go to `verifinish@gmail.com`. The project aims to acknowledge reports within five business days and provide a triage update within ten business days.

The owner accepted the documented residual naming risk. That decision is not professional trademark clearance; `docs/name-review.md` remains applicable.

## npm publication remains disabled

`package.json` retains `private: true`. Verifinish has not been published to the npm registry, and `npm install verifinish` is not a supported installation command for this release. Use the verified GitHub release artifact documented in `README.md`.

Do not run `npm publish` or remove `private: true` without a separate reviewed change, new artifact inspection, and explicit owner authorization.

## Required alpha disclosures

Keep these limitations prominent in public documentation:

- restarting the process loses in-memory reservations and can permit duplicate execution;
- duplicate suppression applies only inside one live engine instance;
- Verifinish does not provide exactly-once execution;
- evidence authorities, approval authorities, and verifiers are trusted host callbacks, not authenticated trust boundaries;
- audit history is in-memory and not tamper-evident; and
- `0.1.0-alpha.1` is experimental and not production ready.
