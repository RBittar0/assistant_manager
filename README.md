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
  agent/          # orquestração, planejamento e execução
  api/            # cliente HTTP e services
  llm/            # cliente OpenRouter
  safety/         # análise inicial e guardas de segurança
  tools/          # registry e definições de tools
  types/          # tipos compartilhados
  utils/          # env, logger
```

## Limitações atuais

- Tools mockadas (endpoints reais serão adicionados na próxima etapa)
- `docs/API_ENDPOINTS.md` ainda é placeholder
- Planejamento e execução completos serão implementados após mapear a API

## Documentação

- [Requisitos](docs/REQUIREMENTS.md)
- [Contexto do case](docs/CASE_CONTEXT.md)
- [API Endpoints](docs/API_ENDPOINTS.md) (em construção)
