# Dionísio Assistant

Agente assistente para o CRM Dionísio. Você conversa em linguagem natural no terminal; o agente planeja e executa operações na API (reservas, clientes, cupons, iFood, etc.) e responde como um copiloto interno.

O jeito principal de testar é o **chat interativo** (`npm run chat`).

---

## O que você precisa antes de começar

- **Node.js 20+** — confira com `node -v`
- **npm** — confira com `npm -v`

As chaves de API (Dionísio e OpenRouter) **já vêm configuradas** no arquivo `.env` dentro do zip — não é preciso criar conta nem preencher variáveis para testar.

---

## Do zip até o chat funcionando

### 1. Extrair o arquivo

Descompacte `dionisio_manager.zip` onde preferir.

**macOS / Linux:**

```bash
unzip dionisio_manager.zip
```

**Windows:** clique com o botão direito no zip → “Extrair tudo”, ou use o Explorer.

Você deve ficar com uma pasta chamada `dionisio_manager` contendo `package.json`, `.env`, `src/`, `docs/`, etc.

### 2. Entrar na pasta do projeto

```bash
cd dionisio_manager
```

Todos os comandos abaixo são executados **dentro desta pasta**.

### 3. Instalar dependências

```bash
npm install
```

Aguarde terminar (cria a pasta `node_modules/`). Só precisa fazer isso uma vez por máquina, ou de novo após atualizar o projeto.

### 4. Variáveis de ambiente (já inclusas)

O zip já traz um `.env` pronto para uso. Após extrair, confira que o arquivo `.env` está na raiz de `dionisio_manager` (ao lado de `package.json`).

Não é necessário copiar `.env.example` nem editar nada — basta seguir para o passo 5.

> O `.env.example` existe só como referência da estrutura das variáveis, caso você precise recriar o arquivo manualmente.

### 5. Iniciar o chat

```bash
npm run chat
```

Você verá uma mensagem de boas-vindas e o prompt `user:`. Digite seu pedido e pressione Enter. A resposta aparece como `assistant_manager:`.

Para sair:

```text
sair
```

(ou `exit` / `quit`)

---

## Como usar o chat

Cada mensagem é **independente** — o agente não lembra o que foi dito antes. Inclua no pedido tudo que for necessário (nome do cliente, data, telefone, etc.).

**Exemplos para testar:**

```text
Quantas reservas temos pra hoje à noite e quantos lugares ainda sobram?
```

```text
Qual o horário de funcionamento do restaurante hoje?
```

```text
Confirma a reserva do João de hoje às 20h.
```

```text
O prato 'Risoto de Funghi' saiu do cardápio — remove ele e avisa quem tinha pedido ele nos últimos 7 dias.
```

A primeira resposta pode levar alguns segundos (análise, plano, chamadas à API e LLM).

Se quiser **resetar o banco mock** antes de testar ações que alteram dados (cupons, reservas, etc.), abra **outro** terminal na mesma pasta e rode:

```bash
npm run reset
```

Depois continue no chat normalmente.

---

## Se algo der errado

| Sintoma | O que verificar |
|---------|-----------------|
| Erro ao iniciar o chat | Node 20+? Rodou `npm install` na pasta certa? |
| Arquivo `.env` não encontrado | Extraiu o zip completo? Deve estar em `dionisio_manager/.env` |
| “API key” / 401 | Conteúdo do `.env` intacto após extração |
| Respostas vazias ou erro de LLM | Variáveis `OPENROUTER_*` presentes no `.env` |

Conferir se o TypeScript compila (opcional):

```bash
npm run typecheck
```

---

## Outros modos (opcional)

**Um único pedido com trace completo** (análise, plano e execução no mesmo terminal — útil para debug):

```bash
npm run dev -- "Quantas reservas temos pra hoje à noite?"
```

**Suite automatizada de testes** (casos em `tests/cases.json`):

```bash
npm run eval:list
npm run eval:quick -- --cases store-hours-today --trials 1
```

---

## Documentação do case

| Arquivo | Conteúdo |
|---------|----------|
| [docs/DESIGN.md](docs/DESIGN.md) | Decisões de arquitetura e trade-offs |
| [docs/CASE_CONTEXT.md](docs/CASE_CONTEXT.md) | Enunciado completo do desafio |
| [docs/API_ENDPOINTS.md](docs/API_ENDPOINTS.md) | Endpoints da API mock |

---

## Resumo em uma linha

```bash
unzip dionisio_manager.zip && cd dionisio_manager && npm install && npm run chat
```
