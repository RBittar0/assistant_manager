# CASE_CONTEXT.md

# Case Técnico — Dionísio RevOps & IA para Restaurantes

## 1. Contexto

O Dionísio é um CRM para restaurantes.

O sistema opera comunicação e processos via WhatsApp, incluindo:

* clientes;
* reservas;
* mesas;
* cardápio;
* pedidos;
* campanhas;
* cupons;
* relatórios;
* configurações de loja.

Hoje, um operador humano usa o sistema para executar dezenas de tarefas operacionais ao longo do dia.

O desafio propõe construir um agente assistente interno, entre um copiloto e um analista de CS, capaz de executar essas tarefas em linguagem natural.

---

## 2. Objetivo do Desafio

Construir um agente que receba pedidos de um operador e interaja com a API do Dionísio para resolver esses pedidos.

O agente deve ser capaz de:

* entender comandos em linguagem natural;
* selecionar operações adequadas;
* executar chamadas à API;
* encadear múltiplas operações;
* lidar com ambiguidades;
* recusar pedidos impossíveis;
* tratar operações destrutivas com responsabilidade.

---

## 3. Particularidade do Sistema

A API é grande e tende a crescer.

No case atual, existem:

* 9 domínios;
* 61 operações documentadas;
* dados sintéticos realistas;
* estado isolado por candidato.

Em produção, o número de operações pode chegar a centenas.

Por isso, a solução deve ser pensada para escala e manutenção.

---

## 4. Domínios Disponíveis

A API cobre os seguintes domínios:

1. Clientes
2. Reservas
3. Pedidos
4. Cupons
5. Promoções
6. Delivery
7. iFood
8. Loja
9. Analytics

Quantidade informada por domínio:

* Clientes: 9 operações
* Reservas: 8 operações
* Pedidos: 6 operações
* Cupons: 8 operações
* Promoções: 6 operações
* Delivery: 6 operações
* iFood: 6 operações
* Loja: 6 operações
* Analytics: 6 operações

---

## 5. API

Base URL:

```txt
https://dionisio-crm.web.app/api/case-mock
```

Autenticação:

```txt
Authorization: Bearer <DIONISIO_API_KEY>
```

A `apiKey` resolve internamente para um `storeId` único do candidato.

O `storeId` nunca deve ser enviado manualmente.

Cada candidato possui um ambiente isolado com dados determinísticos.

---

## 6. Documentação da API

A documentação interativa da API é a fonte de verdade para:

* endpoints;
* métodos HTTP;
* parâmetros;
* schemas de entrada;
* schemas de saída;
* efeitos colaterais;
* operações destrutivas.

A documentação deve ser extraída posteriormente para:

```txt
docs/openapi.json
docs/API_ENDPOINTS.md
```

Objetivo do `API_ENDPOINTS.md`:

* registrar todos os endpoints disponíveis;
* agrupar por domínio;
* informar método, path, parâmetros, body, resposta, efeitos colaterais e `x-destructive`;
* servir como referência local para criação de services e tools.

---

## 7. Operações Destrutivas

Algumas operações são irreversíveis ou sensíveis.

Exemplos:

* cancelar reserva;
* remarcar reserva;
* cancelar pedido;
* desativar cupom;
* remover promoção;
* pausar delivery;
* cancelar pedido iFood.

Essas operações são marcadas com:

```txt
x-destructive: true
```

Toda chamada é auditada.

O agente deve pedir confirmação explícita antes de executar qualquer operação destrutiva.

---

## 8. Exemplos de Tarefas

O agente deve conseguir resolver tarefas como:

### 8.1 Consulta de reservas

```txt
Quantas reservas temos pra hoje à noite e quantos lugares ainda sobram?
```

### 8.2 Remarcação de reserva

```txt
Remarca a reserva do João de quinta pra sábado no mesmo horário e confirma se tem mesa.
```

### 8.3 Consulta analítica de clientes

```txt
Lista os clientes que gastaram mais de R$500 no último mês e nunca usaram cupom.
```

### 8.4 Campanha de reativação

```txt
Cria uma campanha de reativação para clientes inativos há 60 dias, com um cupom de 15%.
```

### 8.5 Remoção de item e comunicação

```txt
O prato "Risoto de Funghi" saiu do cardápio — remove ele e avisa quem tinha pedido ele nos últimos 7 dias.
```

### 8.6 Pedido ambíguo ou impossível

O agente deve pedir esclarecimento ou recusar.

Nunca deve inventar informações ou fingir execução.

---

## 9. Restrições

Não utilizar frameworks prontos de agente, como:

* LangChain;
* LlamaIndex;
* CrewAI;
* frameworks similares.

Permitido:

* SDKs de LLM;
* bibliotecas utilitárias;
* bibliotecas HTTP;
* bibliotecas de validação;
* ferramentas de build/teste.

Linguagem escolhida para este projeto:

```txt
TypeScript
```

---

## 10. Entregáveis

### 10.1 Código

Projeto rodável localmente.

Deve conter README com:

* setup;
* variáveis de ambiente;
* instalação;
* execução;
* exemplos de comandos;
* limitações.

---

### 10.2 Documento de Design

Documento curto, entre 1 e 3 páginas, explicando:

* principais decisões de arquitetura;
* motivos das decisões;
* alternativas consideradas;
* trade-offs;
* comportamento da solução com centenas de operações;
* tratamento de operações destrutivas;
* tratamento de erros e ambiguidades;
* o que seria feito com mais tempo.

---

### 10.3 Demonstração

Deve haver vídeo, gravação de terminal ou roteiro de execução demonstrando:

* pelo menos 3 tarefas de exemplo;
* pelo menos 1 caso de falha, recusa ou pedido de esclarecimento.

---

## 11. Critérios de Avaliação

A avaliação considera:

### Raciocínio de Design

Clareza e solidez das decisões técnicas.

### Escalabilidade

Capacidade de lidar com crescimento de operações.

### Confiabilidade

O agente deve fazer o certo ou falhar de forma segura.

### Operações Sensíveis

O agente deve lidar com poder real e ações irreversíveis com responsabilidade.

### Qualidade e Comunicação

Código organizado, documentação clara e explicação objetiva.

---

## 12. Prazo

Entrega até:

```txt
14/06 às 23:59
```

Envio por e-mail:

```txt
contato@odionisio.com
```
