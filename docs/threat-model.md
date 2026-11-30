# Threat model

## Assets and safety properties

The prototype protects:

- whether an external side effect is allowed to start;
- the exact parameters a human approved;
- whether a call has already been attempted in the current process;
- whether an outcome is allowed to be labeled complete; and
- the decision history used to explain that result.

Core safety properties:

1. Agent assertions cannot create trusted verification receipts.
2. Missing evidence, execution results, and verification results fail closed.
3. An ambiguous call is reserved and not automatically executed again.
4. Changed parameters invalidate prior approval.
5. Completion requires a matching confirmation from a configured verifier.

## In-scope threats

| Threat | Prototype response |
|---|---|
| Agent invents success | Agent output is not accepted by `verify`; only configured verifier objects are invoked |
| Agent omits evidence | Authorization returns `MISSING` and blocks |
| Evidence is stale or future-dated | Freshness checks block |
| Agent fabricates structurally valid evidence | A host-configured authority must authenticate the record |
| Payload changes after approval | Proposal hash no longer matches approval |
| Proposal attempts to disable approval | Approval requirement is host policy, not proposal data |
| Structurally valid but fabricated approval | A host-configured approval authority must authenticate it |
| Executor returns `undefined` or malformed data | Result becomes `AMBIGUOUS` |
| Provider accepts, then communication fails | Attempt remains `AMBIGUOUS`; no automatic retry |
| Duplicate call in one live process | Synchronous in-memory reservation blocks the second call |
| Verifier reads a different provider operation | Provider-reference comparison blocks completion |
| Verifier replays a result from before this attempt | Temporal binding blocks stale verification |
| Unknown runtime state | Deterministic completion rule returns `UNKNOWN_STATE` |

## Trust boundaries

- Application code chooses the configured verifier implementations.
- A verifier is trusted to independently read authoritative provider state.
- The executor is not trusted to establish completion.
- Evidence and approval authority callbacks are trusted to authenticate records against host systems. The core does not provide signatures or an identity system.
- The JavaScript process and its memory are trusted. An attacker able to modify process memory can bypass the prototype.

## Explicitly out of scope

- process restart and machine failure;
- distributed workers and cross-process concurrency;
- built-in authentication and authorization infrastructure;
- cryptographic signatures or key management;
- malicious provider or verifier collusion;
- compromised application dependencies or runtime;
- durable or tamper-evident audit storage;
- confidentiality of action parameters;
- exactly-once delivery.

## Security work required for production use

- Standardize authenticated approver and evidence-issuer integrations, with replay protection appropriate to the host identity system.
- Add durable transactional reservations with fencing and recovery.
- Define verifier isolation and least-privilege provider credentials.
- Add schema version migration and hostile-input fuzzing.
- Conduct dependency, provenance, secret-history, and supply-chain review.
- Decide whether receipts need signatures or a tamper-evident hash chain.
