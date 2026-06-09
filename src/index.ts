import { Orchestrator } from "./agent/orchestrator.js";
import { loadEnv } from "./utils/env.js";
import { logger } from "./utils/logger.js";

const args = process.argv.slice(2);
const testApiIndex = args.indexOf("--test-api");
const testApi = testApiIndex !== -1;
const testToolName =
  testApi && args[testApiIndex + 1] && !args[testApiIndex + 1].startsWith("--")
    ? args[testApiIndex + 1]
    : "clients.list";
const testParamsRaw =
  testApi && args[testApiIndex + 2] && !args[testApiIndex + 2].startsWith("--")
    ? args[testApiIndex + 2]
    : undefined;
const userPrompt = args
  .filter(
    (arg, i) =>
      arg !== "--test-api" &&
      i !== testApiIndex + 1 &&
      i !== testApiIndex + 2,
  )
  .join(" ") ||
  "Remarca a reserva do João de quinta para sábado no mesmo horário e confirma se tem mesa.";

async function main(): Promise<void> {
  const env = loadEnv();
  const orchestrator = new Orchestrator({ env });
  const registry = orchestrator.getRegistry();

  logger.info("Dionísio Assistant iniciado", {
    nodeEnv: env.NODE_ENV,
    toolsRegistered: registry.listAll().length,
    domains: [...new Set(registry.listMetadata().map((tool) => tool.domain))],
  });

  if (testApi) {
    const tool = registry.getByName(testToolName);
    if (!tool) {
      throw new Error(`Tool ${testToolName} não encontrada no registry`);
    }

    const params = testParamsRaw
      ? (JSON.parse(testParamsRaw) as Record<string, unknown>)
      : {};
    const result = await tool.execute(params);
    console.log(`\n--- Teste de integração (${testToolName}) ---\n`);
    console.log(JSON.stringify(result, null, 2));
    return;
  }

  await orchestrator.handlePrompt(userPrompt);
}

main().catch((error: unknown) => {
  logger.error("Erro fatal na inicialização", {
    error: error instanceof Error ? error.message : String(error),
  });
  process.exit(1);
});
