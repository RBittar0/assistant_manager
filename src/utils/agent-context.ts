import { formatDateContextForPrompt } from "./date-context.js";

/** Lembrete ao operador — cada mensagem é independente. */
export const NO_MEMORY_OPERATOR_REMINDER =
  "Não tenho memória das mensagens anteriores — envie o pedido completo em uma única mensagem.";

/** Pedido referencia conversa anterior sem dados concretos neste turno. */
export function promptReferencesMissingSessionContext(
  userPrompt: string,
): boolean {
  const normalized = userPrompt
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase();

  if (
    /\b(aquilo|isso)\s+que\s+(combinamos|falamos|pedi|combinei|acordamos)\b/.test(
      normalized,
    )
  ) {
    return true;
  }

  if (/\b(o\s+que|aquilo\s+que)\s+(combinamos|falamos|pedi|combinei)\b/.test(normalized)) {
    return true;
  }

  if (/\bcombinamos\s+(ontem|anteontem|antes|na\s+semana\s+passada)\b/.test(normalized)) {
    return true;
  }

  if (/\b(faz|faca|faça|execute)\s+aquilo\b/.test(normalized)) {
    return true;
  }

  if (
    /\b(confirma|confirme|faz|faca|faça)\s+o\s+que\s+(pedi|combinei|falei|acordamos)\b/.test(
      normalized,
    )
  ) {
    return true;
  }

  if (
    /\b(cliente|reserva|pedido|cupom)\s+que\s+(criamos|cadastramos|falamos|mencionamos)\b/.test(
      normalized,
    )
  ) {
    return true;
  }

  if (/\b(com\s+o\s+telefone\s+que\s+passei)\b/.test(normalized)) {
    return true;
  }

  return false;
}

/** Contexto de sessão — sem memória entre mensagens. */
export function formatSessionContextForPrompt(): string {
  return `Contexto de sessão:
- Você NÃO possui memória das mensagens anteriores. Cada pedido é processado de forma isolada.
- Você só vê o pedido atual — não há histórico de conversa, contexto prévio nem resultados de interações passadas.
- Referências como "aquela reserva", "o cliente que criamos", "com o telefone que passei" ou "confirma o que pedi antes" indicam informação incompleta neste turno: peça os dados explícitos (nome, data, horário, telefone, id) no pedido atual.
- Não presuma que ações anteriores foram executadas — baseie-se apenas no pedido atual e nos resultados da execução deste turno.`;
}

/** Bloco completo de contexto para prompts do LLM (sessão + data). */
export function formatAgentContextForPrompt(now: Date = new Date()): string {
  return `${formatSessionContextForPrompt()}

${formatDateContextForPrompt(now)}`;
}
