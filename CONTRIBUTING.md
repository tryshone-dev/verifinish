# Contributing to Verifinish

Thank you for helping test the completion-contract idea. The most useful contributions are small, reproducible cases where an agent-facing tool could falsely report completion.

## Before contributing

- Open an issue for substantial API or guarantee changes.
- Do not include customer data, credentials, proprietary code, or copied source without compatible rights.
- State the provenance and license of any adapted implementation.
- Keep the core framework-neutral and free of runtime dependencies unless a dependency is clearly justified.
- Put framework examples in isolated integration packages.

## Development

Requirements: Node.js 22 or newer.

```sh
npm install
npm run verify
```

To run the isolated OpenAI Agents SDK example:

```sh
npm run integration:openai-agents
```

## Pull requests

A pull request should:

- explain the externally observable reliability problem;
- add a failing regression test before or with the fix;
- preserve at least 90% aggregate line, branch, and function coverage;
- update the threat model and known limitations when guarantees change;
- avoid “exactly once,” “secure,” or “production ready” claims without evidence; and
- pass build, tests, coverage, simulation, and demonstration commands.

Changes to trust boundaries, receipt validation, idempotency, or completion rules require adversarial tests. Formatting-only or generated changes should be isolated from behavior changes.

## Contributor attestations

Verifinish uses the [Developer Certificate of Origin 1.1](./DCO). Every commit must include a `Signed-off-by` line certifying that the contributor has the right to submit the work under the repository license.

Create signed-off commits with:

```sh
git commit -s
```

The sign-off is a legal attestation, not a cryptographic signature. Maintainers must not merge a contribution until every commit is signed off. Do not submit third-party code unless its provenance, license, and required notices are documented in the pull request.

## Conduct

Participation is governed by the [Code of Conduct](./CODE_OF_CONDUCT.md). Report conduct issues through the private contact stated there, not in a public issue.
