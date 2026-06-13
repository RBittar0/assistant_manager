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
import { writeAgentLogBlock } from "../utils/agent-log.js";
import type { Env } from "../utils/env.js";
import { logger, type LogSink } from "../utils/logger.js";
import type { ExecutionResult } from "./executor.js";

export interface OrchestratorOptions {
  planOnly?: boolean;
  /** console = npm run dev | file = npm run chat | silent = evals */
  logSink?: LogSink;
  /** Número de validações LLM em consenso (padrão: 3). */
  consensusRuns?: number;
  /** Pula validação de consenso e bloqueia ops destrutivas (útil para testes). */
  skipConsensus?: boolean;
  /** Aprova ops destrutivas sem consenso (runner de eval). */
  evalMode?: boolean;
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

  private emitPanel(logSink: LogSink, ...lines: string[]): void {
    if (logSink === "silent") return;
    if (logSink === "file") {
      writeAgentLogBlock(...lines);
      return;
    }
    for (const line of lines) {
      console.log(line);
    }
  }

  private async finalizeResponse(
    userPrompt: string,
    partial: Omit<HandlePromptResult, "userResponse">,
    logSink: LogSink,
  ): Promise<HandlePromptResult> {
    const userResponse = await buildUserResponse(
      { userPrompt, ...partial },
      this.llm,
    );

    this.emitPanel(logSink, "\n--- Resposta ---\n", userResponse);

    return { ...partial, userResponse };
  }

  async handlePrompt(
    userPrompt: string,
    options: OrchestratorOptions = {},
  ): Promise<HandlePromptResult> {
    const logSink = options.logSink ?? "console";
    logger.info("Prompt recebido", { userPrompt });

    // Fase 1: análise prévia (filtro grosseiro — não é uma tool)
    const analysis = await analyzeRequest(
      {
        userPrompt,
        availableTools: this.registry.listMetadata(),
      },
      this.llm,
    );

    this.emitPanel(logSink, "\n--- Análise Prévia ---\n", buildAnalysisResponse(analysis));

    if (
      analysis.status === "needs_clarification" ||
      analysis.status === "not_supported"
    ) {
      return this.finalizeResponse(
        userPrompt,
        {
          analysis,
          planResult: null,
          consensus: null,
          execution: null,
        },
        logSink,
      );
    }

    // Fase 2: planejamento com viabilidade fina + criação de steps
    const expandedToolNames = expandRelatedTools(analysis.relevantTools);
    const candidateTools =
      this.registry.getEnrichedMetadataFor(expandedToolNames);

    const planResult = await createPlan(
      { userPrompt, analysis, tools: candidateTools },
      this.llm,
      this.registry.listMetadata(),
    );

    this.emitPanel(logSink, "\n--- Plano ---\n", buildPlanResponse(planResult));

    if (planResult.status !== "planned" || !planResult.plan) {
      return this.finalizeResponse(
        userPrompt,
        {
          analysis,
          planResult,
          consensus: null,
          execution: null,
        },
        logSink,
      );
    }

    if (options.planOnly) {
      return this.finalizeResponse(
        userPrompt,
        {
          analysis,
          planResult,
          consensus: null,
          execution: null,
        },
        logSink,
      );
    }

    let consensus: ConsensusResult | null = null;
    let destructiveApproved = !planRequiresConfirmation(planResult.plan);

    if (planRequiresConfirmation(planResult.plan) && options.evalMode) {
      destructiveApproved = true;
    }

    // Fase 3: consenso aprova ops destrutivas (substitui --confirm manual)
    if (planRequiresConfirmation(planResult.plan) && !options.evalMode) {
      if (options.skipConsensus) {
        this.emitPanel(
          logSink,
          "\n⛔ Execução bloqueada: plano inclui operações irreversíveis e consenso foi desabilitado.\n",
        );
        return this.finalizeResponse(
          userPrompt,
          {
            analysis,
            planResult,
            consensus: null,
            execution: null,
          },
          logSink,
        );
      }

      if (!this.llm?.isConfigured()) {
        this.emitPanel(
          logSink,
          "\n⛔ Execução bloqueada: operações irreversíveis exigem LLM configurado para validação de consenso.\n",
        );
        return this.finalizeResponse(
          userPrompt,
          {
            analysis,
            planResult,
            consensus: null,
            execution: null,
          },
          logSink,
        );
      }

      const runs = options.consensusRuns ?? DEFAULT_CONSENSUS_RUNS;

      try {
        consensus = await validateDestructivePlanConsensus(
          userPrompt,
          planResult.plan,
          this.llm,
          runs,
        );

        this.emitPanel(
          logSink,
          "\n--- Consenso (operações irreversíveis) ---\n",
          buildConsensusResponse(consensus),
        );

        if (!consensus.passed) {
          this.emitPanel(
            logSink,
            "\n⛔ Execução bloqueada: consenso não validou que o plano reflete o pedido.\n",
          );
          return this.finalizeResponse(
            userPrompt,
            {
              analysis,
              planResult,
              consensus,
              execution: null,
            },
            logSink,
          );
        }

        destructiveApproved = true;
        this.emitPanel(
          logSink,
          "\n✓ Consenso aprovado — executando operações irreversíveis.\n",
        );
      } catch (error) {
        logger.warn("Validação de consenso falhou", {
          error: error instanceof Error ? error.message : String(error),
        });
        this.emitPanel(
          logSink,
          "\n⛔ Execução bloqueada: não foi possível validar consenso das operações irreversíveis.\n",
        );
        return this.finalizeResponse(
          userPrompt,
          {
            analysis,
            planResult,
            consensus: null,
            execution: null,
          },
          logSink,
        );
      }
    }

    // Fase 4: execução
    const execution = await executePlan(
      planResult.plan,
      this.registry,
      destructiveApproved,
      userPrompt,
    );

    this.emitPanel(
      logSink,
      "\n--- Execução ---\n",
      buildExecutionResponse(execution),
    );

    return this.finalizeResponse(
      userPrompt,
      {
        analysis,
        planResult,
        consensus,
        execution,
      },
      logSink,
    );
  }
}
