import assert from "node:assert/strict";
import { RunContext, invokeFunctionTool, tool } from "@openai/agents";
import {
  CompletionEngine,
  bindEvidence,
  createActionProposal,
  createApprovalReceipt,
  createEvidenceRecord,
} from "verifinish";
import { z } from "zod";

const NOW = "2026-01-15T12:00:00.000Z";

interface DemoContext {
  readonly requestId: string;
  readonly approvalId: string;
}

// Synthetic authoritative provider state. No network or API key is used.
const eligibleAccounts = new Set(["account-42"]);
const providerOperations = new Map<string, { accountId: string; tier: string }>();
const authenticatedApprovalIds = new Set(["human-approval-request-42"]);

const parameters = z.object({
  accountId: z.string().min(1),
  tier: z.enum(["standard", "priority"]),
});

const engine = new CompletionEngine({
  maxEvidenceAgeMs: 5 * 60_000,
  trustedApproverIds: ["demo-human-reviewer"],
  approvalAuthority: {
    async authenticate({ approval }) {
      return authenticatedApprovalIds.has(approval.approvalId);
    },
  },
  approvalPolicy: () => true,
  trustedEvidenceAuthorities: [{
    issuerId: "synthetic-account-provider",
    async validate(record) {
      return record.source.reference === `synthetic-provider://accounts/${record.subject}`
        && eligibleAccounts.has(record.subject);
    },
  }],
  trustedVerifiers: [{
    verifierId: "synthetic-operation-reader",
    async verify({ proposal }) {
      const operation = providerOperations.get(proposal.idempotencyKey);
      if (!operation) {
        return {
          status: "NOT_CONFIRMED",
          verifiedAt: NOW,
          evidenceReference: `synthetic-provider-read://${proposal.idempotencyKey}`,
          reason: "operation not found",
        };
      }
      return {
        status: "CONFIRMED",
        verifiedAt: NOW,
        evidenceReference: `synthetic-provider-read://${proposal.idempotencyKey}`,
        providerReference: `operation-${proposal.idempotencyKey}`,
      };
    },
  }],
  now: () => new Date(NOW),
});

export const updateAccountTier = tool<typeof parameters, DemoContext>({
  name: "update_account_tier",
  description: "Update a synthetic account tier through a verified completion contract.",
  parameters: z.object({
    accountId: z.string().min(1),
    tier: z.enum(["standard", "priority"]),
  }),
  // The SDK can pause an actual agent run for human approval. The completion
  // contract still binds the host's authenticated approval to exact parameters.
  needsApproval: true,
  async execute({ accountId, tier }, runContext) {
    if (!runContext) throw new Error("run context is required");
    const currentEvidence = createEvidenceRecord({
      evidenceId: `eligibility-${accountId}`,
      subject: accountId,
      claim: "account is eligible for a tier update",
      conclusion: eligibleAccounts.has(accountId) ? "SUPPORTED" : "REFUTED",
      source: { kind: "PROVIDER", reference: `synthetic-provider://accounts/${accountId}` },
      issuerId: "synthetic-account-provider",
      observedAt: "2026-01-15T11:59:00.000Z",
      expiresAt: "2026-01-15T12:04:00.000Z",
      contentHash: `synthetic-account-snapshot-${accountId}`,
    });
    const idempotencyKey = `${runContext.context.requestId}:${accountId}:${tier}`;
    const proposal = createActionProposal({
      actionType: "synthetic.account.tier.update",
      parameters: { accountId, tier },
      evidenceRequirements: [bindEvidence(currentEvidence)],
      idempotencyKey,
      createdAt: "2026-01-15T11:59:30.000Z",
      expiresAt: "2026-01-15T12:04:30.000Z",
    });
    const approval = createApprovalReceipt({
      proposal,
      approverId: "demo-human-reviewer",
      approvalId: runContext.context.approvalId,
      approvedAt: "2026-01-15T11:59:45.000Z",
      expiresAt: "2026-01-15T12:03:00.000Z",
    });
    const execution = await engine.execute({
      proposal,
      evidence: [currentEvidence],
      approval,
      executor: {
        executorId: "synthetic-account-provider",
        async execute() {
          providerOperations.set(idempotencyKey, { accountId, tier });
          return {
            status: "ACCEPTED",
            providerReference: `operation-${idempotencyKey}`,
            observedAt: NOW,
          };
        },
      },
    });
    const verification = await engine.verify(proposal, "synthetic-operation-reader");
    return {
      execution: execution.decision,
      complete: verification.completion.complete,
      verification: verification.reason,
    };
  },
});

const runContext = new RunContext<DemoContext>({
  requestId: "request-42",
  approvalId: "human-approval-request-42",
});

const output = await invokeFunctionTool({
  tool: updateAccountTier,
  runContext,
  input: JSON.stringify({ accountId: "account-42", tier: "priority" }),
});

const parsed = typeof output === "string" ? JSON.parse(output) : output;
assert.deepEqual(parsed, {
  execution: "EXECUTED",
  complete: true,
  verification: "COMPLETION_VERIFIED",
});
console.log("OpenAI Agents SDK integration result:", parsed);
console.log("No model call or API key was required; the function tool was invoked locally with synthetic state.");
