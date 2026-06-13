import type { HandlePromptResult } from "../agent/orchestrator.js";

export type EvalCaseCategory =
  | "read-only"
  | "mutating"
  | "clarification"
  | "refusal";

export interface EvalExpectations {
  analysisStatus?: "ready" | "needs_clarification" | "not_supported";
  planStatus?: "planned" | "needs_clarification" | "not_supported";
  /** Passa se análise OU plano tiver um destes status (ex.: pedido ambíguo). */
  acceptableTerminalStatuses?: Array<
    "ready" | "needs_clarification" | "not_supported" | "planned"
  >;
  /** Exige que nenhum step seja executado (clarificação/recusa). */
  mustNotExecute?: boolean;
  /** Tools que devem aparecer no plano. */
  requiredTools?: string[];
  /** Tools que não podem aparecer no plano. */
  forbiddenTools?: string[];
  /** Tools que devem ser executadas com sucesso. */
  requiredExecutedTools?: string[];
  /** Tools que não podem ser executadas (nem com falha). */
  forbiddenExecutedTools?: string[];
  allStepsMustSucceed?: boolean;
  minStepsSucceeded?: number;
  responseMustContain?: string[];
  responseMustNotContain?: string[];
}

export interface EvalCase {
  id: string;
  prompt: string;
  category: EvalCaseCategory;
  resetBefore?: boolean;
  skipConsensus?: boolean;
  trials?: number;
  expectations: EvalExpectations;
  /** Valida resposta do agente contra consulta independente ao banco. */
  dataCoherence?: string;
  /** Agrupa casos executados em sequência no mesmo trial (sem reset entre eles). */
  chainGroup?: string;
  /** Ordem dentro do chainGroup (1 = primeiro). */
  chainOrder?: number;
  llmJudgeHint?: string;
}

export interface EvalCasesFile {
  trials: number;
  cases: EvalCase[];
}

export interface StructuralCheck {
  name: string;
  passed: boolean;
  detail?: string;
}

export interface TrialResult {
  caseId: string;
  trial: number;
  prompt: string;
  passed: boolean;
  structuralPassed: boolean;
  dataCoherencePassed?: boolean;
  llmJudgePassed?: boolean;
  llmJudgeScore?: number;
  llmJudgeReasoning?: string;
  durationMs: number;
  failures: string[];
  structuralChecks: StructuralCheck[];
  dataCoherenceChecks?: StructuralCheck[];
  snapshot: {
    analysisStatus: string;
    planStatus: string | null;
    planTools: string[];
    executionSummary: Array<{
      toolName: string;
      success: boolean;
      error?: string;
    }>;
    userResponse: string;
    groundTruth?: Record<string, unknown>;
  };
  fullResult?: HandlePromptResult;
}

export interface CaseSummary {
  caseId: string;
  trials: number;
  passes: number;
  fails: number;
  passRate: number;
}

export interface EvalReport {
  runId: string;
  startedAt: string;
  finishedAt: string;
  durationMs: number;
  config: {
    trialsPerCase: number;
    caseIds: string[];
    withLlmJudge: boolean;
    resetBeforeEachTrial: boolean;
  };
  overallPassRate: number;
  totalPasses: number;
  totalFails: number;
  byCase: CaseSummary[];
  topFailureReasons: Array<{ reason: string; count: number; caseId?: string }>;
}
