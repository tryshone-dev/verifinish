# Security policy

> Release blocker: replace `<OWNER-PROVIDED-PRIVATE-CONTACT>` with a monitored private contact or remove the fallback after confirming GitHub private vulnerability reporting is enabled and sufficient.

## Supported versions

Version `0.1.0-alpha.1` is an experimental alpha for evaluation only. No version is supported for production use.

## Reporting a vulnerability

Do not open a public issue for a suspected vulnerability. Use the repository's **Security** tab and private vulnerability reporting. If that channel is unavailable, send the report to `<OWNER-PROVIDED-PRIVATE-CONTACT>` with:

- the affected version or commit;
- a minimal reproduction;
- the expected and observed behavior;
- the impact, including whether an external side effect occurred; and
- any suggested mitigation.

The intended service targets are acknowledgement within five business days and a triage update within ten business days. The owner must confirm those commitments and the fallback contact before publication.

## Security model

The library validates deterministic contract structure and state transitions. It trusts the host application, configured evidence authorities, approval authority, verifier implementations, JavaScript runtime, and process memory. It does not provide authentication, signature validation, credential storage, sandboxing, durable reservations, cross-process concurrency control, or tamper-evident logs.

SHA-256 proposal and evidence digests are integrity checks, not proof of identity or authorization.

## Unsafe uses

Do not treat the alpha as the sole safeguard for payments, destructive infrastructure changes, regulated decisions, health or safety actions, or sensitive production data. Do not place credentials or secrets in proposals or audit details.

## Disclosure process

After validating a report, prepare a private fix and regression test, document affected versions and workarounds, assign a CVE when appropriate, and coordinate disclosure with the reporter. Never claim that the library guarantees exactly-once execution or prevents a trusted host from bypassing it.
