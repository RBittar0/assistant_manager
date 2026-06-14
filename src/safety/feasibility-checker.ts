import type { ToolMetadata } from "../types/tool.js";
import type { RequestAnalysisResult } from "../types/request-analysis.js";
import { promptAsksIfoodConfirmOrder } from "../utils/ifood-reference.js";

const DOMAIN_KEYWORDS: Record<string, string[]> = {
  clientes: ["cliente", "clientes", "cadastro", "fidelidade", "inativos", "email", "e-mail"],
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
  cupons: ["cupom", "cupons", "cupon", "desconto"],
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
    "no-show",
    "comparec",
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

/**
 * Garante tools de lookup quando o pedido cita entidade por nome
 * mas a ação exige id (ex: desativar cupom "teste" → coupons.list + coupons.deactivate).
 */
export function refineRelevantTools(
  userPrompt: string,
  toolNames: string[],
  availableTools: ToolMetadata[],
): string[] {
  const refined = new Set(toolNames);
  const normalized = userPrompt.toLowerCase();
  const byName = new Map(availableTools.map((tool) => [tool.name, tool]));

  const ensure = (name: string) => {
    if (byName.has(name)) refined.add(name);
  };

  if (/\b(cupom|cupons|cupon)\b/.test(normalized)) {
    if (/\b(desativ|inativ)\w*/.test(normalized)) {
      ensure("coupons.deactivate");
      if (!/\bcpn_[a-z0-9]+\b/.test(normalized)) {
        ensure("coupons.list");
      }
    }
    if (/\b(atualiz|edit|alter)\w*/.test(normalized)) {
      ensure("coupons.list");
      ensure("coupons.update");
    }
    if (/\b(detalh|consult|busc|ver|mostr)\w*/.test(normalized)) {
      ensure("coupons.list");
      ensure("coupons.get");
    }
    if (/\b(crie|criar|nova|novo)\b/.test(normalized)) {
      ensure("coupons.create");
    }
    if (/\binst[aâ]nci\w*\b/.test(normalized)) {
      ensure("coupons.list");
      ensure("coupons.instances");
    }
  }

  if (
    /\bcliente?s?\b/.test(normalized) &&
    /\b(?:possuem?|tem|com|receberam?|distribu)\w*/.test(normalized) &&
    /\bcupo[nm]s?\b/.test(normalized)
  ) {
    ensure("coupons.list");
    ensure("coupons.instances");
    ensure("clients.list");
  }

  if (
    /\b(campanha|reativ)\w*/.test(normalized) &&
    /\binativ\w*/.test(normalized)
  ) {
    ensure("clients.createGroup");
    ensure("coupons.create");
    ensure("coupons.assignGroup");
  }

  if (/\b(cliente|clientes)\b/.test(normalized)) {
    if (
      /\b(crie|criar|cadastre|cadastrar|registrar|novo)\b/.test(normalized)
    ) {
      ensure("clients.create");
    }
    if (
      /\b(atualiz|troc|alter)\w*/.test(normalized) &&
      /\b(email|e-mail)\b/.test(normalized)
    ) {
      ensure("clients.search");
      ensure("clients.update");
    }
    if (
      /\b(reserva|remarc|cancel|confirm)\w*/.test(normalized) &&
      !/\bcpn_|grp_/.test(normalized)
    ) {
      ensure("clients.search");
    }
  }

  if (/\b(agendamento|agendamentos|reserva|reservas)\b/.test(normalized)) {
    ensure("reservations.list");
    if (!/\bcli_[a-z0-9]+\b/.test(normalized)) {
      ensure("clients.search");
      ensure("clients.reservations");
    }
  }

  if (/\b(confirma|confirmar)\b/.test(normalized) && /\breserv/.test(normalized)) {
    ensure("reservations.confirm");
    ensure("clients.search");
    ensure("reservations.list");
  }

  if (
    /\b(atualiz|troc|alter)\w*/.test(normalized) &&
    /\b(email|e-mail)\b/.test(normalized)
  ) {
    ensure("clients.search");
    ensure("clients.update");
  }

  if (/\bifood\b/.test(normalized) || /\bi-food\b/.test(normalized)) {
    if (promptAsksIfoodConfirmOrder(userPrompt)) {
      ensure("ifood.list");
      ensure("ifood.confirm");
    } else if (
      /\b(pendent\w*|aguardando)\b/.test(normalized) &&
      /\b(quantos?|quantidade)\b/.test(normalized)
    ) {
      ensure("ifood.list");
    } else if (
      /\b(ultim\w*|mais\s+recente|detalh\w*|informa\w*|mostr\w*|consult\w*)\b/.test(
        normalized,
      ) &&
      /\bpedid\w*/.test(normalized)
    ) {
      ensure("ifood.list");
      ensure("ifood.get");
    }
    if (/\b(cancel\w*|despach\w*|envi\w*)\b/.test(normalized)) {
      ensure("ifood.list");
      ensure("ifood.get");
    }
  }

  return [...refined];
}

/** Pedidos interpretáveis cujo esclarecimento de campos faltantes fica no Planner. */
export function shouldDeferClarificationToPlanner(userPrompt: string): boolean {
  const normalized = userPrompt.toLowerCase();

  if (
    /\b(crie|criar|cadastre|cadastrar|registrar|novo)\b/.test(normalized) &&
    /\bcliente\b/.test(normalized)
  ) {
    return true;
  }

  if (
    /\b(crie|criar|nova|agende|agendar)\b/.test(normalized) &&
    /\b(reserva|agendamento)\b/.test(normalized)
  ) {
    return true;
  }

  if (/\b(remarc|reagend)\w*/.test(normalized) && /\breserv/.test(normalized)) {
    return true;
  }

  if (
    /\b(reserva|agendamento)\b/.test(normalized) &&
    /\b(?:quando|qual|que\s+horas?|listar?|mostr\w*|ver|consult\w*)\b/.test(
      normalized,
    )
  ) {
    return true;
  }

  if (
    /\b(campanha|reativ)\w*/.test(normalized) &&
    /\binativ\w*/.test(normalized)
  ) {
    return true;
  }

  if (/\binst[aâ]nci\w*\b/.test(normalized) && /\bcupo[nm]s?\b/.test(normalized)) {
    return true;
  }

  if (
    /\bcliente?s?\b/.test(normalized) &&
    /\bcupo[nm]s?\b/.test(normalized) &&
    /\b(?:possuem?|tem|com|quais|listar?|mostr\w*)\b/.test(normalized)
  ) {
    return true;
  }

  if (/\bifood\b/.test(normalized) && /\bpedid\w*/.test(normalized)) {
    return true;
  }

  if (promptAsksIfoodConfirmOrder(userPrompt)) {
    return true;
  }

  if (
    /\b(atualiz|troc|alter)\w*/.test(normalized) &&
    /\b(email|e-mail)\b/.test(normalized) &&
    (/\b\d{10,13}\b/.test(normalized) || /\bcliente\b/.test(normalized))
  ) {
    return true;
  }

  return false;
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
