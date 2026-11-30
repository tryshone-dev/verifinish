import assert from "node:assert/strict";
import test from "node:test";
import type { Executor, ExternalVerificationResult } from "../src/index.js";
import { NOW, approval, engineWith, evidence, proposal, verifier } from "./helpers.js";

function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 0x1_0000_0000;
  };
}

test("1,000 simulated execution and recovery scenarios preserve completion invariants", async () => {
  const random = seededRandom(88);
  let completions = 0;
  let ambiguities = 0;
  for (let index = 0; index < 1_000; index += 1) {
    const mode = Math.floor(random() * 5);
    const shouldConfirm = random() > 0.35;
    const record = evidence({ evidenceId: `simulation-evidence-${index}` });
    const action = proposal(record, {
      proposalId: `simulation-proposal-${index}`,
      idempotencyKey: `simulation-key-${index}`,
    });
    const verification: ExternalVerificationResult = shouldConfirm
      ? {
          status: "CONFIRMED",
          verifiedAt: NOW,
          evidenceReference: `synthetic-read://${index}`,
          providerReference: `provider-${index}`,
        }
      : {
          status: "INCONCLUSIVE",
          verifiedAt: NOW,
          evidenceReference: `synthetic-read://${index}`,
          reason: "provider read was inconclusive",
        };
    const engine = engineWith([verifier(verification)]);
    let calls = 0;
    const executor: Executor = {
      executorId: "simulation-provider",
      async execute() {
        calls += 1;
        if (mode === 0) return undefined;
        if (mode === 1) throw new Error("simulated crash");
        if (mode === 2) return { status: "AMBIGUOUS", reason: "simulated timeout", observedAt: NOW };
        if (mode === 3) return { status: "FAILED_BEFORE_SIDE_EFFECT", reason: "synthetic validation failure", observedAt: NOW };
        return { status: "ACCEPTED", providerReference: `provider-${index}`, observedAt: NOW };
      },
    };
    const executed = await engine.execute({ proposal: action, evidence: [record], approval: approval(action), executor });
    const duplicate = await engine.execute({ proposal: action, evidence: [record], approval: approval(action), executor });
    assert.equal(duplicate.decision, "DUPLICATE");
    assert.equal(calls, 1);

    if (executed.decision === "AMBIGUOUS") ambiguities += 1;
    if (executed.decision === "EXECUTED" || executed.decision === "AMBIGUOUS") {
      const verified = await engine.verify(action, "trusted-provider-reader");
      const expectedComplete = shouldConfirm;
      assert.equal(verified.completion.complete, expectedComplete);
      if (verified.completion.complete) completions += 1;
    } else {
      assert.equal(executed.completion.complete, false);
    }
  }
  assert.ok(ambiguities > 400, `expected broad ambiguous coverage, saw ${ambiguities}`);
  assert.ok(completions > 300, `expected verified recoveries, saw ${completions}`);
});
