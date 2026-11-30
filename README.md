# Verifinish

> **Public experimental alpha:** Verifinish `0.1.0-alpha.1` is available from the [public GitHub repository](https://github.com/tryshone-dev/verifinish) under the [Apache License 2.0](./LICENSE). The package has not been published to the npm registry.

An agent saying “done” is not evidence that an external action completed.

Verifinish is a small, framework-neutral TypeScript completion contract for consequential agent tool calls. It checks fresh authenticated evidence, binds approval to exact action parameters, reserves an idempotency key, records ambiguous outcomes, and requires a configured verifier to read provider state before reporting completion.

> Experimental alpha: in-memory and single-process. A restart loses reservations and may permit duplicate execution. This library does not provide exactly-once execution, built-in authentication, a security boundary, or production durability.

## Why this exists

Agent frameworks can choose tools, pause for approval, and retry failures. Those capabilities do not prove that a side effect actually happened. A provider may accept a request and then drop the connection; a model may mistake an acknowledgement for completion; or a stale provider read may describe an earlier attempt.

This contract makes those states explicit:

```text
proposal → authorize → reserve → execute → EXECUTED_UNVERIFIED / AMBIGUOUS
                                             │
                                  independent provider read
                                             │
                                          COMPLETE
```

## What it enforces

- Missing evidence remains unknown, not negative evidence.
- Evidence must be current, digest-bound, and accepted by a configured authority.
- Approval policy belongs to the host; a proposal cannot disable it.
- Approval is invalid when the proposal hash changes.
- Missing, malformed, thrown, or temporally invalid execution results are ambiguous.
- A duplicate key cannot execute twice in the same live engine.
- Ambiguous outcomes are not automatically retried.
- Completion requires a current matching confirmation from a configured verifier.
- Unknown states fail closed.

## Install

Install the verified GitHub release artifact directly:

```sh
npm install "https://github.com/tryshone-dev/verifinish/releases/download/v0.1.0-alpha.1/verifinish-0.1.0-alpha.1.tgz"
```

That URL was tested in a clean ESM project with Node.js 22. To verify the artifact before installation:

```sh
curl -L -o verifinish-0.1.0-alpha.1.tgz \
  "https://github.com/tryshone-dev/verifinish/releases/download/v0.1.0-alpha.1/verifinish-0.1.0-alpha.1.tgz"
printf '%s  %s\n' \
  '31189d353f1f4795add8d35cdd3d7771765c1c360dfdacdf668f73ac6a55e379' \
  'verifinish-0.1.0-alpha.1.tgz' | shasum -a 256 -c -
npm install ./verifinish-0.1.0-alpha.1.tgz
```

Verifinish has **not** been published to the npm registry, so `npm install verifinish` is not a supported installation command for this release.

Requires Node.js 22 or newer.

## Quick start

```ts
import {
  CompletionEngine,
  bindEvidence,
  createActionProposal,
  createApprovalReceipt,
  createEvidenceRecord,
} from "verifinish";

// Construct evidence and an immutable proposal, authenticate them through
// host callbacks, then provide a side-effect executor and a provider reader.
const execution = await engine.execute({ proposal, evidence: [record], approval, executor });

execution.completion.complete; // false after provider acceptance

const verification = await engine.verify(proposal, "provider-reader");
verification.completion.complete; // true only after matching confirmation
```

See [the quick start](./docs/quick-start.md) for a complete example and [examples/basic.ts](./examples/basic.ts) for runnable source.

## Integration model

The core does not replace an agent framework. Wrap it around the boundary where an agent-selected tool causes an external side effect:

```text
OpenAI Agents / LangGraph / custom loop
                  │
            proposed tool call
                  │
          completion contract ───► provider
                  │                    │
                  └──── verifier ◄─────┘
```

The core has zero runtime dependencies. An isolated OpenAI Agents SDK example demonstrates a normal SDK function tool without making a model call or requiring an API key.

## Verify locally

```sh
npm ci
npm --prefix integrations/openai-agents ci
npm run verify
npm run integration:openai-agents
```

The verification suite includes adversarial cases and 1,000 deterministic execution/recovery scenarios. Simulation exercises state rules; it is not a distributed load, crash, or provider test.

## Trust model

The host application is trusted. Evidence authorities, approval authorities, and verifiers are application-supplied callbacks. SHA-256 hashes detect contract mutation but do not authenticate identity. A dishonest callback or application that bypasses the engine defeats the contract.

## Status and guarantees

Supported in this alpha:

- deterministic completion decisions;
- exact-parameter approval binding;
- single-process duplicate suppression;
- explicit ambiguous outcomes; and
- independent outcome verification through configured callbacks.

Not supported:

- crash-safe or cross-process idempotency;
- automatic retries or reconciliation scheduling;
- cryptographic identities or signed receipts;
- durable or tamper-evident audit storage;
- provider adapters; or
- production readiness.

Read [KNOWN_LIMITATIONS.md](./KNOWN_LIMITATIONS.md) before use.

## Security

Do not use the alpha as the sole control for payments, destructive operations, regulated workflows, or sensitive production actions. Report suspected vulnerabilities according to [SECURITY.md](./SECURITY.md).

## License

Licensed under the [Apache License 2.0](./LICENSE). The repository records the owner's authorization as an attestation, not independent legal verification. See the [provenance inventory](./docs/provenance-and-ownership.md) and [authorization record](./legal/APACHE-2.0-AUTHORIZATION.md).

## Release and project documents

- [Architecture](./docs/architecture.md)
- [Threat model](./docs/threat-model.md)
- [Third-party dependency licenses](./docs/third-party-licenses.md)
- [OpenAI Agents SDK integration](./integrations/openai-agents/README.md)
- [Demonstration](./docs/demo.md)
- [Known limitations](./KNOWN_LIMITATIONS.md)
- [Alpha release notes](./docs/releases/v0.1.0-alpha.1.md)
- [Historical pre-publication readiness report](./docs/release-readiness-report.md)
- [Completed publication record](./docs/publication-checklist.md)
