import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const CASES_PATH = path.join(ROOT, "tests", "cases.json");

interface CliOptions {
  trials?: number;
  overrideCaseTrials?: boolean;
  caseIds?: string[];
  withLlmJudge: boolean;
  listCases: boolean;
  outputDir: string;
  reportsDir: string;
}

function parseArgs(argv: string[]): CliOptions {
  const options: CliOptions = {
    withLlmJudge: false,
    listCases: false,
    outputDir: path.join(ROOT, "test-results"),
    reportsDir: path.join(ROOT, "reports"),
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];

    if (arg === "--trials") {
      options.trials = Number.parseInt(argv[++i] ?? "7", 10);
      options.overrideCaseTrials = true;
      continue;
    }

    if (arg === "--case") {
      const value = argv[++i];
      if (value) {
        options.caseIds = [...(options.caseIds ?? []), value];
      }
      continue;
    }

    if (arg === "--cases") {
      const value = argv[++i];
      if (value) {
        options.caseIds = value.split(",").map((id) => id.trim());
      }
      continue;
    }

    if (arg === "--with-llm-judge") {
      options.withLlmJudge = true;
      continue;
    }

    if (arg === "--list-cases") {
      options.listCases = true;
      continue;
    }

    if (arg === "--output-dir") {
      const value = argv[++i];
      if (value) options.outputDir = path.resolve(value);
      continue;
    }
  }

  return options;
}

function listCases(): void {
  const raw = fs.readFileSync(CASES_PATH, "utf8");
  const data = JSON.parse(raw) as { cases: Array<{ id: string; prompt: string }> };
  for (const evalCase of data.cases) {
    console.log(`${evalCase.id}: ${evalCase.prompt}`);
  }
}

async function main(): Promise<void> {
  console.log("[eval] iniciando...");

  const options = parseArgs(process.argv.slice(2));

  if (options.listCases) {
    listCases();
    return;
  }

  console.log("[eval] carregando módulos do agente...");
  const [{ Orchestrator }, { OpenRouterClient }, { runEvals }, { loadEnv }] =
    await Promise.all([
      import("../src/agent/orchestrator.js"),
      import("../src/llm/openrouter-client.js"),
      import("../src/testing/eval-runner.js"),
      import("../src/utils/env.js"),
    ]);

  console.log("[eval] módulos carregados.");

  const env = loadEnv();
  const orchestrator = new Orchestrator({ env });

  const llm =
    env.OPENROUTER_API_KEY && env.OPENROUTER_MODEL
      ? new OpenRouterClient({
          apiKey: env.OPENROUTER_API_KEY,
          model: env.OPENROUTER_MODEL,
        })
      : undefined;

  if (options.withLlmJudge && !llm?.isConfigured()) {
    console.error("--with-llm-judge requer OPENROUTER_API_KEY e OPENROUTER_MODEL");
    process.exit(1);
  }

  const trials = options.trials ?? 7;
  const caseLabel = options.caseIds?.length
    ? `${options.caseIds.length} caso(s)`
    : "todos os casos";
  console.log(
    `[eval] ${caseLabel} × ${trials} trial(s)${options.overrideCaseTrials ? " (forçado)" : ""} — reset antes de cada trial.`,
  );
  console.log("[eval] cada trial chama o LLM várias vezes; pode levar minutos.\n");

  const { report } = await runEvals(
    {
      orchestrator,
      dionisioClient: orchestrator.getDionisioClient(),
      llm,
    },
    {
      casesPath: CASES_PATH,
      outputDir: options.outputDir,
      reportsDir: options.reportsDir,
      trials: options.trials,
      overrideCaseTrials: options.overrideCaseTrials,
      caseIds: options.caseIds,
      withLlmJudge: options.withLlmJudge,
      resetBeforeEachTrial: true,
    },
  );

  process.exit(report.overallPassRate < 1 ? 1 : 0);
}

main().catch((error: unknown) => {
  console.error("[eval] erro fatal:", error instanceof Error ? error.message : String(error));
  process.exit(1);
});
