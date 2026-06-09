import { executePlan } from "./executor.js";
import { createPlan } from "./planner.js";
import { planRequiresConfirmation } from "./plan-safety.js";
import { expandRelatedTools } from "./tool-expansion.js";
import {
  buildAnalysisResponse,
  buildExecutionResponse,
  buildPlanResponse,
} from "./response-builder.js";
import { DionisioClient } from "../api/dionisio-client.js";
import { DionisioServices } from "../api/services/index.js";
import { OpenRouterClient } from "../llm/openrouter-client.js";
import { analyzeRequest } from "../safety/request-analyzer.js";
import { createDefaultRegistry, type ToolRegistry } from "../tools/registry.js";
import type { PlanResult } from "../types/plan.js";
import type { RequestAnalysisResult } from "../types/request-analysis.js";
import type { Env } from "../utils/env.js";
import { logger } from "../utils/logger.js";
import type { ExecutionResult } from "./executor.js";

export interface OrchestratorOptions {
  confirmed?: boolean;
  planOnly?: boolean;
}

export interface HandlePromptResult {
  analysis: RequestAnalysisResult;
  planResult: PlanResult | null;
  execution: ExecutionResult[] | null;
}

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

  async handlePrompt(
    userPrompt: string,
    options: OrchestratorOptions = {},
  ): Promise<HandlePromptResult> {
    logger.info("Prompt recebido", { userPrompt });

    // Fase 1: análise prévia (filtro grosseiro — não é uma tool)
    const analysis = await analyzeRequest(
      {
        userPrompt,
        availableTools: this.registry.listMetadata(),
      },
      this.llm,
    );

    console.log("\n--- Análise Prévia ---\n");
    console.log(buildAnalysisResponse(analysis));

    if (
      analysis.status === "needs_clarification" ||
      analysis.status === "not_supported"
    ) {
      return { analysis, planResult: null, execution: null };
    }

    // Fase 2: planejamento com viabilidade fina + criação de steps
    const expandedToolNames = expandRelatedTools(analysis.relevantTools);
    const candidateTools =
      this.registry.getEnrichedMetadataFor(expandedToolNames);

    const planResult = await createPlan(
      { userPrompt, analysis, tools: candidateTools },
      this.llm,
    );

    console.log("\n--- Plano ---\n");
    console.log(buildPlanResponse(planResult));

    if (planResult.status !== "planned" || !planResult.plan) {
      return { analysis, planResult, execution: null };
    }

    if (options.planOnly) {
      return { analysis, planResult, execution: null };
    }

    // Fase 3: confirmação só se o plano incluir tools x-destructive
    if (planRequiresConfirmation(planResult.plan) && !options.confirmed) {
      console.log(
        "\n⚠️  Execução pausada: o plano inclui operações irreversíveis.",
        `Confirme com --confirm (${planResult.plan.confirmationsRequired.join(", ")})\n`,
      );
      return { analysis, planResult, execution: null };
    }

    // Fase 4: execução
    const execution = await executePlan(
      planResult.plan,
      this.registry,
      options.confirmed ?? false,
    );

    console.log("\n--- Execução ---\n");
    console.log(buildExecutionResponse(execution));

    return { analysis, planResult, execution };
  }
}
