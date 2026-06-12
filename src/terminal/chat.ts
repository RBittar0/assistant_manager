import * as readline from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";
import type { Orchestrator } from "../agent/orchestrator.js";
import type { OrchestratorOptions } from "../agent/orchestrator.js";
import { writeAgentLog } from "../utils/agent-log.js";
import { chatColors, clearPreviousLine } from "./colors.js";
import { isExitCommand } from "./constants.js";

export interface ChatTerminalOptions extends OrchestratorOptions {
  welcomeMessage?: string;
}

function printUserMessage(text: string): void {
  console.log(`${chatColors.userLabel()} ${text}`);
}

function printAssistantMessage(text: string): void {
  console.log(`${chatColors.assistantLabel()} ${text}`);
}

export async function runChatTerminal(
  orchestrator: Orchestrator,
  options: ChatTerminalOptions = {},
): Promise<void> {
  const rl = readline.createInterface({ input, output });

  if (options.welcomeMessage) {
    printAssistantMessage(options.welcomeMessage);
    console.log();
  }

  try {
    while (true) {
      const line = await rl.question(chatColors.userPrompt());
      const trimmed = line.trim();

      if (!trimmed) {
        continue;
      }

      // VS Code não aplica bem ANSI no prompt do readline — reimprime com cor
      clearPreviousLine();
      printUserMessage(trimmed);

      if (isExitCommand(trimmed)) {
        writeAgentLog("user: sair");
        console.log();
        printAssistantMessage("Até logo.");
        break;
      }

      writeAgentLog(`user: ${trimmed}`);
      console.log();

      try {
        const result = await orchestrator.handlePrompt(trimmed, options);
        printAssistantMessage(result.userResponse);
      } catch (error) {
        const message =
          error instanceof Error ? error.message : "Erro inesperado.";
        printAssistantMessage(`Desculpe, ocorreu um erro: ${message}`);
      }

      console.log();
    }
  } finally {
    rl.close();
  }
}
