# Dionísio Assistant

Agente assistente interno para o CRM Dionísio. Recebe comandos em linguagem natural, analisa viabilidade e ambiguidade, e executa operações via API mockada por meio de tools e services.

## Requisitos

- Node.js 20+
- npm

## Setup

1. Clone o repositório e instale dependências:

```bash
npm install
```

2. Copie as variáveis de ambiente:

```bash
cp .env.example .env
```

3. Preencha `.env` com suas chaves:

```env
DIONISIO_API_BASE_URL=https://dionisio-crm.web.app/api/case-mock
DIONISIO_API_KEY=sua-chave
OPENROUTER_API_KEY=sua-chave-openrouter
OPENROUTER_MODEL=anthropic/claude-3.5-sonnet
NODE_ENV=development
```

> O OpenRouter é opcional nesta etapa. Sem ele, a análise inicial usa regras locais.

## Execução

```bash
# desenvolvimento (análise inicial com prompt de exemplo)
npm run dev

# prompt customizado
npm run dev -- "Quantas reservas temos para hoje à noite?"

# typecheck
npm run typecheck

# build
npm run build
npm start
```

## Arquitetura

```txt
User Prompt
  ↓
Request Analyzer (ambiguidade, viabilidade, operações destrutivas)
  ↓
Planner (próxima etapa)
  ↓
Executor (próxima etapa)
  ↓
Response Builder
```

Toda chamada HTTP à API passa por `DionisioClient`. Tools nunca usam `fetch` diretamente.

## Estrutura

```txt
src/
  agent/                    # orquestração, planejamento e execução
  api/
    dionisio-client.ts      # HTTP centralizado
    services/               # por domínio (clients, reservations, ...)
  llm/                      # cliente OpenRouter
  safety/                   # análise inicial e guardas de segurança
  tools/
    definitions/            # tools por domínio
    factory.ts              # wrapper tool → service
    registry.ts
  types/
  utils/
scripts/
  generate-integration.mjs    # gera services/tools do openapi.json
```

## Integração com a API

Todas as 61 operações do Swagger estão integradas, organizadas por domínio:

```txt
src/api/services/<domínio>/     # chamadas HTTP (1 método ≈ 1 operationId)
src/tools/definitions/<domínio>/ # tools expostas ao agente
```

Fluxo interno: **Tool → Service → DionisioClient → API**

Teste rápido de integração:

```bash
npm run dev -- --test-api
```

Regenerar services/tools a partir do OpenAPI:

```bash
node scripts/generate-integration.mjs
```

## Pipeline do agente

```txt
Prompt
  → Análise Prévia (filtro grosseiro — não é uma tool)
  → Planner (viabilidade fina + steps + bindings)
  → Consenso (3 validações LLM para operações destrutivas)
  → Executor
  → Resposta ao operador (input + plano + resultados)
```

### Dois terminais simultâneos

Abra **dois terminais** ao mesmo tempo:

| Terminal | Comando | Função |
|----------|---------|--------|
| **1 — Chat** | `npm run chat` | Input do operador + respostas (`user:` / `assistant_manager:`) |
| **2 — Logs** | `npm run logs` | Acompanha em tempo real análise, plano, consenso e execução |

Os logs técnicos do chat vão para `.dionisio/agent.log` e aparecem no terminal 2.

```bash
# Terminal 1
npm run chat

# Terminal 2 (em paralelo)
npm run logs
```

Para um pedido único com tudo no mesmo terminal (como antes):

```bash
npm run dev -- "Liste os cupons"
npm run dev -- --plan-only "Liste os cupons"
```

Tools expõem metadados enriquecidos (`inputFields`, `outputFields`, `outputSummary`) para o planner.

## Limitações atuais

- Planner via LLM requer `OPENROUTER_MODEL` no `.env` (fallback em regras para alguns fluxos)
- Bindings entre steps (`parameterBindings`) suportados no executor

## Documentação

- [Requisitos](docs/REQUIREMENTS.md)
- [Contexto do case](docs/CASE_CONTEXT.md)
- [API Endpoints](docs/API_ENDPOINTS.md) (em construção)
