import fs from "node:fs";
import path from "node:path";
import type { DionisioClient } from "../api/dionisio-client.js";
import type { Orchestrator } from "../agent/orchestrator.js";
import type { OpenRouterClient } from "../llm/openrouter-client.js";
import { judgeWithLlm, resolveLlmJudgePassed } from "./llm-judge.js";
import { evaluateDataCoherence } from "./data-coherence-evaluator.js";
import { writeFullReport, writeTrialDetail, publishLatestReport } from "./report-writer.js";
import { evaluateStructurally } from "./structural-evaluator.js";
import type {
  CaseSummary,
  EvalCase,
  EvalCasesFile,
  EvalReport,
  TrialResult,
} from "./types.js";

type EvalUnit =
  | { kind: "single"; evalCase: EvalCase }
  | { kind: "chain"; cases: EvalCase[] };

function buildEvalUnits(cases: EvalCase[]): EvalUnit[] {
  const units: EvalUnit[] = [];
  const chainStarted = new Set<string>();

  for (const evalCase of cases) {
    if (!evalCase.chainGroup) {
      units.push({ kind: "single", evalCase });
      continue;
    }

    if (chainStarted.has(evalCase.chainGroup)) continue;
    chainStarted.add(evalCase.chainGroup);

    const chainCases = cases
      .filter((item) => item.chainGroup === evalCase.chainGroup)
      .sort((a, b) => (a.chainOrder ?? 0) - (b.chainOrder ?? 0));

    units.push({ kind: "chain", cases: chainCases });
  }

  return units;
}

export interface EvalRunnerOptions {
  casesPath: string;
  outputDir: string;
  /** Pasta visível no IDE para cópia do relatório (ex.: reports/) */
  reportsDir?: string;
  trials?: number;
  /** Quando true, --trials da CLI substitui trials por caso em cases.json */
  overrideCaseTrials?: boolean;
  caseIds?: string[];
  withLlmJudge?: boolean;
  resetBeforeEachTrial?: boolean;
}

function trialsForCase(
  evalCase: EvalCase,
  defaultTrials: number,
  overrideCaseTrials?: boolean,
): number {
  if (overrideCaseTrials) return defaultTrials;
  return evalCase.trials ?? defaultTrials;
}

export interface EvalRunnerDeps {
  orchestrator: Orchestrator;
  dionisioClient: DionisioClient;
  llm?: OpenRouterClient;
}

function loadCases(filePath: string): EvalCasesFile {
  const raw = fs.readFileSync(filePath, "utf8");
  return JSON.parse(raw) as EvalCasesFile;
}

async function resetStore(client: DionisioClient): Promise<void> {
  await client.post("/reset");
}

function aggregateFailureReasons(
  trials: TrialResult[],
): EvalReport["topFailureReasons"] {
  const counts = new Map<string, { reason: string; count: number; caseId?: string }>();

  for (const trial of trials) {
    if (trial.passed) continue;
    for (const failure of trial.failures) {
      const key = `${trial.caseId}::${failure}`;
      const existing = counts.get(key);
      if (existing) {
        existing.count++;
      } else {
        counts.set(key, { reason: failure, count: 1, caseId: trial.caseId });
      }
    }
  }

  return [...counts.values()]
    .sort((a, b) => b.count - a.count)
    .slice(0, 15);
}

function buildCaseSummaries(
  trials: TrialResult[],
  caseIds: string[],
): CaseSummary[] {
  return caseIds.map((caseId) => {
    const caseTrials = trials.filter((trial) => trial.caseId === caseId);
    const passes = caseTrials.filter((trial) => trial.passed).length;
    const fails = caseTrials.length - passes;
    return {
      caseId,
      trials: caseTrials.length,
      passes,
      fails,
      passRate: caseTrials.length > 0 ? passes / caseTrials.length : 0,
    };
  });
}

function writeFailureDetail(
  failuresDir: string,
  trial: TrialResult,
): void {
  if (trial.passed || !trial.fullResult) return;

  const filePath = path.join(
    failuresDir,
    `${trial.caseId}-trial-${trial.trial}.json`,
  );
  fs.writeFileSync(
    filePath,
    JSON.stringify(
      {
        caseId: trial.caseId,
        trial: trial.trial,
        prompt: trial.prompt,
        failures: trial.failures,
        structuralChecks: trial.structuralChecks,
        result: trial.fullResult,
      },
      null,
      2,
    ),
    "utf8",
  );
}

async function runSingleTrial(
  evalCase: EvalCase,
  trialNumber: number,
  deps: EvalRunnerDeps,
  options: EvalRunnerOptions,
  chainContext?: { skipReset: boolean },
): Promise<TrialResult> {
  const started = Date.now();
  const shouldReset =
    !chainContext?.skipReset &&
    options.resetBeforeEachTrial !== false &&
    evalCase.resetBefore !== false;

  if (shouldReset) {
    process.stdout.write("    reset... ");
    await resetStore(deps.dionisioClient);
    process.stdout.write("ok | ");
  }

  process.stdout.write("agente... ");

  const fullResult = await deps.orchestrator.handlePrompt(evalCase.prompt, {
    evalMode: true,
    logSink: "silent",
  });

  process.stdout.write("ok | ");

  const durationMs = Date.now() - started;

  const structural = evaluateStructurally(evalCase, fullResult);

  if (evalCase.dataCoherence) {
    process.stdout.write("db... ");
  }

  const coherence = evalCase.dataCoherence
    ? await evaluateDataCoherence(evalCase, fullResult, deps.dionisioClient)
    : { passed: true, checks: [], failures: [], groundTruth: undefined };

  if (evalCase.dataCoherence) {
    process.stdout.write(coherence.passed ? "ok | " : "fail | ");
  }

  const failures = [...structural.failures, ...coherence.failures];
  const structuralChecks = [
    ...structural.structuralChecks,
    ...coherence.checks,
  ];
  const structuralPassed = structural.structuralPassed && coherence.passed;
  const snapshot = {
    ...structural.snapshot,
    ...(coherence.groundTruth ? { groundTruth: coherence.groundTruth } : {}),
  };

  let llmJudgePassed: boolean | undefined;
  let llmJudgeScore: number | undefined;
  let llmJudgeReasoning: string | undefined;

  if (options.withLlmJudge && deps.llm?.isConfigured()) {
    process.stdout.write("juiz... ");
    try {
      const judge = await judgeWithLlm(evalCase, fullResult, deps.llm);
      llmJudgePassed = resolveLlmJudgePassed(judge);
      llmJudgeScore = judge.score;
      llmJudgeReasoning = judge.reasoning;
      process.stdout.write(llmJudgePassed ? "ok | " : "fail | ");
    } catch (error) {
      llmJudgePassed = false;
      llmJudgeReasoning =
        error instanceof Error ? error.message : String(error);
      failures.push(`Juiz LLM falhou: ${llmJudgeReasoning}`);
      process.stdout.write("erro | ");
    }
  }

  const passed = options.withLlmJudge
    ? structuralPassed && (llmJudgePassed ?? false)
    : structuralPassed;

  return {
    caseId: evalCase.id,
    trial: trialNumber,
    prompt: evalCase.prompt,
    passed,
    structuralPassed,
    dataCoherencePassed: evalCase.dataCoherence ? coherence.passed : undefined,
    llmJudgePassed,
    llmJudgeScore,
    llmJudgeReasoning,
    durationMs,
    failures,
    structuralChecks,
    dataCoherenceChecks: evalCase.dataCoherence ? coherence.checks : undefined,
    snapshot,
    fullResult,
  };
}

export async function runEvals(
  deps: EvalRunnerDeps,
  options: EvalRunnerOptions,
): Promise<{ report: EvalReport; trials: TrialResult[]; outputDir: string }> {
  const casesFile = loadCases(options.casesPath);
  const defaultTrials = options.trials ?? casesFile.trials ?? 7;

  let cases = casesFile.cases;
  if (options.caseIds?.length) {
    const allowed = new Set(options.caseIds);
    cases = cases.filter((evalCase) => allowed.has(evalCase.id));
  }

  const runId = new Date().toISOString().replace(/[:.]/g, "-");
  const outputDir = path.join(options.outputDir, runId);
  const failuresDir = path.join(outputDir, "failures");
  const detailsDir = path.join(outputDir, "details");
  fs.mkdirSync(failuresDir, { recursive: true });
  fs.mkdirSync(detailsDir, { recursive: true });
  const trialDetails: ReturnType<typeof writeTrialDetail>[] = [];

  const startedAt = new Date().toISOString();
  const runStarted = Date.now();
  const allTrials: TrialResult[] = [];
  const units = buildEvalUnits(cases);

  console.log(`\nEval run ${runId}`);
  console.log(`Unidades: ${units.map((unit) => unitLabel(unit)).join(", ")}`);
  console.log(
    `Trials por unidade: ${defaultTrials}${options.overrideCaseTrials ? " (forçado via CLI)" : ""}`,
  );
  console.log(`Juiz LLM: ${options.withLlmJudge ? "sim" : "não"}`);
  console.log(`Reset antes de cada trial: sim\n`);

  for (const unit of units) {
    const trialsForUnit =
      unit.kind === "single"
        ? trialsForCase(unit.evalCase, defaultTrials, options.overrideCaseTrials)
        : Math.max(
            ...unit.cases.map((evalCase) =>
              trialsForCase(evalCase, defaultTrials, options.overrideCaseTrials),
            ),
          );

    console.log(`▶ ${unitLabel(unit)} (${trialsForUnit} trials)`);

    for (let trial = 1; trial <= trialsForUnit; trial++) {
      const casesInTrial =
        unit.kind === "single" ? [unit.evalCase] : unit.cases;

      for (let index = 0; index < casesInTrial.length; index++) {
        const evalCase = casesInTrial[index]!;
        const chainPrefix =
          unit.kind === "chain"
            ? `  trial ${trial}/${trialsForUnit} [${index + 1}/${casesInTrial.length}] ${evalCase.id}: `
            : `  trial ${trial}/${trialsForUnit}: `;

        process.stdout.write(chainPrefix);

        const result = await runSingleTrial(
          evalCase,
          trial,
          deps,
          options,
          unit.kind === "chain"
            ? { skipReset: index > 0 || evalCase.resetBefore === false }
            : undefined,
        );
        allTrials.push(result);

        const status = result.passed ? "PASS" : "FAIL";
        console.log(`${status} (${result.durationMs}ms)`);

        if (!result.passed) {
          for (const failure of result.failures.slice(0, 3)) {
            console.log(`    ↳ ${failure}`);
          }
        }

        fs.appendFileSync(
          path.join(outputDir, "trials.jsonl"),
          `${JSON.stringify({
            caseId: result.caseId,
            trial: result.trial,
            chainGroup: evalCase.chainGroup,
            chainOrder: evalCase.chainOrder,
            passed: result.passed,
            structuralPassed: result.structuralPassed,
            dataCoherencePassed: result.dataCoherencePassed,
            llmJudgePassed: result.llmJudgePassed,
            llmJudgeScore: result.llmJudgeScore,
            llmJudgeReasoning: result.llmJudgeReasoning,
            durationMs: result.durationMs,
            failures: result.failures,
            snapshot: result.snapshot,
          })}\n`,
          "utf8",
        );

        trialDetails.push(
          writeTrialDetail(detailsDir, result, {
            chainGroup: evalCase.chainGroup,
            chainOrder: evalCase.chainOrder,
          }),
        );

        writeFailureDetail(failuresDir, result);

        if (!result.passed && unit.kind === "chain") {
          console.log("    ↳ cadeia interrompida — próximos passos ignorados neste trial");
          break;
        }
      }

      if (unit.kind === "single") {
        const caseTrials = allTrials.filter(
          (item) => item.caseId === unit.evalCase.id && item.trial === trial,
        );
        const passes = caseTrials.filter((item) => item.passed).length;
        if (caseTrials.length > 0) {
          console.log(
            `  → ${unit.evalCase.id}: ${passes}/${caseTrials.length} (${Math.round((passes / caseTrials.length) * 100)}%)\n`,
          );
        }
      }
    }

    if (unit.kind === "chain") {
      for (const evalCase of unit.cases) {
        const caseTrials = allTrials.filter((item) => item.caseId === evalCase.id);
        const passes = caseTrials.filter((item) => item.passed).length;
        console.log(
          `  → ${evalCase.id}: ${passes}/${caseTrials.length} (${caseTrials.length > 0 ? Math.round((passes / caseTrials.length) * 100) : 0}%)`,
        );
      }
      console.log("");
    }
  }

  const finishedAt = new Date().toISOString();
  const durationMs = Date.now() - runStarted;
  const totalPasses = allTrials.filter((trial) => trial.passed).length;
  const totalFails = allTrials.length - totalPasses;

  const report: EvalReport = {
    runId,
    startedAt,
    finishedAt,
    durationMs,
    config: {
      trialsPerCase: defaultTrials,
      caseIds: cases.map((c) => c.id),
      withLlmJudge: Boolean(options.withLlmJudge),
      resetBeforeEachTrial: options.resetBeforeEachTrial !== false,
    },
    overallPassRate: allTrials.length > 0 ? totalPasses / allTrials.length : 0,
    totalPasses,
    totalFails,
    byCase: buildCaseSummaries(
      allTrials,
      cases.map((c) => c.id),
    ),
    topFailureReasons: aggregateFailureReasons(allTrials),
  };

  fs.writeFileSync(
    path.join(outputDir, "summary.json"),
    JSON.stringify(report, null, 2),
    "utf8",
  );

  writeFullReport(outputDir, report, trialDetails);

  const latestReportDir = options.reportsDir
    ? publishLatestReport(outputDir, options.reportsDir)
    : undefined;

  console.log("--- Resumo ---");
  console.log(`Pass rate geral: ${Math.round(report.overallPassRate * 100)}% (${totalPasses}/${allTrials.length})`);
  for (const summary of report.byCase) {
    console.log(
      `  ${summary.caseId}: ${Math.round(summary.passRate * 100)}% (${summary.passes}/${summary.trials})`,
    );
  }
  console.log(`\nRelatórios (test-results está no .gitignore — use reports/latest no IDE):`);
  if (latestReportDir) {
    console.log(`  ${latestReportDir}/report.md`);
    console.log(`  ${latestReportDir}/full-report.json`);
    console.log(`  ${latestReportDir}/details/`);
  }
  console.log(`  ${outputDir}/summary.json`);
  console.log(`  ${outputDir}/full-report.json`);
  console.log(`  ${outputDir}/report.md`);
  console.log(`  ${outputDir}/details/ (todos os trials)`);

  return { report, trials: allTrials, outputDir };
}

function unitLabel(unit: EvalUnit): string {
  if (unit.kind === "single") return unit.evalCase.id;
  return `${unit.cases[0]!.chainGroup} (${unit.cases.map((item) => item.id).join(" → ")})`;
}
