import { Orchestrator } from "./agent/orchestrator.js";
import { runChatTerminal } from "./terminal/chat.js";
import { initAgentLogSession } from "./utils/agent-log.js";
import { loadEnv } from "./utils/env.js";
import { setLogSink } from "./utils/logger.js";

/**
 * Terminal de conversa — input e respostas ao operador.
 * Logs técnicos vão para .dionisio/agent.log (acompanhe com npm run logs).
 */
async function main(): Promise<void> {
  initAgentLogSession();
  setLogSink("file");

  const orchestrator = new Orchestrator({ env: loadEnv() });

  await runChatTerminal(orchestrator, {
    logSink: "file",
    welcomeMessage:
      "Olá! Sou o assistente da Dionísio. Cada mensagem é independente — inclua o contexto necessário. O que você precisa? (digite sair para encerrar)",
  });
}

main().catch((error: unknown) => {
  console.error(
    "assistant_manager: Desculpe, não foi possível iniciar o chat.",
    error instanceof Error ? error.message : String(error),
  );
  process.exit(1);
});
