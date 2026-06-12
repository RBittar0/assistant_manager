import { buildConsensusResponse } from "./consensus-response.js";
import { executePlan } from "./executor.js";
import { createPlan } from "./planner.js";
import { planRequiresConfirmation } from "./plan-safety.js";
import { expandRelatedTools } from "./tool-expansion.js";
import {
  buildAnalysisResponse,
  buildExecutionResponse,
  buildPlanResponse,
} from "./response-builder.js";
import { buildUserResponse } from "./user-response.js";
import {
  DEFAULT_CONSENSUS_RUNS,
  validateDestructivePlanConsensus,
  type ConsensusResult,
} from "../safety/consensus-validator.js";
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
  planOnly?: boolean;
  /** Número de validações LLM em consenso (padrão: 3). */
  consensusRuns?: number;
  /** Pula validação de consenso e bloqueia ops destrutivas (útil para testes). */
  skipConsensus?: boolean;
}

export interface HandlePromptResult {
  analysis: RequestAnalysisResult;
  planResult: PlanResult | null;
  consensus: ConsensusResult | null;
  execution: ExecutionResult[] | null;
  userResponse: string;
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

  private async finalizeResponse(
    userPrompt: string,
    partial: Omit<HandlePromptResult, "userResponse">,
  ): Promise<HandlePromptResult> {
    const userResponse = await buildUserResponse(
      { userPrompt, ...partial },
      this.llm,
    );

    console.log("\n--- Resposta ---\n");
    console.log(userResponse);

    return { ...partial, userResponse };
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
      return this.finalizeResponse(userPrompt, {
        analysis,
        planResult: null,
        consensus: null,
        execution: null,
      });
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
      return this.finalizeResponse(userPrompt, {
        analysis,
        planResult,
        consensus: null,
        execution: null,
      });
    }

    if (options.planOnly) {
      return this.finalizeResponse(userPrompt, {
        analysis,
        planResult,
        consensus: null,
        execution: null,
      });
    }

    let consensus: ConsensusResult | null = null;
    let destructiveApproved = !planRequiresConfirmation(planResult.plan);

    // Fase 3: consenso aprova ops destrutivas (substitui --confirm manual)
    if (planRequiresConfirmation(planResult.plan)) {
      if (options.skipConsensus) {
        console.log(
          "\n⛔ Execução bloqueada: plano inclui operações irreversíveis e consenso foi desabilitado.\n",
        );
        return this.finalizeResponse(userPrompt, {
          analysis,
          planResult,
          consensus: null,
          execution: null,
        });
      }

      if (!this.llm?.isConfigured()) {
        console.log(
          "\n⛔ Execução bloqueada: operações irreversíveis exigem LLM configurado para validação de consenso.\n",
        );
        return this.finalizeResponse(userPrompt, {
          analysis,
          planResult,
          consensus: null,
          execution: null,
        });
      }

      const runs = options.consensusRuns ?? DEFAULT_CONSENSUS_RUNS;

      try {
        consensus = await validateDestructivePlanConsensus(
          userPrompt,
          planResult.plan,
          this.llm,
          runs,
        );

        console.log("\n--- Consenso (operações irreversíveis) ---\n");
        console.log(buildConsensusResponse(consensus));

        if (!consensus.passed) {
          console.log(
            "\n⛔ Execução bloqueada: consenso não validou que o plano reflete o pedido.\n",
          );
          return this.finalizeResponse(userPrompt, {
            analysis,
            planResult,
            consensus,
            execution: null,
          });
        }

        destructiveApproved = true;
        console.log(
          "\n✓ Consenso aprovado — executando operações irreversíveis.\n",
        );
      } catch (error) {
        logger.warn("Validação de consenso falhou", {
          error: error instanceof Error ? error.message : String(error),
        });
        console.log(
          "\n⛔ Execução bloqueada: não foi possível validar consenso das operações irreversíveis.\n",
        );
        return this.finalizeResponse(userPrompt, {
          analysis,
          planResult,
          consensus: null,
          execution: null,
        });
      }
    }

    // Fase 4: execução
    const execution = await executePlan(
      planResult.plan,
      this.registry,
      destructiveApproved,
    );

    console.log("\n--- Execução ---\n");
    console.log(buildExecutionResponse(execution));

    return this.finalizeResponse(userPrompt, {
      analysis,
      planResult,
      consensus,
      execution,
    });
  }
}
