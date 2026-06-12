import { formatDateContextForPrompt } from "./date-context.js";

/** Lembrete ao operador — cada mensagem é independente. */
export const NO_MEMORY_OPERATOR_REMINDER =
  "Não tenho memória das mensagens anteriores — envie o pedido completo em uma única mensagem.";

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
