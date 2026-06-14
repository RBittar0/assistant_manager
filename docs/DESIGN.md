# Dionísio Assistant — Documento de Design

## 1. Visão geral

O agente recebe pedidos em linguagem natural de um operador de restaurante, seleciona operações da API Dionísio (61 endpoints em 9 domínios), encadeia chamadas quando necessário e responde em português claro — sem expor nomes de tools ou detalhes técnicos.

Não usamos frameworks de agente (LangChain, CrewAI, etc.). A orquestração é código TypeScript explícito: análise → planejamento → consenso → execução → resposta.

## 2. Decisões principais

### 2.1 Camadas: Service → Tool → Agente

Toda operação da API vira um **service** (`src/api/services/`) e uma **tool** (`src/tools/definitions/`). O agente nunca chama HTTP diretamente.

- **Por quê:** separa contrato HTTP (schemas Zod, paths) da lógica do agente; permite regenerar 61 operações a partir do OpenAPI (`scripts/generate-integration.mjs`).
- **Trade-off:** mais arquivos, mas cada domínio evolui de forma isolada.

### 2.2 Pipeline em fases (não um único prompt monolítico)

```txt
Prompt → Análise prévia → Planner (LLM) → Consenso (ops destrutivas) → Executor → Resposta
```

| Fase | Responsabilidade |
|------|------------------|
| **Análise** | Filtro grosseiro: domínio, tools candidatas, recusa óbvia |
| **Planner** | Plano com steps, parâmetros e `parameterBindings` entre steps |
| **Consenso** | 3 validações LLM independentes antes de executar `x-destructive` |
| **Executor** | Resolve bindings, normaliza parâmetros, skips determinísticos |
| **Resposta** | Regras primeiro (clarificação, recusa, dados factuais); LLM como fallback |

- **Por quê:** um único prompt com 61 tools não escala; fases permitem regras determinísticas onde o LLM falha de forma previsível.
- **Trade-off:** mais código de “cola”, mas comportamento auditável e testável.

### 2.3 Plan augmenters (regras + LLM)

Após o planner LLM, um **pipeline de augmenters** (`src/agent/plan-pipeline.ts`) aplica regras por tipo de pedido: confirmar reserva, campanha de reativação, consulta iFood, taxa de no-show, etc.

- **Por quê:** o LLM varia entre trials; fluxos críticos precisam de plano estável.
- **Trade-off:** manutenção de regras por padrão de prompt; mitigado por lista registrada (uma linha por fluxo novo).

### 2.4 Skips no executor para pré-condições

Operações destrutivas ou mutações são **ignoradas** (`skipped: true`) quando pré-condições falham: lista de reservas vazia, cliente ambíguo (vários homônimos), etc.

- **Por quê:** evita confirmar/cancelar/atualizar “o primeiro João” quando há 4 clientes de mesmo nome.
- **Trade-off:** lógica no executor, não só no planner; ganho em confiabilidade nos evals.

### 2.5 Respostas híbridas (regras + LLM)

`user-response.ts` tenta builders determinísticos antes do LLM: horários, estatísticas de pedidos, cupons, ambiguidade de cliente, iFood pendente, etc.

- **Por quê:** respostas factuais sem alucinação; LLM só quando não há regra.
- **Trade-off:** builders específicos por domínio.

## 3. Alternativas consideradas

| Alternativa | Por que não |
|-------------|-------------|
| **LLM escolhe tool em loop (ReAct)** | Caro, instável com 61+ tools; difícil testar |
| **Embeddings para seleção de tools** | Bom para centenas de ops, mas adiciona infra e latência; regras + expansão por domínio bastam no case |
| **Um único system prompt com OpenAPI inteiro** | Estoura contexto e qualidade cai com centenas de endpoints |
| **Confirmação humana para ops destrutivas** | Faz sentido em produção com memória de sessão, mas o case é one-shot no terminal; usamos consenso LLM em batch e reservamos confirmação interativa para evolução futura |

## 4. Escala (dezenas → centenas de operações)

1. **Geração a partir do OpenAPI** — services e tools são mecânicos; metadados (`inputFields`, `destructive`) vêm do spec.
2. **Análise por domínio** — `feasibility-checker` mapeia palavras-chave → domínio → subset de tools; `refineRelevantTools` lê o prompt e inclui lookups quando a ação exige id (ex.: “desative o cupom teste” → `coupons.list` + `coupons.deactivate`).
3. **Tool expansion** — após a análise, `expandRelatedTools` acrescenta dependências fixas do grafo (ex.: `coupons.deactivate` → `coupons.list`; `reservations.confirm` → `clients.search` + `reservations.list`), sem reler o texto do pedido.
4. **Plan pipeline** — após o planner LLM, `plan-pipeline.ts` aplica augmenters registrados (um por fluxo, sem aninhar lógica no `planner.ts`). Essa manutenção incremental garante mais estabilidade nos fluxos mais críticos do sistema, onde o LLM sozinho varia entre execuções ou erra encadeamentos.
5. **Registry único** — `ToolRegistry` carrega todas as tools; executor e planner consultam o mesmo catálogo.

Com 200+ operações, o próximo passo seria retrieval semântico de tools *após* o filtro por domínio, mantendo o planner com ≤15 tools por chamada.

## 5. Operações destrutivas

- Marcadas no OpenAPI com `x-destructive: true`.
- `applyDestructiveFlags` propaga `requiresConfirmation` nos steps.
- **Consenso:** 3 chamadas LLM perguntam se o plano é seguro; se não alinhar, execução bloqueada.
- Em evals mutantes, `skipConsensus` / `evalMode` aprova destrutivas para testar efeito no banco.

## 6. Erros e ambiguidade

| Situação | Comportamento |
|----------|----------------|
| Pedido vago (“faz aquilo de ontem”) | `needs_clarification` ou `not_supported`; sem executar tools |
| Vários clientes com mesmo nome | Busca + esclarecimento; mutação bloqueada no executor |
| Sem reserva para cancelar/confirmar | Informa ausência; skip da mutação |
| Pedido fora do escopo (alterar cardápio) | Recusa explícita, sem fingir execução |
| Binding não resolvido | Step falha com erro claro; resposta parcial |

O agente **não inventa** dados: respostas factuais vêm de `execution` ou builders; juiz LLM nos evals recebe contexto de datas e horários decodificados.

## 7. Com o que faríamos com mais tempo

- Fallbacks sistemáticos em cada fase (análise, planejamento, execução parcial, resposta) para pedidos fora dos augmenters — hoje a cobertura é pontual (retry do planner com catálogo completo, planner/regras se o LLM falha, builders antes do LLM na resposta).
- Confirmação interativa no chat para ops destrutivas (além do consenso batch).
- Retrieval de tools por embedding quando o catálogo passar de ~100 ops.
- Memória de sessão opcional (hoje cada mensagem é independente por design).
- UI web mínima além do terminal.
- Cobertura de testes unitários nos resolvers de binding e augmenters (hoje foco em evals de ponta a ponta).
