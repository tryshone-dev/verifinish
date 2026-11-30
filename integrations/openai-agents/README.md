# OpenAI Agents SDK integration example

This isolated example wraps a synthetic side effect in a function tool created with the OpenAI Agents SDK. The core library retains zero runtime dependencies; SDK and Zod dependencies live only in this example package.

The integration follows the official TypeScript SDK shape—`@openai/agents`, Zod parameters, and a `tool()` function tool—documented in the [OpenAI Agents SDK quickstart](https://developers.openai.com/api/docs/guides/agents/quickstart).

The example intentionally invokes the tool locally, so it requires no model call, network access, or API key. In an actual agent run, `needsApproval: true` lets the SDK pause the run, while the completion contract independently binds the host application's authenticated approval to the exact proposal.

```sh
cd integrations/openai-agents
npm install
npm run demo
```

This example uses `@openai/agents` only in its isolated package. The core library has no runtime dependencies.

The integration adds one boundary around a normal function tool. It does not replace agent selection, tool calling, SDK approvals, tracing, or orchestration.
