import type { ToolMetadata } from "../types/tool.js";
import type { RequestAnalysisResult } from "../types/request-analysis.js";

const DOMAIN_KEYWORDS: Record<string, string[]> = {
  clientes: ["cliente", "clientes", "cadastro", "fidelidade", "inativos"],
  reservas: [
    "reserva",
    "reservas",
    "mesa",
    "mesas",
    "remarcar",
    "remarca",
    "agendamento",
    "agenda",
  ],
  pedidos: ["pedido", "pedidos", "comanda"],
  cupons: ["cupom", "cupons", "desconto"],
  promocoes: [
    "promoção",
    "promocao",
    "promoções",
    "promocoes",
    "campanha",
  ],
  delivery: ["delivery", "entrega", "pausa"],
  ifood: ["ifood", "i-food"],
  loja: ["loja", "cardápio", "cardapio", "prato", "menu", "funcionamento"],
  analytics: [
    "relatório",
    "relatorio",
    "analytics",
    "gastaram",
    "métrica",
    "faturamento",
  ],
};

export function matchToolsByPrompt(
  userPrompt: string,
  availableTools: ToolMetadata[],
): ToolMetadata[] {
  const normalized = userPrompt.toLowerCase();

  const matchedDomains = Object.entries(DOMAIN_KEYWORDS)
    .filter(([, keywords]) =>
      keywords.some((keyword) => normalized.includes(keyword)),
    )
    .map(([domain]) => domain);

  if (matchedDomains.length === 0) {
    return [];
  }

  return availableTools.filter((tool) =>
    matchedDomains.includes(tool.domain.toLowerCase()),
  );
}

export function checkFeasibility(
  userPrompt: string,
  availableTools: ToolMetadata[],
  relevantTools: string[],
): Pick<RequestAnalysisResult, "status" | "refusalReason"> | null {
  const trimmed = userPrompt.trim();

  if (trimmed.length < 3) {
    return {
      status: "needs_clarification",
      refusalReason: undefined,
    };
  }

  if (relevantTools.length === 0) {
    return {
      status: "not_supported",
      refusalReason:
        "Não encontrei tools disponíveis para atender este pedido com as capacidades atuais do agente.",
    };
  }

  const matched = matchToolsByPrompt(userPrompt, availableTools);
  if (matched.length === 0 && relevantTools.length === 0) {
    return {
      status: "not_supported",
      refusalReason:
        "O pedido não corresponde a nenhum domínio suportado pelas tools registradas.",
    };
  }

  return null;
}
