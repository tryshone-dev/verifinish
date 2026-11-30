# Demonstration script draft

Run from the repository root:

```sh
npm install
npm run demo
```

The executable script is `demo/comparison.ts`. It compares a deliberately unsafe agent assertion with the contract's response to:

1. stale evidence;
2. missing approval;
3. payload changes after approval;
4. a missing execution result;
5. a duplicate execution request; and
6. provider acceptance followed by a simulated exception and independent recovery.

Expected protected results:

```text
Stale evidence                    BLOCKED
No approval                       BLOCKED
Payload changed after approval    BLOCKED
Missing execution result          AMBIGUOUS
Duplicate execution               DUPLICATE (one provider call)
Provider accepted, call failed    AMBIGUOUS → COMPLETE after provider read
```

The presentation must immediately disclose the boundary: restarting the process discards the idempotency reservation. For that failure case, run the adversarial test suite:

```sh
npm run build
node --test --test-name-pattern="new process/store" dist/test/adversarial.test.js
```

The demo is evidence of API semantics, not evidence of crash-safe execution or production provider compatibility.
