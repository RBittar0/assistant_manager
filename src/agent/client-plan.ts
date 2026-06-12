import type { Plan } from "../types/plan.js";
import {
  extractMinSpentFromPrompt,
  extractSpendingPeriod,
  promptAsksTopSpendersWithoutCoupons,
} from "../utils/client-reference.js";

/**
 * Pedidos que combinam gasto mínimo + "nunca usaram cupom" bastam com
 * clients.topSpenders — cada item já traz spent e couponsUsed.
 */
export function applyTopSpendersPlanFromPrompt(
  plan: Plan,
  userPrompt: string,
): Plan {
  if (!promptAsksTopSpendersWithoutCoupons(userPrompt)) {
    return plan;
  }

  const minSpent = extractMinSpentFromPrompt(userPrompt) ?? 500;
  const period = extractSpendingPeriod(userPrompt) ?? "month";

  return {
    ...plan,
    intent: "Listar top spenders que nunca usaram cupom",
    steps: [
      {
        id: "top-spenders",
        toolName: "clients.topSpenders",
        description: `Clientes com gasto > R$${minSpent} — filtrar couponsUsed === 0`,
        parameters: {
          period,
          minSpent,
          limit: 100,
        },
        dependsOn: [],
        requiresConfirmation: false,
      },
    ],
    risks: [],
    confirmationsRequired: [],
  };
}
