import fs from "node:fs";
import path from "node:path";
import type { EvalReport, TrialResult } from "./types.js";

export interface TrialDetailRecord {
  caseId: string;
  trial: number;
  chainGroup?: string;
  chainOrder?: number;
  passed: boolean;
  prompt: string;
  userResponse: string;
  durationMs: number;
  failures: string[];
  structuralPassed: boolean;
  dataCoherencePassed?: boolean;
  llmJudgePassed?: boolean;
  llmJudgeScore?: number;
  llmJudgeReasoning?: string;
  structuralChecks: TrialResult["structuralChecks"];
  dataCoherenceChecks?: TrialResult["dataCoherenceChecks"];
  snapshot: TrialResult["snapshot"];
  analysis: {
    status: string;
    intent: string;
    relevantTools: string[];
  } | null;
  plan: {
    status: string | null;
    intent: string | null;
    steps: Array<{
      id: string;
      toolName: string;
      description: string;
      success?: boolean;
      error?: string;
    }>;
  } | null;
  execution: Array<{
    stepId: string;
    toolName: string;
    success: boolean;
    error?: string;
    data?: unknown;
  }>;
}

function buildTrialDetail(trial: TrialResult): TrialDetailRecord {
  const full = trial.fullResult;

  return {
    caseId: trial.caseId,
    trial: trial.trial,
    passed: trial.passed,
    prompt: trial.prompt,
    userResponse: trial.snapshot.userResponse,
    durationMs: trial.durationMs,
    failures: trial.failures,
    structuralPassed: trial.structuralPassed,
    dataCoherencePassed: trial.dataCoherencePassed,
    llmJudgePassed: trial.llmJudgePassed,
    llmJudgeScore: trial.llmJudgeScore,
    llmJudgeReasoning: trial.llmJudgeReasoning,
    structuralChecks: trial.structuralChecks,
    dataCoherenceChecks: trial.dataCoherenceChecks,
    snapshot: trial.snapshot,
    analysis: full
      ? {
          status: full.analysis.status,
          intent: full.analysis.intent,
          relevantTools: full.analysis.relevantTools,
        }
      : null,
    plan: full?.planResult
      ? {
          status: full.planResult.status,
          intent: full.planResult.intent,
          steps:
            full.planResult.plan?.steps.map((step) => {
              const executed = full.execution?.find(
                (entry) => entry.stepId === step.id,
              );
              return {
                id: step.id,
                toolName: step.toolName,
                description: step.description,
                success: executed?.result.success,
                error: executed?.result.success
                  ? undefined
                  : executed?.result.error,
              };
            }) ?? [],
        }
      : null,
    execution:
      full?.execution?.map((entry) => ({
        stepId: entry.stepId,
        toolName: entry.toolName,
        success: entry.result.success,
        error: entry.result.success ? undefined : entry.result.error,
        data: entry.result.success ? entry.result.data : undefined,
      })) ?? trial.snapshot.executionSummary.map((entry) => ({
        stepId: entry.toolName,
        toolName: entry.toolName,
        success: entry.success,
        error: entry.error,
      })),
  };
}

function formatExecutionLog(execution: TrialDetailRecord["execution"]): string {
  if (execution.length === 0) return "_Nenhum step executado._";

  return execution
    .map((entry) => {
      const status = entry.success ? "ok" : `erro: ${entry.error ?? "?"}`;
      const data =
        entry.success && entry.data !== undefined
          ? `\n    dados: ${JSON.stringify(entry.data)}`
          : "";
      return `- **${entry.toolName}** (${entry.stepId}): ${status}${data}`;
    })
    .join("\n");
}

function formatTrialSection(detail: TrialDetailRecord): string {
  const lines = [
    `### ${detail.caseId} — trial ${detail.trial}`,
    "",
    `**Pergunta:** ${detail.prompt}`,
    "",
    `**Resposta:** ${detail.userResponse}`,
    "",
    "**Execução:**",
    formatExecutionLog(detail.execution),
  ];

  if (detail.llmJudgePassed !== undefined) {
    lines.push(
      "",
      `**Juiz LLM:** ${detail.llmJudgePassed ? "PASS" : "FAIL"} (score ${detail.llmJudgeScore ?? "?"})`,
      detail.llmJudgeReasoning ? `> ${detail.llmJudgeReasoning}` : "",
    );
  }

  if (detail.failures.length > 0) {
    lines.push("", "**Falhas:**", ...detail.failures.map((f) => `- ${f}`));
  }

  return lines.filter(Boolean).join("\n");
}

export function writeTrialDetail(
  detailsDir: string,
  trial: TrialResult,
  meta?: { chainGroup?: string; chainOrder?: number },
): TrialDetailRecord {
  const detail: TrialDetailRecord = {
    ...buildTrialDetail(trial),
    ...(meta?.chainGroup ? { chainGroup: meta.chainGroup } : {}),
    ...(meta?.chainOrder ? { chainOrder: meta.chainOrder } : {}),
  };

  const filePath = path.join(
    detailsDir,
    `${detail.caseId}-trial-${detail.trial}.json`,
  );
  fs.writeFileSync(filePath, JSON.stringify(detail, null, 2), "utf8");
  return detail;
}

export function writeFullReport(
  outputDir: string,
  report: EvalReport,
  details: TrialDetailRecord[],
): void {
  const passed = details.filter((detail) => detail.passed);
  const failed = details.filter((detail) => !detail.passed);

  const fullReport = {
    summary: report,
    totals: {
      trials: details.length,
      passed: passed.length,
      failed: failed.length,
    },
    passed,
    failed,
  };

  fs.writeFileSync(
    path.join(outputDir, "full-report.json"),
    JSON.stringify(fullReport, null, 2),
    "utf8",
  );

  const md = [
    `# Relatório de eval — ${report.runId}`,
    "",
    `**Início:** ${report.startedAt}`,
    `**Fim:** ${report.finishedAt}`,
    `**Duração:** ${Math.round(report.durationMs / 1000)}s`,
    `**Trials por caso:** ${report.config.trialsPerCase}`,
    `**Juiz LLM:** ${report.config.withLlmJudge ? "sim" : "não"}`,
    `**Pass rate:** ${Math.round(report.overallPassRate * 100)}% (${report.totalPasses}/${details.length})`,
    "",
    "## Resumo por caso",
    "",
    ...report.byCase.map(
      (summary) =>
        `- **${summary.caseId}:** ${Math.round(summary.passRate * 100)}% (${summary.passes}/${summary.trials})`,
    ),
    "",
    report.topFailureReasons.length > 0
      ? [
          "## Motivos de falha mais frequentes",
          "",
          ...report.topFailureReasons.map(
            (item) =>
              `- ${item.reason}${item.caseId ? ` (${item.caseId})` : ""} — ${item.count}x`,
          ),
        ].join("\n")
      : "",
    "",
    `## Aprovados (${passed.length})`,
    "",
    ...(passed.length > 0
      ? passed.map((detail) => formatTrialSection(detail))
      : ["_Nenhum trial aprovado._"]),
    "",
    `## Reprovados (${failed.length})`,
    "",
    ...(failed.length > 0
      ? failed.map((detail) => formatTrialSection(detail))
      : ["_Nenhum trial reprovado._"]),
    "",
  ]
    .filter((line) => line !== undefined)
    .join("\n");

  fs.writeFileSync(path.join(outputDir, "report.md"), md, "utf8");
}

export function publishLatestReport(
  outputDir: string,
  reportsRoot: string,
): string {
  const latestDir = path.join(reportsRoot, "latest");
  fs.mkdirSync(latestDir, { recursive: true });

  for (const fileName of ["report.md", "full-report.json", "summary.json"]) {
    const source = path.join(outputDir, fileName);
    if (fs.existsSync(source)) {
      fs.copyFileSync(source, path.join(latestDir, fileName));
    }
  }

  const detailsSource = path.join(outputDir, "details");
  const detailsTarget = path.join(latestDir, "details");
  if (fs.existsSync(detailsSource)) {
    fs.rmSync(detailsTarget, { recursive: true, force: true });
    fs.cpSync(detailsSource, detailsTarget, { recursive: true });
  }

  fs.writeFileSync(
    path.join(latestDir, "run-id.txt"),
    `${path.basename(outputDir)}\n${outputDir}\n`,
    "utf8",
  );

  return latestDir;
}
