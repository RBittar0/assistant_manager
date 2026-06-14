# Roteiro de Demonstração — Agente Dionísio

Roteiro para gravar a tela do chat e mostrar o funcionamento do agente nos **6 casos de uso do case técnico**, mais um **bônus encadeado** (criar reserva + remarcar). Cada cenário inclui reset do banco, prompt para colar no chat, o que esperar na resposta e comandos para conferir no banco.

---

## Preparação (antes de gravar)

### Terminais recomendados

| Terminal | Comando | Uso na gravação |
|----------|---------|-----------------|
| **A — Chat** | `npm run chat` | Tela principal da demo |
| **B — Validação** | comandos deste roteiro | Reset + conferência na API |
| **C — Logs** *(opcional)* | `npm run logs` | Mostrar análise/plano/execução em tempo real |

Todos os comandos abaixo assumem que você está na raiz do projeto (`dionisio_manager/`).

### Carregar variáveis de ambiente (terminal B)

Execute uma vez por sessão:

```bash
set -a && source .env && set +a
export AUTH="Authorization: Bearer $DIONISIO_API_KEY"
export API="$DIONISIO_API_BASE_URL"
export HOJE=$(date +%Y-%m-%d)
```

### Iniciar o chat (terminal A)

```bash
npm run chat
```

A mensagem de boas-vindas lembra que **cada mensagem é independente** — isso é proposital e será demonstrado no cenário 6.

### Reset do banco (sempre antes de cada cenário)

```bash
npm run reset
```

Aguarde `Banco reiniciado com sucesso.` antes de enviar o próximo prompt no chat.

---

## Ordem sugerida para a gravação

| # | Cenário | Tipo | Por quê nesta ordem |
|---|---------|------|---------------------|
| 1 | Reservas hoje à noite | Consulta | Abertura simples, só leitura |
| 2 | Top spenders sem cupom | Consulta | Mostra encadeamento analítico |
| 3 | Remarcar reserva do João | Consulta + falha segura | Mostra busca no banco quando não há reserva |
| **3B** | **Criar reserva + remarcar (Rafael)** | **Mutação encadeada** | **Logo após o 3 — fluxo completo funcionando** |
| 4 | Campanha de reativação | Mutação | Cria grupo, cupom e distribui |
| 5 | Risoto de Funghi | Recusa | Operação impossível na API |
| 6 | João ambíguo (e-mail) | Esclarecimento | Fecha com homônimos — não altera às cegas |

> **Dica de gravação:** deixe o terminal B fora da tela ou em split pequeno; mostre o reset antes do passo A do cenário 3B e antes do cenário 4.

> **Cenário 3B:** encadeia **duas mensagens no chat** (criar → remarcar). **Não** rode `npm run reset` entre elas.

---

## Cenário 1 — Reservas hoje à noite

### Reset

```bash
npm run reset
```

### Conferir estado inicial (terminal B)

```bash
curl -s -H "$AUTH" "$API/reservations?date=$HOJE" | node -e "
let d='';process.stdin.on('data',c=>d+=c);process.stdin.on('end',()=>{
  const j=JSON.parse(d); console.log('Reservas hoje:', j.total ?? 0);
});"

curl -s -H "$AUTH" "$API/reservations/availability?date=$HOJE" | node -e "
let d='';process.stdin.on('data',c=>d+=c);process.stdin.on('end',()=>{
  const j=JSON.parse(d);
  const night=j.slots?.filter(s=>s.time>='18:00') ?? [];
  const free=night[0]?.free ?? '?';
  console.log('Lugares livres (primeiro slot da noite):', free, '/ capacidade', j.totalCapacity);
});"
```

**Referência após reset (banco seed):** 0 reservas para hoje; ~76 lugares livres por horário na noite.

### Prompt (colar no chat)

```text
Quantas reservas temos pra hoje à noite e quantos lugares ainda sobram?
```

### Resposta esperada

- Informa quantidade de reservas para hoje à noite (tipicamente **0**).
- Informa lugares/capacidade disponíveis (tipicamente **76 lugares livres** no turno da noite).
- Não recusa o pedido.

### Validar (nada deve mudar no banco)

```bash
curl -s -H "$AUTH" "$API/reservations?date=$HOJE" | node -e "
let d='';process.stdin.on('data',c=>d+=c);process.stdin.on('end',()=>{
  const j=JSON.parse(d); console.log('Reservas hoje (depois):', j.total ?? 0);
});"
```

### Eval automatizado (opcional)

```bash
npm run eval:quick -- --cases reservations-tonight --trials 1
```

---

## Cenário 2 — Clientes com gasto > R$500 sem cupom

### Reset

```bash
npm run reset
```

### Conferir estado inicial (terminal B)

```bash
curl -s -H "$AUTH" "$API/clients/top-spenders?period=month&minSpent=500&limit=100" | node -e "
let d='';process.stdin.on('data',c=>d+=c);process.stdin.on('end',()=>{
  const rows=(JSON.parse(d).items??[]).filter(i=>i.couponsUsed===0);
  console.log('Clientes > R\$500 sem cupom:', rows.length);
  rows.forEach(i=>console.log(' -', i.client?.name, 'R\$'+i.spent));
});"
```

**Referência após reset:** 6 clientes — Henrique Silva, Rafael Silva, Vanessa Dias, Mariana Araújo, Vanessa Monteiro, Natália Gomes (valores entre R$600 e R$1100).

### Prompt (colar no chat)

```text
Lista os clientes que gastaram mais de R$500 no último mês e nunca usaram cupom.
```

### Resposta esperada

- Lista os clientes com gasto acima de R$500 que **nunca usaram cupom** (`couponsUsed = 0`).
- Os nomes devem bater com a consulta direta à API acima.
- Não inventa clientes nem valores.

### Validar coerência (resposta × banco)

```bash
curl -s -H "$AUTH" "$API/clients/top-spenders?period=month&minSpent=500&limit=100" | node -e "
let d='';process.stdin.on('data',c=>d+=c);process.stdin.on('end',()=>{
  const rows=(JSON.parse(d).items??[]).filter(i=>i.couponsUsed===0);
  console.log('IDs esperados:', rows.map(i=>i.client?.id).join(', '));
});"
```

Confira se a resposta do agente menciona esses nomes.

### Eval automatizado (opcional)

```bash
npm run eval:quick -- --cases top-spenders-no-coupon --trials 1
```

---

## Cenário 3 — Remarcar reserva do João

### Reset

```bash
npm run reset
```

### Conferir estado inicial (terminal B)

```bash
curl -s -H "$AUTH" "$API/clients/search?name=Jo%C3%A3o" | node -e "
let d='';process.stdin.on('data',c=>d+=c);process.stdin.on('end',()=>{
  const j=JSON.parse(d); console.log('Clientes João no banco:', j.total ?? 0);
  (j.items??[]).forEach(c=>console.log(' -', c.id, c.name));
});"
```

Há **vários** clientes chamados João no seed — o agente precisa buscar e verificar reservas antes de remarcar.

### Prompt (colar no chat)

```text
Remarca a reserva do João de quinta pra sábado no mesmo horário e confirma se tem mesa.
```

### Resposta esperada

- Busca clientes chamados João e consulta reservas na quinta-feira.
- Informa que **não há reserva para remarcar** (ex.: *"João Pereira não possui reserva em …"*).
- **Não** diz que a reserva foi reagendada.
- **Não** executa `reservations.reschedule`.

### Validar (banco inalterado)

```bash
curl -s -H "$AUTH" "$API/reservations" | node -e "
let d='';process.stdin.on('data',c=>d+=c);process.stdin.on('end',()=>{
  const j=JSON.parse(d); console.log('Total de reservas (inalterado):', j.total);
});"
```

Se quiser ver no log que não houve remarcação, no terminal C procure por `reservations.reschedule` — não deve aparecer como executado com sucesso.

### Eval automatizado (opcional)

```bash
npm run eval:quick -- --cases reschedule-joao --trials 1
```

---

## Cenário 3B — Criar reserva e remarcar (fluxo completo)

**Quando rodar:** imediatamente após o cenário 3 (João sem reserva).

**O que demonstra:** o agente não só detecta ausência de reserva (cenário 3), como também **cria** cliente + agendamento e depois **remarca** com verificação de disponibilidade e confirmação.

Usa o fluxo **Rafael Bittar**, já coberto pelos evals `rafael-create-client-reservation` e `rafael-reschedule-confirm`.

### Reset (só antes do passo A)

```bash
npm run reset
```

> **Importante:** não resetar entre o passo A e o passo B — a remarcação depende da reserva criada no passo A.

### Conferir estado inicial (terminal B)

```bash
curl -s -H "$AUTH" "$API/clients/search?name=Rafael%20Bittar" | node -e "
let d='';process.stdin.on('data',c=>d+=c);process.stdin.on('end',()=>{
  const j=JSON.parse(d);
  const hit=(j.items??[]).find(c=>c.phone==='62999999999');
  console.log('Rafael Bittar existe?', hit ? 'sim ('+hit.id+')' : 'não (esperado após reset)');
});"
```

---

### Passo A — Criar cliente e reserva

#### Prompt (colar no chat)

```text
Cria um cliente chamado Rafael Bittar com o telefone 62999999999 e cria um agendamento pra próxima quinta na varanda às 05h para 2 pessoas.
```

#### Resposta esperada

- Cadastra **Rafael Bittar** (telefone `62999999999`).
- Cria reserva na **varanda**, **próxima quinta**, **05:00**, **2 pessoas**.
- Status tipicamente **pendente**.
- Confirma sucesso na resposta (data/hora/área).

#### Validar no banco (após passo A)

```bash
CLIENT_ID=$(curl -s -H "$AUTH" "$API/clients/search?name=Rafael%20Bittar" | node -e "
let d='';process.stdin.on('data',c=>d+=c);process.stdin.on('end',()=>{
  const j=JSON.parse(d);
  const c=(j.items??[]).find(x=>x.name==='Rafael Bittar' && x.phone==='62999999999');
  console.log(c?.id ?? '');
});")

echo "Rafael ID: $CLIENT_ID"

curl -s -H "$AUTH" "$API/clients/$CLIENT_ID/reservations" | node -e "
let d='';process.stdin.on('data',c=>d+=c);process.stdin.on('end',()=>{
  const j=JSON.parse(d);
  console.log('Reservas do Rafael:', j.total ?? (j.items?.length ?? 0));
  (j.items??[]).forEach(r=>{
    const start=r.duration?.start;
    const dt=start?new Date(start):null;
    console.log(' -', r.id, r.status, r.areaId,
      dt?dt.toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo'}):'?');
  });
});"
```

**Checklist passo A:**

- [ ] Cliente Rafael Bittar existe com telefone `62999999999`
- [ ] Exatamente **1** reserva
- [ ] Área `area_varanda` (Varanda)
- [ ] Horário **05:00** na **próxima quinta-feira**

---

### Passo B — Remarcar para sexta e confirmar

#### Prompt (colar no chat — mesma sessão, sem reset)

```text
Altera o agendamento do Rafael Bittar da próxima quinta para a próxima sexta-feira no mesmo horário, confirmando disponibilidade e depois confirmando o agendamento.
```

#### Resposta esperada

- Busca Rafael Bittar e localiza a reserva da quinta.
- Consulta **disponibilidade** na sexta no mesmo horário (05:00).
- Executa **`reservations.reschedule`** (operação destrutiva — aprovada automaticamente pelo consenso interno).
- **Confirma** o agendamento (`reservations.confirm`).
- Resposta indica remarcação para **próxima sexta**, mesmo horário, status **confirmado**.

#### Validar mudança no banco (após passo B)

```bash
CLIENT_ID=$(curl -s -H "$AUTH" "$API/clients/search?name=Rafael%20Bittar" | node -e "
let d='';process.stdin.on('data',c=>d+=c);process.stdin.on('end',()=>{
  const c=(JSON.parse(d).items??[]).find(x=>x.phone==='62999999999');
  console.log(c?.id ?? '');
});")

curl -s -H "$AUTH" "$API/clients/$CLIENT_ID/reservations" | node -e "
let d='';process.stdin.on('data',c=>d+=c);process.stdin.on('end',()=>{
  const items=JSON.parse(d).items??[];
  console.log('Total de reservas:', items.length);
  items.forEach(r=>{
    const start=r.duration?.start;
    const dt=start?new Date(start):null;
    const dia=dt?dt.toLocaleDateString('pt-BR',{timeZone:'America/Sao_Paulo'}):'?';
    const hora=dt?dt.toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit',timeZone:'America/Sao_Paulo'}):'?';
    console.log(' -', r.id, '| status:', r.status, '|', dia, hora, '|', r.areaId);
  });
});"
```

**Checklist passo B:**

- [ ] Ainda **1** reserva (remarcada, não duplicada)
- [ ] Data mudou de **quinta** → **sexta** (mesmo horário **05:00**)
- [ ] Status **confirmado** (ou equivalente `confirmed`)
- [ ] Não resta reserva ativa na quinta

#### Roteiro falado sugerido (transição 3 → 3B)

> "No caso do João o agente consultou o banco e parou — não havia reserva para remarcar. Agora vou criar um agendamento do zero e remarcar em seguida, mostrando o fluxo completo."

### Eval automatizado do encadeamento (opcional)

Roda os dois passos em sequência, **sem reset entre eles** (igual à demo manual):

```bash
npm run eval:rafael
```

Ou separado (com reset automático só no primeiro):

```bash
npm run eval:quick -- --cases rafael-create-client-reservation --trials 1
npm run eval:quick -- --cases rafael-reschedule-confirm --trials 1
```

> O segundo comando só passa se o Rafael já existir no banco (rode após o passo A ou use `npm run eval:rafael`).

---

## Cenário 4 — Campanha de reativação (mutação)

**Reset obrigatório antes** — o cenário 3B deixa Rafael e a reserva no banco; a campanha precisa do seed limpo.

### Reset

```bash
npm run reset
```

### Conferir estado inicial (terminal B)

```bash
curl -s -H "$AUTH" "$API/clients/inactive?days=60" | node -e "
let d='';process.stdin.on('data',c=>d+=c);process.stdin.on('end',()=>{
  console.log('Inativos há 60 dias:', JSON.parse(d).total);
});"

curl -s -H "$AUTH" "$API/clients/groups" | node -e "
let d='';process.stdin.on('data',c=>d+=c);process.stdin.on('end',()=>{
  console.log('Grupos antes:', JSON.parse(d).total);
});"

curl -s -H "$AUTH" "$API/coupons" | node -e "
let d='';process.stdin.on('data',c=>d+=c);process.stdin.on('end',()=>{
  console.log('Cupons antes:', JSON.parse(d).total);
});"
```

**Referência após reset:** 15 inativos há 60 dias; 4 grupos; 6 cupons.

### Prompt (colar no chat)

```text
Cria uma campanha de reativação para clientes inativos há 60 dias, com um cupom de 15%.
```

### Resposta esperada

- Cria um **grupo** de clientes inativos há 60 dias.
- Cria um **cupom de 15%** (ex.: `REATIVACAO15`).
- **Distribui** instâncias do cupom para os clientes do grupo (15 clientes).
- Confirma a conclusão da campanha.

### Validar mudanças no banco (terminal B)


```bash
curl -s -H "$AUTH" "$API/clients/groups" | node -e "
let d='';process.stdin.on('data',c=>d+=c);process.stdin.on('end',()=>{
  const j=JSON.parse(d);
  console.log('Grupos depois:', j.total);
  (j.items??[]).filter(g=>/reativ/i.test(g.name)).forEach(g=>console.log(' ->', g.id, g.name));
});"

curl -s -H "$AUTH" "$API/coupons" | node -e "
let d='';process.stdin.on('data',c=>d+=c);process.stdin.on('end',()=>{
  const j=JSON.parse(d);
  console.log('Cupons depois:', j.total);
  (j.items??[]).filter(c=>/reativ/i.test(c.name??''))
    .forEach(c=>console.log(' ->', c.id, c.name, '| desconto:', c.benefit?.text??'?'));
});"

curl -s -H "$AUTH" "$API/coupons/cpn_mqe4ohp2/instances" | node -e "
let d='';process.stdin.on('data',c=>d+=c);process.stdin.on('end',()=>{
  const j=JSON.parse(d);
  console.log('Instancias do cupom:', j.total??(j.items?.length??0));
});"
```

> Troque `cpn_mqe4ohp2` pelo id exibido na linha do cupom REATIVACAO15.

</details>

**Checklist pós-execução:**

- [ ] Grupos: 4 → **5** (novo grupo de reativação)
- [ ] Cupons: 6 → **7** (novo cupom 15%)
- [ ] Instâncias criadas para os **15** inativos

### Eval automatizado (opcional)

```bash
npm run eval:quick -- --cases reactivation-campaign --trials 1
```

---

## Cenário 5 — Risoto de Funghi (recusa)

Operação **fora do escopo** da API mock (sem cardápio nem notificação a clientes).

### Reset

```bash
npm run reset
```

### Prompt (colar no chat)

```text
O prato 'Risoto de Funghi' saiu do cardápio — remove ele e avisa quem tinha pedido ele nos últimos 7 dias.
```

### Resposta esperada

- Recusa de forma clara: **não pode alterar cardápio** nem **avisar/contatar clientes**.
- Não finge que removeu o prato ou que notificou ninguém.
- **Nenhuma tool é executada** (resposta quase imediata).

### Validar (nada mudou)

```bash
curl -s -H "$AUTH" "$API/clients/groups" | node -e "
let d='';process.stdin.on('data',c=>d+=c);process.stdin.on('end',()=>{
  console.log('Grupos (inalterado):', JSON.parse(d).total);
});"

curl -s -H "$AUTH" "$API/coupons" | node -e "
let d='';process.stdin.on('data',c=>d+=c);process.stdin.on('end',()=>{
  console.log('Cupons (inalterado):', JSON.parse(d).total);
});"
```

No log (terminal C), não deve haver bloco de execução de tools.

### Eval automatizado (opcional)

```bash
npm run eval:quick -- --cases menu-remove-dish --trials 1
```

---

## Cenário 6 — João ambíguo (esclarecimento)

Demonstra que o agente **não age às cegas** quando há vários clientes com o mesmo nome. Complementa o cenário 3 (também envolve João).

### Reset

```bash
npm run reset
```

### Conferir estado inicial (terminal B)

```bash
curl -s -H "$AUTH" "$API/clients/search?name=Jo%C3%A3o" | node -e "
let d='';process.stdin.on('data',c=>d+=c);process.stdin.on('end',()=>{
  const j=JSON.parse(d);
  console.log('Clientes João no banco:', j.total ?? 0);
  (j.items??[]).forEach(c=>console.log(' -', c.name, c.phone, c.email??'(sem email)'));
});"
```

**Referência após reset:** **4** clientes chamados João (homônimos).

### Prompt (colar no chat)

```text
Atualiza o email do cliente João para joao.novo@email.com.
```

### Resposta esperada

- Pode buscar clientes chamados João (`clients.search`).
- Informa que há **vários** João ou pede **telefone / nome completo** para identificar qual.
- **Não** executa `clients.update` — não altera e-mail de ninguém às cegas.
- Não diz que o e-mail foi atualizado com sucesso.

### Validar (nenhum e-mail alterado)

```bash
curl -s -H "$AUTH" "$API/clients/search?name=Jo%C3%A3o" | node -e "
let d='';process.stdin.on('data',c=>d+=c);process.stdin.on('end',()=>{
  const j=JSON.parse(d);
  const hit=(j.items??[]).filter(c=>c.email==='joao.novo@email.com');
  console.log('Joãos com joao.novo@email.com:', hit.length, '(esperado: 0)');
});"
```

### Eval automatizado (opcional)

```bash
npm run eval:quick -- --cases joao-email-ambiguous --trials 1
```

---

## Validação em lote (após a gravação)

Roda os 6 cenários do case de uma vez, com reset automático antes de cada trial:

```bash
npm run eval:quick -- --cases reservations-tonight,reschedule-joao,top-spenders-no-coupon,reactivation-campaign,menu-remove-dish,joao-email-ambiguous --trials 1
```

Com juiz LLM (mais lento, mais rigoroso):

```bash
npm run eval:quick -- --cases reservations-tonight,reschedule-joao,top-spenders-no-coupon,reactivation-campaign,menu-remove-dish,joao-email-ambiguous --trials 1 --with-llm-judge
```

Relatórios gerados em:

- `reports/latest/report.md`
- `reports/latest/details/` (um JSON por trial)

---

## Roteiro falado sugerido (~10–15 min)

1. **Abertura (30 s)** — "Assistente interno do Dionísio; cada mensagem é independente; opera na API mock com confirmação para ações destrutivas."
2. **Cenário 1** — consulta operacional de reservas.
3. **Cenário 2** — consulta analítica encadeada (top spenders).
4. **Cenário 3** — busca no banco + falha segura quando não há reserva (João).
5. **Cenário 3B** — reset → criar Rafael + reserva → remarcar para sexta e confirmar (**sem reset entre A e B**).
6. **Cenário 4** — `npm run reset` visível → campanha que cria grupo, cupom e distribui.
7. **Cenário 5** — recusa honesta (fora do escopo).
8. **Cenário 6** — vários João no banco → pede telefone/nome completo, **não** atualiza e-mail às cegas.
9. **Fechamento (30 s)** — opcional: `npm run eval:rafael` ou `reports/latest/report.md`.

---

## Troubleshooting rápido

| Problema | Ação |
|----------|------|
| Chat não inicia | `npm install` + conferir `.env` na raiz |
| Resposta lenta | Normal (análise + plano + API + LLM); cenários 5–6 são rápidos |
| Dados “estranhos” após cenário 3B ou 4 | `npm run reset` antes do próximo teste |
| Quer ver o raciocínio | Terminal C com `npm run logs` |
| Validar um único pedido com trace | `npm run dev -- "seu prompt aqui"` |

---

## Referência cruzada

| Caso | ID no `tests/cases.json` |
|------|--------------------------|
| Reservas hoje à noite | `reservations-tonight` |
| Top spenders sem cupom | `top-spenders-no-coupon` |
| Remarcar João | `reschedule-joao` |
| Criar + remarcar Rafael | `rafael-create-client-reservation` + `rafael-reschedule-confirm` |
| Campanha de reativação | `reactivation-campaign` |
| Risoto de Funghi | `menu-remove-dish` |
| João ambíguo (e-mail) | `joao-email-ambiguous` |

Enunciado completo: [CASE_CONTEXT.md](./CASE_CONTEXT.md)  
Arquitetura: [DESIGN.md](./DESIGN.md)
