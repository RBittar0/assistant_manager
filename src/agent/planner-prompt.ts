import type { PlanResult } from "../types/plan.js";
import type { RequestAnalysisResult } from "../types/request-analysis.js";
import type { ToolMetadata } from "../types/tool.js";
import { formatAgentContextForPrompt } from "../utils/agent-context.js";
import { formatToolForPlanner } from "../tools/enrich-metadata.js";

/** Campos obtíveis via API — o planner não deve pedir ao operador. */
export const ENTITY_RESOLUTION_GUIDE = `Resolução de dados SEM pedir ao operador (use steps + parameterBindings):
- Cliente da loja (CRM) por nome → clients.search → items[].id (cli_...)
- Cliente por telefone → clients.search(phone) → items[].id; para trocar e-mail: clients.update(id, email) no mesmo plano
- Clientes inativos há N dias → clients.createGroup(rules: {inactiveDays: N}) → id (grp_...) + memberCount; ou clients.inactive(days) só para consulta
- Grupo dinâmico → clients.createGroup com rules (inactiveDays, minSpentTotal, birthdayMonth, etc.)
- Cupom por nome ou % → coupons.list → items[].id (cpn_...) via filtro name ou benefit.text
- Reserva de cliente → clients.search → reservations.list(clientId) ou clients.reservations(id)
- Cancelar reserva → clients.search → clients.reservations → reservations.cancel (só se houver reserva)
- Disponibilidade de mesa (sem criar reserva) → reservations.availability(date) — sem cliente
- Visão operacional da casa ("quantas reservas temos", "lugares sobram") → reservations.list(date) e, se citar lugares/capacidade, também reservations.availability(date)
- Cupom recém-criado → coupons.create → id → coupons.assignGroup(id, groupId) ou coupons.assignClient(id, clientId)
- Pedido iFood (integração, ids ifo_...) → ifood.list → items[].id; NÃO use clients.search — o cliente do pedido está em customer.name/phone no retorno
- Último/recente pedido iFood → ifood.list(limit) → items[0].id (lista vem por createdAt desc) → ifood.get(id) para detalhe completo
- Pedidos iFood pendentes → ifood.list (filtro status PENDING ou contagem na resposta)
- IDs explícitos no pedido (cli_, cpn_, grp_, res_, ifo_) → use literalmente em parameters, sem step de busca`;

/** Erros frequentes do modelo — evite no plano. */
export const PLANNER_COMMON_PITFALLS = `Erros comuns (NÃO faça):
- Pedir clientId, telefone ou nome de cliente para consultar pedido iFood — domínio iFood é independente do CRM
- Confundir reservations.confirm (reserva de mesa) com ifood.confirm (pedido delivery)
- Usar orders.* ou delivery.* para pedidos citando "iFood" — prefira ifood.*
- Pedir esclarecimento quando o pedido descreve a operação completa ("último pedido iFood", "cupom teste", "reserva do João", "atualiza o email pra X")
- Parar o plano só em clients.search quando o pedido pede atualização ("atualiza", "troca o email") — inclua clients.update
- Inventar tools (calculations, analytics custom) ou campos de input inexistentes no catálogo
- Pular step de listagem quando a ação exige id (cupom, pedido, reserva) e o operador não passou o id`;

/** Tipos de encadeamento por domínio. */
export const PLANNER_CHAIN_TYPES = `Tipos de encadeamento:
| Domínio | Quando usar | Padrão típico |
| Clientes CRM | cadastro, e-mail, grupos, gasto | clients.search/list → clients.update/create |
| Reservas | mesa, agendamento, remarcar | clients.search → reservations.list → reservations.* |
| Cupons | criar, desativar, instâncias, campanha | coupons.list → coupons.* (+ clients.* se citar clientes) |
| iFood | pedidos da integração iFood | ifood.list → ifood.get / ifood.confirm / ifood.dispatch |
| Loja | horários, integrações, cardápio | store.* direto |
| Analytics | métricas, no-show, faturamento | analytics.* direto |`;

const PLANNER_RULES = `Regras de planejamento:
1. Retorne JSON com: status, intent, ambiguityReasons, missingInformation, clarificationQuestion, refusalReason, plan.
2. Prefira status="planned" com steps executáveis. Monte o encadeamento completo.
3. needs_clarification SOMENTE se for IMPOSSÍVEL resolver com as tools — mesmo após steps de consulta:
   - pedido vazio, ilegível ou domínio fora do catálogo;
   - ambiguidade genuína sem critério (ex: dois clientes homônimos e operação exige escolha manual).
   NÃO peça esclarecimento para dados obtíveis via API: telefone, groupId, cli_, cpn_, res_, datas relativas, horários.
   Se o pedido descreve a operação (ex: "clientes inativos há 60 dias", "cupom 15%"), os parâmetros vêm do pedido ou de steps anteriores.
4. status="not_supported" se nenhuma tool cobre o pedido.
5. Cada step: id, toolName, description, parameters, dependsOn, requiresConfirmation.
6. parameterBindings referenciam steps anteriores:
   Formato: "{{steps.<step-id>.data.<caminho>}}"
   Exemplos:
   - "{{steps.find-client.data.items[0].id}}"
   - "{{steps.create-coupon.data.id}}"
   - "{{steps.create-inactive-group.data.id}}"
   - "{{steps.list-coupons.data.items[?benefit.text~=15%].id}}"
7. parameters = literais; bindings em parameterBindings.
8. Steps destrutivos: requiresConfirmation=true.
9. Ordene: consultar → resolver ids → agir.
10. Não invente tools nem campos de input inexistentes no catálogo.
11. coupons.create: name descritivo se não informado; benefitText com o desconto citado (ex: "15%").
12. clients.topSpenders + "nunca usaram cupom": só clients.topSpenders, filtre couponsUsed === 0.
13. Reservas por nome: clients.search → reservations.list/clients.reservations — sem pedir telefone.
14. Datas relativas ("amanhã", "quinta"): calcule ISO a partir da data de referência.
15. Reagendar: clients.search → reservations.list → reschedule; "mesmo horario" mantém hora da reserva original.
16. Campanha de reativação (inativos + cupom): clients.createGroup(name, rules: {inactiveDays}) → coupons.create(benefitText) → coupons.assignGroup(id do cupom, id do grupo).
17. Instâncias ou clientes com cupom citado por nome: coupons.list → coupons.instances(id via binding no name); se pedir clientes, inclua clients.list para resolver nomes a partir de clientId.
18. Adicionar cliente a grupo: clients.search (ou clients.create) → clients.listGroups → clients.addGroupMembers(groupId do grupo, clientIds com id do cliente via binding).
19. Consulta de disponibilidade ("tem mesa na varanda sábado às 20h?"): só reservations.availability com date calculada — NÃO exige clients.search nem nome/telefone do cliente.
20. Visão operacional da casa ("quantas reservas temos hoje", "lugares sobram"): reservations.list(date) obrigatório; reservations.availability(date) quando o pedido citar lugares, capacidade ou disponibilidade.
21. Cancelar reserva de cliente: clients.search → clients.reservations (ou reservations.list) → reservations.cancel se existir reserva.
22. Pedidos iFood: use ifood.list e ifood.get — NÃO clients.search. "Último pedido" / "detalhes do pedido iFood" → ifood.list → ifood.get com id via parameterBindings (items[0].id do mais recente). ifood.list já traz detalhes suficientes se ifood.get falhar.
23. Pedidos iFood pendentes de confirmação: ifood.list com filtro status=PENDING ou contagem de items com status PENDING.
24. Confirmar pedido iFood: ifood.list (PENDING) → ifood.confirm — NÃO confundir com reservations.confirm nem responder só a contagem quando o operador pede "confirme o pedido".
25. Bindings SEMPRE em parameterBindings (não em parameters): ex. parameterBindings: { id: "{{steps.list-ifood.data.items[0].id}}" }.
26. Sem memória entre mensagens — needs_clarification se o pedido referir "aquilo que combinamos", "o que pedi ontem", "com o telefone que passei" ou similar sem dados concretos neste turno.
27. Atualizar e-mail/dados do cliente: clients.search(phone ou name do pedido) → clients.update com id via binding e novo email literal. Se o operador disse "atualiza pra mim", execute — NÃO peça confirmação extra no plano nem pare só na busca.`;

export interface PlannerPromptInput {
  userPrompt: string;
  analysis: RequestAnalysisResult;
  tools: ToolMetadata[];
  clarificationRetry?: Pick<
    PlanResult,
    "missingInformation" | "clarificationQuestion" | "intent"
  >;
}

export function buildPlannerPrompt(input: PlannerPromptInput): string {
  const catalog = input.tools.map(formatToolForPlanner).join("\n\n");
  const destructive = input.tools
    .filter((tool) => tool.destructive)
    .map((tool) => tool.name);

  const retryBlock = input.clarificationRetry
    ? `
ATENÇÃO — nova tentativa de planejamento:
A tentativa anterior retornou needs_clarification incorretamente.
Intenção anterior: ${input.clarificationRetry.intent}
Informações que o modelo achou faltar: ${input.clarificationRetry.missingInformation.join("; ") || "(nenhuma)"}
Pergunta anterior: ${input.clarificationRetry.clarificationQuestion ?? "(nenhuma)"}

Reavalie com o catálogo COMPLETO abaixo. Se os dados podem ser obtidos por clients.createGroup, clients.inactive, clients.list, clients.search, coupons.list, ifood.list, ifood.get ou bindings entre steps, monte o plano — NÃO repita needs_clarification.
`
    : "";

  const toolScopeNote = input.clarificationRetry
    ? "TODAS as tools disponíveis no agente"
    : "tools candidatas da análise prévia";

  return `Você é o planejador do Dionísio Assistant. Crie um plano de execução em JSON.
${retryBlock}
${formatAgentContextForPrompt()}

Pedido do operador:
"${input.userPrompt}"

Intenção detectada na análise prévia: ${input.analysis.intent}
${toolScopeNote}: ${input.tools.map((t) => t.name).join(", ")}
Operações destrutivas no catálogo: ${destructive.join(", ") || "nenhuma"}

${ENTITY_RESOLUTION_GUIDE}

${PLANNER_CHAIN_TYPES}

${PLANNER_COMMON_PITFALLS}

Catálogo detalhado (input + output de cada tool):
${catalog}

${PLANNER_RULES}`;
}
