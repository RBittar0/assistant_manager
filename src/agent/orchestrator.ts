import { DionisioClient } from "../api/dionisio-client.js";
import { DionisioServices } from "../api/services/index.js";
import { OpenRouterClient } from "../llm/openrouter-client.js";
import { analyzeRequest } from "../safety/request-analyzer.js";
import { createDefaultRegistry, type ToolRegistry } from "../tools/registry.js";
import type { RequestAnalysisResult } from "../types/request-analysis.js";
import type { Env } from "../utils/env.js";
import { logger } from "../utils/logger.js";
import { buildAnalysisResponse } from "./response-builder.js";

export interface OrchestratorDeps {
  env: Env;
  registry?: ToolRegistry;
}

export class Orchestrator {
  private readonly registry: ToolRegistry;
  private readonly dionisioClient: DionisioClient;
  readonly services: DionisioServices;
  private readonly llm?: OpenRouterClient;

  constructor(deps: OrchestratorDeps) {
    this.dionisioClient = new DionisioClient({
      baseUrl: deps.env.DIONISIO_API_BASE_URL,
      apiKey: deps.env.DIONISIO_API_KEY,
    });
    this.services = new DionisioServices(this.dionisioClient);
    this.registry = deps.registry ?? createDefaultRegistry(this.dionisioClient);

    if (deps.env.OPENROUTER_API_KEY && deps.env.OPENROUTER_MODEL) {
      this.llm = new OpenRouterClient({
        apiKey: deps.env.OPENROUTER_API_KEY,
        model: deps.env.OPENROUTER_MODEL,
      });
    }
  }

  getDionisioClient(): DionisioClient {
    return this.dionisioClient;
  }

  getRegistry(): ToolRegistry {
    return this.registry;
  }

  async handlePrompt(userPrompt: string): Promise<RequestAnalysisResult> {
    logger.info("Prompt recebido", { userPrompt });

    const analysis = await analyzeRequest(
      {
        userPrompt,
        availableTools: this.registry.listMetadata(),
      },
      this.llm,
    );

    logger.info("Análise inicial", analysis);
    console.log("\n--- Análise Inicial ---\n");
    console.log(buildAnalysisResponse(analysis));

    return analysis;
  }
}
