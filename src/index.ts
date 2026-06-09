import { Orchestrator } from "./agent/orchestrator.js";
import { createDefaultRegistry } from "./tools/registry.js";
import { loadEnv } from "./utils/env.js";
import { logger } from "./utils/logger.js";

const EXAMPLE_PROMPT =
  process.argv.slice(2).join(" ") ||
  "Remarca a reserva do João de quinta para sábado no mesmo horário e confirma se tem mesa.";

async function main(): Promise<void> {
  const env = loadEnv();
  const registry = createDefaultRegistry();

  logger.info("Dionísio Assistant iniciado", {
    nodeEnv: env.NODE_ENV,
    toolsRegistered: registry.listAll().length,
    domains: [...new Set(registry.listMetadata().map((t) => t.domain))],
  });

  const orchestrator = new Orchestrator({ env, registry });
  await orchestrator.handlePrompt(EXAMPLE_PROMPT);
}

main().catch((error: unknown) => {
  logger.error("Erro fatal na inicialização", {
    error: error instanceof Error ? error.message : String(error),
  });
  process.exit(1);
});
