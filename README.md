# Dionísio Assistant

Agente assistente para o CRM Dionísio. Você conversa em linguagem natural no terminal; o agente planeja e executa operações na API (reservas, clientes, cupons, iFood, etc.) e responde como um copiloto interno.

Repositório: **https://github.com/RBittar0/assistant_manager**

O jeito principal de testar é o **chat interativo** (`npm run chat`).

---

## O que você precisa antes de começar

- **Node.js 20+** — confira com `node -v`
- **npm** — confira com `npm -v`
- **Git** — para clonar o repositório
- Arquivo **`.env`** com as chaves de API (enviado separadamente por e-mail)

> O `.env` **não** está no GitHub (segurança). Você recebe as chaves por e-mail e configura localmente conforme abaixo.

---

## Do clone até o chat funcionando

### 1. Clonar o repositório

```bash
git clone git@github.com:RBittar0/assistant_manager.git
cd assistant_manager
```

HTTPS (se não usar SSH):

```bash
git clone https://github.com/RBittar0/assistant_manager.git
cd assistant_manager
```

### 2. Instalar dependências

```bash
npm install
```

Aguarde terminar (cria a pasta `node_modules/`). Só precisa fazer isso uma vez por máquina, ou de novo após atualizar o projeto.

### 3. Configurar variáveis de ambiente

O repositório traz apenas `.env.example` como modelo. **Crie o `.env` na raiz do projeto** (ao lado de `package.json`) de um destes jeitos:

**Opção A — arquivo `.env` recebido por e-mail**

Salve o anexo na raiz do projeto como `.env`:

```text
assistant_manager/
  .env          ← aqui
  package.json
  src/
  ...
```

**Opção B — copiar o exemplo e preencher**

```bash
cp .env.example .env
```

Edite `.env` com os valores enviados por e-mail:

```bash
# macOS / Linux
nano .env

# ou abra no editor de sua preferência
```

Conteúdo esperado (valores reais vêm no e-mail):

```env
DIONISIO_API_BASE_URL=https://dionisio-crm.web.app/api/case-mock
DIONISIO_API_KEY=<sua-chave-dionisio>

OPENROUTER_API_KEY=<sua-chave-openrouter>
OPENROUTER_MODEL=openai/gpt-4o-mini

NODE_ENV=development
```

| Variável | Obrigatória | Uso |
|----------|-------------|-----|
| `DIONISIO_API_KEY` | Sim | API mock do case (autenticação) |
| `DIONISIO_API_BASE_URL` | Não* | Padrão já aponta para o case mock |
| `OPENROUTER_API_KEY` | Sim | Planejamento e respostas via LLM |
| `OPENROUTER_MODEL` | Não* | Padrão: `openai/gpt-4o-mini` |

\* Se omitidas, o projeto usa os defaults de `.env.example`.

Confira se o arquivo ficou no lugar certo:

```bash
ls -la .env
```

### 4. Iniciar o chat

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
| Arquivo `.env` não encontrado | Criou `.env` na raiz? Veja passo 3 acima |
| “API key” / 401 | `DIONISIO_API_KEY` correta no `.env` (valores do e-mail) |
| Respostas vazias ou erro de LLM | `OPENROUTER_API_KEY` presente e válida no `.env` |
| `Invalid environment configuration` | Todas as variáveis obrigatórias preenchidas, sem aspas extras |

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

**Roteiro de demonstração** (gravar tela do chat):

Ver [docs/ROTEIRO_DEMONSTRACAO.md](docs/ROTEIRO_DEMONSTRACAO.md).

---

## Documentação do case

| Arquivo | Conteúdo |
|---------|----------|
| [docs/DESIGN.md](docs/DESIGN.md) | Decisões de arquitetura e trade-offs |
| [docs/CASE_CONTEXT.md](docs/CASE_CONTEXT.md) | Enunciado completo do desafio |
| [docs/API_ENDPOINTS.md](docs/API_ENDPOINTS.md) | Endpoints da API mock |
| [docs/ROTEIRO_DEMONSTRACAO.md](docs/ROTEIRO_DEMONSTRACAO.md) | Roteiro para demo em vídeo |

---

## Resumo em uma linha

```bash
git clone git@github.com:RBittar0/assistant_manager.git && cd assistant_manager && npm install && cp .env.example .env && npm run chat
```

(Depois de colar as chaves reais no `.env`.)
