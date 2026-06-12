export interface CliArgs {
  userPrompt: string;
  testApi: boolean;
  testToolName: string;
  testParamsRaw?: string;
  planOnly: boolean;
  consensusRuns?: number;
  skipConsensus: boolean;
}

const DEFAULT_PROMPT =
  "Remarca a reserva do João de quinta para sábado no mesmo horário e confirma se tem mesa.";

export function parseCliArgs(argv: string[]): CliArgs {
  let testApi = false;
  let planOnly = false;
  let skipConsensus = false;
  let consensusRuns: number | undefined;
  let testToolName = "clients.list";
  let testParamsRaw: string | undefined;
  const promptParts: string[] = [];

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];

    if (arg === "--test-api") {
      testApi = true;
      const next = argv[i + 1];
      if (next && !next.startsWith("--")) {
        testToolName = next;
        i++;
        const params = argv[i + 1];
        if (params && !params.startsWith("--")) {
          testParamsRaw = params;
          i++;
        }
      }
      continue;
    }

    if (arg === "--plan-only") {
      planOnly = true;
      continue;
    }

    if (arg === "--skip-consensus") {
      skipConsensus = true;
      continue;
    }

    if (arg === "--consensus-runs") {
      const next = argv[i + 1];
      if (next && !next.startsWith("--")) {
        consensusRuns = Number.parseInt(next, 10);
        i++;
      }
      continue;
    }

    if (arg === "--prompt") {
      const next = argv[i + 1];
      if (next && !next.startsWith("--")) {
        promptParts.push(next);
        i++;
      }
      continue;
    }

    if (!arg.startsWith("--")) {
      promptParts.push(arg);
    }
  }

  const userPrompt = promptParts.join(" ").trim() || DEFAULT_PROMPT;

  return {
    userPrompt,
    testApi,
    testToolName,
    testParamsRaw,
    planOnly,
    consensusRuns,
    skipConsensus,
  };
}
