# Third-party dependency inventory

Inventory date: 2026-11-30. The lockfiles, not this summary, are the reproducible source of exact package versions and integrity hashes.

## Core package

The published core has zero runtime dependencies. Its lockfile contains three development/transitive packages with declared license metadata:

| Package | Resolved version | Use | License |
|---|---:|---|---|
| `typescript` | 5.9.3 | compiler | Apache-2.0 |
| `@types/node` | 24.19.4 | development types | MIT |
| `undici-types` | lockfile-resolved | transitive development types | MIT |

## Isolated OpenAI Agents SDK example

Direct dependencies:

| Package | Resolved version | Use | License |
|---|---:|---|---|
| `@openai/agents` | 0.5.4 | integration example | MIT |
| `zod` | 4.6.7 | integration input schema | MIT |
| `openai` | 6.49.0 | transitive SDK dependency | Apache-2.0 |
| `typescript` | 5.9.3 | compiler | Apache-2.0 |
| `@types/node` | 24.19.4 | development types | MIT |

The integration lockfile contains 106 third-party package entries with declared license metadata: 93 MIT, 3 Apache-2.0, 2 BSD-3-Clause, 1 BSD-2-Clause, and 7 ISC. Its additional license-less lockfile entry is the local `verifinish` link, not a third-party package. No copyleft or non-open-source license was observed. Recheck the lockfile on every dependency update.

## Continuous integration references

- `actions/checkout@v4` — MIT
- `actions/setup-node@v4` — MIT

These actions are referenced by the workflow and are not vendored. For stronger supply-chain control, pin reviewed commit SHAs in a future maintenance pull request and use a dependency updater to review future changes.

## Standard governance documents

- `LICENSE` is the official Apache License 2.0 text from the Apache Software Foundation.
- `DCO` is Developer Certificate of Origin 1.1, copyright The Linux Foundation and its contributors; the document permits verbatim copying and must not be modified.
- `CODE_OF_CONDUCT.md` is adapted from Contributor Covenant 2.1, stewarded by the Organization for Ethical Source and licensed under CC BY-SA 4.0. Its attribution and share-alike notice remain in that file.

## Restrictions and notice handling

- Apache-2.0 dependencies retain their patent and notice terms.
- MIT, BSD, and ISC dependencies retain their copyright and license notices.
- The project Apache-2.0 license does not relicense dependencies or the separately attributed Code of Conduct.
- Do not copy dependency source or assets into this repository without a new compatibility and notice review.
- The package tarball currently contains only project-built code and project documentation; dependencies are not bundled.
