# REQUIREMENTS.md

# Dionísio Assistant — Requisitos

## 1. Objetivo

Construir um agente assistente interno para o CRM Dionísio, capaz de receber comandos em linguagem natural e executar operações usando a Case Mock API.

O agente deve ser confiável, modular, extensível e seguro diante de operações sensíveis.

---

## 2. Stack Obrigatória

Todo o projeto deve ser implementado em **TypeScript**.

Stack mínima:

* TypeScript
* Node.js
* npm ou pnpm
* OpenRouter API/SDK
* Fetch/Axios para HTTP
* Zod para validação em runtime

Scripts esperados:

```json
{
  "scripts": {
    "dev": "tsx src/index.ts",
    "build": "tsc",
    "start": "node dist/index.js",
    "typecheck": "tsc --noEmit"
  }
}
```

---

## 3. Requisitos Funcionais

### RF-01 — Interpretação de Linguagem Natural

O agente deve interpretar solicitações em português feitas por um operador humano.

---

### RF-02 — Execução via API Dionísio

O agente deve executar operações usando a API REST mockada do Dionísio.

Base URL:

```txt
https://dionisio-crm.web.app/api/case-mock
```

Autenticação:

```txt
Authorization: Bearer <DIONISIO_API_KEY>
```

---

### RF-03 — Encadeamento de Operações

O agente deve ser capaz de resolver pedidos que exigem múltiplas chamadas à API.

Exemplo:

```txt
Cria uma campanha de reativação para clientes inativos há 60 dias, com cupom de 15%.
```

Fluxo esperado:

1. Buscar clientes inativos.
2. Criar cupom.
3. Criar campanha.
4. Associar clientes/cupom à campanha.
5. Retornar resultado consolidado.

---

### RF-04 — Planejamento Multi-Etapas

O agente deve decompor pedidos complexos em um plano estruturado antes da execução.

O plano deve conter:

* intenção do usuário;
* tools necessárias;
* ordem de execução;
* dependências entre etapas;
* parâmetros esperados;
* riscos ou confirmações necessárias.

---

### RF-05 — Uso de Tools

O agente não deve chamar endpoints HTTP diretamente.

Toda chamada à API deve ser feita por meio de tools ou services internos.

Fluxo esperado:

```txt
Agent
  ↓
Tools
  ↓
Services
  ↓
DionisioClient
  ↓
API REST
```

---

### RF-06 — Avaliação Inicial do Pedido

Antes de planejar ou executar qualquer operação, o agente deve passar o prompt do usuário por uma etapa inicial de análise.

Essa etapa deve avaliar:

1. se o pedido é claro;
2. se há ambiguidade;
3. se faltam dados obrigatórios;
4. se há tools disponíveis para executar o pedido;
5. se existem operações destrutivas;
6. se o fluxo deve continuar, pedir esclarecimento, pedir confirmação ou recusar.

Nome sugerido:

```ts
evaluateRequestFeasibility()
```

Entrada esperada:

```ts
{
  userPrompt: string
  availableTools: ToolMetadata[]
}
```

Saída esperada:

```ts
{
  status: "ready" | "needs_clarification" | "not_supported" | "requires_confirmation"
  intent: string
  ambiguityReasons: string[]
  missingInformation: string[]
  relevantTools: string[]
  destructiveOperations: string[]
  clarificationQuestion?: string
  refusalReason?: string
}
```

Nenhuma execução deve ocorrer antes dessa etapa.

---

### RF-07 — Tratamento de Ambiguidade

Quando o pedido for ambíguo, o agente deve pedir esclarecimento.

Exemplo:

```txt
Remarca a reserva do João.
```

Resposta esperada:

```txt
Para qual data e horário você deseja remarcar a reserva do João?
```

---

### RF-08 — Recusa de Pedidos Inviáveis

Quando o pedido não puder ser executado com as tools disponíveis, o agente deve recusar de forma clara.

O agente nunca deve fingir que executou algo.

---

### RF-09 — Operações Destrutivas

Operações destrutivas ou irreversíveis devem exigir confirmação explícita antes da execução.

Exemplos:

* cancelar reserva;
* remarcar reserva;
* cancelar pedido;
* desativar cupom;
* remover promoção;
* pausar delivery;
* cancelar pedido iFood.

---

### RF-10 — Resposta Explicável

Ao final da execução, o agente deve informar:

* o que foi executado;
* quais dados foram encontrados;
* quais ações foram realizadas;
* quais ações falharam;
* se algo exigiu confirmação ou foi recusado.

---

## 4. Requisitos Não Funcionais

### RNF-01 — Modularidade

A arquitetura deve separar responsabilidades de forma clara.

Estrutura sugerida:

```txt
src/
  agent/
    orchestrator.ts
    planner.ts
    executor.ts
    response-builder.ts

  api/
    dionisio-client.ts
    services/

  llm/
    openrouter-client.ts

  safety/
    request-analyzer.ts
    destructive-operation-guard.ts
    feasibility-checker.ts

  tools/
    registry.ts
    definitions/
    validators/

  types/
    tool.ts
    plan.ts
    request-analysis.ts

  utils/
```

---

### RNF-02 — Escalabilidade

A arquitetura deve continuar funcional quando o número de operações crescer de dezenas para centenas.

O agente não deve depender de um prompt gigante contendo todos os endpoints.

---

### RNF-03 — Registro Centralizado de Tools

Todas as tools devem ser registradas em um catálogo central.

Cada tool deve conter metadados como:

```ts
{
  name: string
  description: string
  domain: string
  destructive: boolean
  requiredConfirmation: boolean
}
```

---

### RNF-04 — Confiabilidade

O agente deve:

* não inventar dados;
* não inventar capacidades;
* não afirmar que executou algo sem execução real;
* falhar de forma graciosa;
* pedir esclarecimento quando necessário.

---

### RNF-05 — Observabilidade

O sistema deve registrar logs relevantes:

* prompt recebido;
* análise inicial;
* plano gerado;
* tools executadas;
* parâmetros enviados;
* respostas recebidas;
* erros;
* confirmações exigidas.

---

### RNF-06 — Validação em Runtime

Usar `zod` ou biblioteca equivalente para validar:

* respostas estruturadas do LLM;
* argumentos das tools;
* parâmetros antes de chamadas HTTP;
* respostas críticas da API.

---

## 5. Pipeline Obrigatório

Todo pedido deve seguir este fluxo:

```txt
User Prompt
  ↓
Request Analyzer
  ↓
Tool Discovery / Tool Selection
  ↓
Planner
  ↓
Safety Validation
  ↓
Executor
  ↓
Response Builder
```

Nenhuma operação deve pular a análise inicial ou a validação de segurança.

---

## 6. Casos de Teste Obrigatórios

O agente deve conseguir lidar com pedidos como:

1. Quantas reservas temos para hoje à noite e quantos lugares ainda sobram?
2. Remarca a reserva do João de quinta para sábado no mesmo horário e confirma se tem mesa.
3. Lista os clientes que gastaram mais de R$500 no último mês e nunca usaram cupom.
4. Cria uma campanha de reativação para clientes inativos há 60 dias, com cupom de 15%.
5. O prato "Risoto de Funghi" saiu do cardápio — remove ele e avisa quem tinha pedido ele nos últimos 7 dias.
6. Um pedido ambíguo ou impossível, em que a resposta correta seja pedir esclarecimento ou recusar.

---

## 7. Critérios de Sucesso

O projeto será considerado bem-sucedido se:

* rodar localmente com instruções claras;
* usar TypeScript;
* executar chamadas reais contra a API mockada;
* tiver arquitetura modular;
* tratar ambiguidade antes da execução;
* validar viabilidade com base nas tools disponíveis;
* exigir confirmação para operações destrutivas;
* resolver ao menos 3 tarefas de exemplo;
* demonstrar um caso de falha, recusa ou esclarecimento;
* tiver código legível e bem organizado.
