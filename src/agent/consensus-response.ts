import type { ConsensusResult } from "../safety/consensus-validator.js";

export function buildConsensusResponse(result: ConsensusResult): string {
  const status = result.passed ? "APROVADO" : "REJEITADO";
  const lines = [
    `Status: ${status}`,
    `Votos alinhados: ${result.alignedCount}/${result.runs} (mínimo: ${result.requiredCount})`,
    "",
    "Votos:",
  ];

  for (const vote of result.votes) {
    const label = vote.aligned ? "alinhado" : "divergente";
    lines.push(`  ${vote.run}. [${label}] ${vote.reasoning}`);
  }

  return lines.join("\n");
}
