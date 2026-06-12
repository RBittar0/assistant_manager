import { Orchestrator } from "./agent/orchestrator.js";
import { parseCliArgs } from "./utils/cli-args.js";
import { loadEnv } from "./utils/env.js";
import { logger } from "./utils/logger.js";

const cli = parseCliArgs(process.argv.slice(2));

async function main(): Promise<void> {
  const env = loadEnv();
  const orchestrator = new Orchestrator({ env });
  const registry = orchestrator.getRegistry();

  logger.info("Dionísio Assistant iniciado", {
    nodeEnv: env.NODE_ENV,
    toolsRegistered: registry.listAll().length,
    domains: [...new Set(registry.listMetadata().map((tool) => tool.domain))],
    llmEnabled: Boolean(env.OPENROUTER_API_KEY && env.OPENROUTER_MODEL),
    userPrompt: cli.userPrompt,
  });

  if (cli.testApi) {
    const tool = registry.getByName(cli.testToolName);
    if (!tool) {
      throw new Error(`Tool ${cli.testToolName} não encontrada no registry`);
    }

    const params = cli.testParamsRaw
      ? (JSON.parse(cli.testParamsRaw) as Record<string, unknown>)
      : {};
    const result = await tool.execute(params);
    console.log(`\n--- Teste de integração (${cli.testToolName}) ---\n`);
    console.log(JSON.stringify(result, null, 2));
    return;
  }

  await orchestrator.handlePrompt(cli.userPrompt, {
    planOnly: cli.planOnly,
    consensusRuns: cli.consensusRuns,
    skipConsensus: cli.skipConsensus,
  });
}

main().catch((error: unknown) => {
  logger.error("Erro fatal na inicialização", {
    error: error instanceof Error ? error.message : String(error),
  });
  process.exit(1);
});
