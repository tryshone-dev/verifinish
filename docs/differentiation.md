# Product differentiation

## Why use this alongside an agent framework?

An agent framework decides how work is planned, which tool is selected, and how a workflow resumes. This library addresses a narrower boundary: whether one side-effecting call is authorized and whether the outcome can truthfully be described as complete.

The intended integration is complementary:

```text
Agent framework → proposed tool call → verified-completion contract → provider
                                                     │
                                            independent verifier
```

The framework can continue to own prompts, memory, graphs, retries, checkpoints, and human interaction. The library supplies a portable contract around the last irreversible step.

## Genuinely useful prototype features

- Completion is distinct from executor success and agent assertion.
- `AMBIGUOUS` is a first-class state that suppresses automatic re-execution.
- Verification is performed by a configured provider reader, not by accepting a receipt supplied by the agent.
- Approval is content-bound to canonical action parameters.
- Evidence absence is preserved as unknown.
- Decision rules are deterministic, framework-neutral, and model-free.
- The same proposal hash connects evidence, approval, execution, verification, and audit history.

## Features that overlap existing libraries

- SHA-256 content hashing and immutable value objects are standard techniques.
- Freshness checks are ordinary timestamp validation.
- Idempotency keys are widely supported by providers and job systems.
- State machines and append-only event histories are established patterns.
- Human approval is already available in several orchestration and guardrail frameworks.
- In-memory storage is not differentiated infrastructure.

The prototype is only differentiated if the complete contract remains small and portable while enforcing the whole evidence-to-verification chain. Expanding into orchestration, hosting, or general policy management would place it in crowded categories and weaken that focus.

## Competitive position

The individual mechanisms are not novel. Workflow systems such as LangGraph, Temporal, DBOS, and Restate offer stronger durability and recovery. Agent SDKs and guardrail libraries already provide tool invocation policy and human approval. Provider APIs frequently expose idempotency keys.

The narrower alpha hypothesis is that developers want a model-free boundary they can add around a single consequential tool without adopting a durable workflow runtime. Its potential advantage is compact composition: evidence authentication, exact-parameter approval, ambiguity, and independent outcome verification use one proposal identity. That is useful convenience and semantic clarity, not a defensible technical moat.

The hypothesis remains unvalidated with outside developers and real providers.
