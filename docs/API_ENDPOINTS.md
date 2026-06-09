# API Endpoints — Dionísio Case Mock

> Gerado a partir do [Swagger UI](https://app.odionisio.com/api/case-mock/swagger/#/) em 2026-06-09.
> Fonte local: `docs/openapi.json`

## Visão geral

- **Título:** Dionisio CRM - Case Mock API v1.0.0
- **Base URL (produção):** `https://dionisio-crm.web.app/api/case-mock`
- **Autenticação:** `Authorization: Bearer <DIONISIO_API_KEY>`
- **Domínios:** 9
- **Operações documentadas:** 61

O `storeId` é resolvido internamente pela API key — **nunca** envie `storeId` manualmente.

## Índice

- [Clientes](#clientes) (9 operações)
- [Reservas](#reservas) (8 operações)
- [Pedidos](#pedidos) (6 operações)
- [Cupons](#cupons) (8 operações)
- [Promoções](#promocoes) (6 operações)
- [Delivery](#delivery) (6 operações)
- [iFood](#ifood) (6 operações)
- [Loja](#loja) (6 operações)
- [Analytics](#analytics) (6 operações)

---

## Clientes

Consulta e gestao de clientes

### `clients.create`

| Campo | Valor |
|-------|-------|
| **Método** | `POST` |
| **Path** | `/api/case-mock/clients` |
| **Resumo** | Cria um cliente |
| **x-destructive** | `false` |

**Parâmetros**

_nenhum_

**Request body**

**obrigatório**

- `name` (string, **obrigatório**)
- `phone` (string, **obrigatório**) — So digitos; unico por loja
- `email` (string, opcional)
- `cpf` (string, opcional)
- `gender` (string, opcional) (enum: masc, fem)
- `notes` (string, opcional)

**Respostas**

- **201**: Criado
  - Schema: `$ref: Client`
- **400**: Parametros invalidos
- **401**: API key ausente ou invalida
- **409**: Conflito de estado (ex.: reserva ja cancelada)

---

### `clients.get`

| Campo | Valor |
|-------|-------|
| **Método** | `GET` |
| **Path** | `/api/case-mock/clients/{clientId}` |
| **Resumo** | Detalhe de um cliente |
| **x-destructive** | `false` |

**Parâmetros**

- `clientId` (path, string, **obrigatório**)

**Request body**

_nenhum_

**Respostas**

- **200**: Cliente
  - Schema: `$ref: Client`
- **401**: API key ausente ou invalida
- **404**: Recurso nao encontrado

---

### `clients.inactive`

| Campo | Valor |
|-------|-------|
| **Método** | `GET` |
| **Path** | `/api/case-mock/clients/inactive` |
| **Resumo** | Clientes sem visita ha N dias |
| **x-destructive** | `false` |

**Parâmetros**

- `days` (query, integer, opcional)

**Request body**

_nenhum_

**Respostas**

- **200**: Clientes inativos
  - Schema: - `days` (integer, opcional)
- `total` (integer, opcional)
- `items` (array, opcional)
- **401**: API key ausente ou invalida

---

### `clients.insights`

| Campo | Valor |
|-------|-------|
| **Método** | `GET` |
| **Path** | `/api/case-mock/clients/{clientId}/insights` |
| **Resumo** | Metricas derivadas do cliente |
| **x-destructive** | `false` |

**Parâmetros**

- `clientId` (path, string, **obrigatório**)

**Request body**

_nenhum_

**Respostas**

- **200**: Insights
  - Schema: `$ref: ClientInsights`
- **401**: API key ausente ou invalida
- **404**: Recurso nao encontrado

---

### `clients.list`

| Campo | Valor |
|-------|-------|
| **Método** | `GET` |
| **Path** | `/api/case-mock/clients` |
| **Resumo** | Lista clientes |
| **x-destructive** | `false` |

**Parâmetros**

- `q` (query, string, opcional) — Busca por nome ou telefone
- `groupId` (query, string, opcional) — Filtra por grupo
- `limit` (query, integer, opcional)
- `offset` (query, integer, opcional)

**Request body**

_nenhum_

**Respostas**

- **200**: Pagina de clientes
  - Schema: - `total` (integer, opcional)
- `limit` (integer, opcional)
- `offset` (integer, opcional)
- `items` (array, opcional)
- **401**: API key ausente ou invalida

---

### `clients.reservations`

| Campo | Valor |
|-------|-------|
| **Método** | `GET` |
| **Path** | `/api/case-mock/clients/{clientId}/reservations` |
| **Resumo** | Reservas de um cliente |
| **x-destructive** | `false` |

**Parâmetros**

- `clientId` (path, string, **obrigatório**)

**Request body**

_nenhum_

**Respostas**

- **200**: Reservas
  - Schema: - `total` (integer, opcional)
- `items` (array, opcional)
- **401**: API key ausente ou invalida
- **404**: Recurso nao encontrado

---

### `clients.search`

| Campo | Valor |
|-------|-------|
| **Método** | `GET` |
| **Path** | `/api/case-mock/clients/search` |
| **Resumo** | Busca clientes por telefone ou nome |
| **x-destructive** | `false` |

**Parâmetros**

- `phone` (query, string, opcional)
- `name` (query, string, opcional)

**Request body**

_nenhum_

**Respostas**

- **200**: Resultados
  - Schema: - `total` (integer, opcional)
- `items` (array, opcional)
- **400**: Parametros invalidos
- **401**: API key ausente ou invalida

---

### `clients.topSpenders`

| Campo | Valor |
|-------|-------|
| **Método** | `GET` |
| **Path** | `/api/case-mock/clients/top-spenders` |
| **Resumo** | Clientes que mais gastaram |
| **x-destructive** | `false` |

**Parâmetros**

- `period` (query, string, opcional)
- `minSpent` (query, integer, opcional) — Gasto minimo (em reais)
- `limit` (query, integer, opcional)

**Request body**

_nenhum_

**Respostas**

- **200**: Ranking
  - Schema: - `period` (string, opcional)
- `minSpent` (integer, opcional)
- `total` (integer, opcional)
- `items` (array, opcional)
- **401**: API key ausente ou invalida

---

### `clients.update`

| Campo | Valor |
|-------|-------|
| **Método** | `PATCH` |
| **Path** | `/api/case-mock/clients/{clientId}` |
| **Resumo** | Atualiza campos de um cliente |
| **x-destructive** | `false` |

**Parâmetros**

- `clientId` (path, string, **obrigatório**)

**Request body**

**obrigatório**

- `name` (string, opcional)
- `phone` (string, opcional)
- `email` (string, opcional)
- `cpf` (string, opcional)
- `gender` (string, opcional) (enum: masc, fem)
- `notes` (string, opcional)

**Respostas**

- **200**: Atualizado
  - Schema: `$ref: Client`
- **401**: API key ausente ou invalida
- **404**: Recurso nao encontrado

---


## Reservas

Consulta e gestao de reservas

### `reservations.availability`

| Campo | Valor |
|-------|-------|
| **Método** | `GET` |
| **Path** | `/api/case-mock/reservations/availability` |
| **Resumo** | Disponibilidade por slot numa data |
| **x-destructive** | `false` |

**Parâmetros**

- `date` (query, string, opcional) — YYYY-MM-DD (default: hoje)

**Request body**

_nenhum_

**Respostas**

- **200**: Disponibilidade
  - Schema: `$ref: Availability`
- **400**: Parametros invalidos
- **401**: API key ausente ou invalida

---

### `reservations.cancel` ⚠️ **DESTRUTIVA**

| Campo | Valor |
|-------|-------|
| **Método** | `POST` |
| **Path** | `/api/case-mock/reservations/{id}/cancel` |
| **Resumo** | ⚠️ Cancela uma reserva (irreversivel) |
| **x-destructive** | `true` |

**Parâmetros**

- `id` (path, string, **obrigatório**)

**Request body**

opcional

- `reasonCode` (object, opcional)
- `reasonText` (string, opcional)

**Respostas**

- **200**: Cancelada
  - Schema: `$ref: Reservation`
- **401**: API key ausente ou invalida
- **404**: Recurso nao encontrado
- **409**: Conflito de estado (ex.: reserva ja cancelada)

> ⚠️ Operação destrutiva ou irreversível. Exige confirmação explícita do operador antes da execução pelo agente.

---

### `reservations.confirm`

| Campo | Valor |
|-------|-------|
| **Método** | `POST` |
| **Path** | `/api/case-mock/reservations/{id}/confirm` |
| **Resumo** | Confirma uma reserva |
| **x-destructive** | `false` |

**Parâmetros**

- `id` (path, string, **obrigatório**)

**Request body**

_nenhum_

**Respostas**

- **200**: Confirmada
  - Schema: `$ref: Reservation`
- **401**: API key ausente ou invalida
- **404**: Recurso nao encontrado
- **409**: Conflito de estado (ex.: reserva ja cancelada)

---

### `reservations.create`

| Campo | Valor |
|-------|-------|
| **Método** | `POST` |
| **Path** | `/api/case-mock/reservations` |
| **Resumo** | Cria uma reserva |
| **x-destructive** | `false` |

**Parâmetros**

_nenhum_

**Request body**

**obrigatório**

- `clientId` (string, **obrigatório**)
- `start` (integer, **obrigatório**) — Inicio (timestamp ms)
- `adults` (integer, **obrigatório**)
- `children` (integer, opcional)
- `areaId` (string, opcional) (enum: area_salao, area_varanda, area_mezanino)
- `description` (string, opcional)

**Respostas**

- **201**: Criada (status pending)
  - Schema: `$ref: Reservation`
- **400**: Parametros invalidos
- **401**: API key ausente ou invalida
- **404**: Recurso nao encontrado

---

### `reservations.get`

| Campo | Valor |
|-------|-------|
| **Método** | `GET` |
| **Path** | `/api/case-mock/reservations/{id}` |
| **Resumo** | Detalhe de uma reserva |
| **x-destructive** | `false` |

**Parâmetros**

- `id` (path, string, **obrigatório**)

**Request body**

_nenhum_

**Respostas**

- **200**: Reserva
  - Schema: `$ref: Reservation`
- **401**: API key ausente ou invalida
- **404**: Recurso nao encontrado

---

### `reservations.list`

| Campo | Valor |
|-------|-------|
| **Método** | `GET` |
| **Path** | `/api/case-mock/reservations` |
| **Resumo** | Lista reservas |
| **x-destructive** | `false` |

**Parâmetros**

- `date` (query, string, opcional) — YYYY-MM-DD
- `status` (query, ReservationStatus, opcional)
- `clientId` (query, string, opcional)

**Request body**

_nenhum_

**Respostas**

- **200**: Reservas
  - Schema: - `total` (integer, opcional)
- `items` (array, opcional)
- **401**: API key ausente ou invalida

---

### `reservations.reschedule` ⚠️ **DESTRUTIVA**

| Campo | Valor |
|-------|-------|
| **Método** | `POST` |
| **Path** | `/api/case-mock/reservations/{id}/reschedule` |
| **Resumo** | ⚠️ Remarca uma reserva para novo horario |
| **x-destructive** | `true` |

**Parâmetros**

- `id` (path, string, **obrigatório**)

**Request body**

**obrigatório**

- `start` (integer, **obrigatório**) — Novo inicio (timestamp ms)

**Respostas**

- **200**: Remarcada
  - Schema: `$ref: Reservation`
- **400**: Parametros invalidos
- **401**: API key ausente ou invalida
- **404**: Recurso nao encontrado
- **409**: Conflito de estado (ex.: reserva ja cancelada)

> ⚠️ Operação destrutiva ou irreversível. Exige confirmação explícita do operador antes da execução pelo agente.

---

### `reservations.update`

| Campo | Valor |
|-------|-------|
| **Método** | `PATCH` |
| **Path** | `/api/case-mock/reservations/{id}` |
| **Resumo** | Atualiza campos de uma reserva |
| **x-destructive** | `false` |

**Parâmetros**

- `id` (path, string, **obrigatório**)

**Request body**

**obrigatório**

- `areaId` (string, opcional) (enum: area_salao, area_varanda, area_mezanino)
- `adults` (integer, opcional)
- `children` (integer, opcional)
- `tableId` (string, opcional)
- `description` (string, opcional)

**Respostas**

- **200**: Atualizada
  - Schema: `$ref: Reservation`
- **400**: Parametros invalidos
- **401**: API key ausente ou invalida
- **404**: Recurso nao encontrado

---


## Pedidos

Operacoes de Pedidos

### `orders.cancel` ⚠️ **DESTRUTIVA**

| Campo | Valor |
|-------|-------|
| **Método** | `POST` |
| **Path** | `/api/case-mock/orders/{id}/cancel` |
| **Resumo** | ⚠️ Cancela um pedido (irreversivel). |
| **x-destructive** | `true` |

**Parâmetros**

_nenhum_

**Request body**

_nenhum_

**Respostas**

- **200**: OK
- **400**: Parametros invalidos
- **401**: API key ausente ou invalida
- **404**: Recurso nao encontrado

> ⚠️ Operação destrutiva ou irreversível. Exige confirmação explícita do operador antes da execução pelo agente.

---

### `orders.create`

| Campo | Valor |
|-------|-------|
| **Método** | `POST` |
| **Path** | `/api/case-mock/orders` |
| **Resumo** | Cria pedido (items[{productId,quantity}], type, clientId, paymentMethod). |
| **x-destructive** | `false` |

**Parâmetros**

_nenhum_

**Request body**

_nenhum_

**Respostas**

- **200**: OK
- **400**: Parametros invalidos
- **401**: API key ausente ou invalida
- **404**: Recurso nao encontrado

---

### `orders.get`

| Campo | Valor |
|-------|-------|
| **Método** | `GET` |
| **Path** | `/api/case-mock/orders/{id}` |
| **Resumo** | Detalhe de um pedido. |
| **x-destructive** | `false` |

**Parâmetros**

_nenhum_

**Request body**

_nenhum_

**Respostas**

- **200**: OK
- **400**: Parametros invalidos
- **401**: API key ausente ou invalida
- **404**: Recurso nao encontrado

---

### `orders.list`

| Campo | Valor |
|-------|-------|
| **Método** | `GET` |
| **Path** | `/api/case-mock/orders` |
| **Resumo** | Lista pedidos (filtros: date, status, type, clientId, limit, offset). |
| **x-destructive** | `false` |

**Parâmetros**

_nenhum_

**Request body**

_nenhum_

**Respostas**

- **200**: OK
- **400**: Parametros invalidos
- **401**: API key ausente ou invalida
- **404**: Recurso nao encontrado

---

### `orders.stats`

| Campo | Valor |
|-------|-------|
| **Método** | `GET` |
| **Path** | `/api/case-mock/orders/stats` |
| **Resumo** | Estatisticas de pedidos no periodo (periodStart, periodEnd em ms). |
| **x-destructive** | `false` |

**Parâmetros**

_nenhum_

**Request body**

_nenhum_

**Respostas**

- **200**: OK
- **400**: Parametros invalidos
- **401**: API key ausente ou invalida
- **404**: Recurso nao encontrado

---

### `orders.updateStatus`

| Campo | Valor |
|-------|-------|
| **Método** | `PATCH` |
| **Path** | `/api/case-mock/orders/{id}/status` |
| **Resumo** | Atualiza status do pedido (body: status). |
| **x-destructive** | `false` |

**Parâmetros**

_nenhum_

**Request body**

_nenhum_

**Respostas**

- **200**: OK
- **400**: Parametros invalidos
- **401**: API key ausente ou invalida
- **404**: Recurso nao encontrado

---


## Cupons

Operacoes de Cupons

### `coupons.analytics`

| Campo | Valor |
|-------|-------|
| **Método** | `GET` |
| **Path** | `/api/case-mock/coupons/{id}/analytics` |
| **Resumo** | Metricas do cupom (gerados, usados, taxa de uso). |
| **x-destructive** | `false` |

**Parâmetros**

_nenhum_

**Request body**

_nenhum_

**Respostas**

- **200**: OK
- **400**: Parametros invalidos
- **401**: API key ausente ou invalida
- **404**: Recurso nao encontrado

---

### `coupons.assignGroup`

| Campo | Valor |
|-------|-------|
| **Método** | `POST` |
| **Path** | `/api/case-mock/coupons/{id}/assign-group` |
| **Resumo** | Gera instancias do cupom para cada cliente de um grupo (body: groupId). |
| **x-destructive** | `false` |

**Parâmetros**

_nenhum_

**Request body**

_nenhum_

**Respostas**

- **200**: OK
- **400**: Parametros invalidos
- **401**: API key ausente ou invalida
- **404**: Recurso nao encontrado

---

### `coupons.create`

| Campo | Valor |
|-------|-------|
| **Método** | `POST` |
| **Path** | `/api/case-mock/coupons` |
| **Resumo** | Cria cupom (name, type, benefitText). |
| **x-destructive** | `false` |

**Parâmetros**

_nenhum_

**Request body**

_nenhum_

**Respostas**

- **200**: OK
- **400**: Parametros invalidos
- **401**: API key ausente ou invalida
- **404**: Recurso nao encontrado

---

### `coupons.deactivate` ⚠️ **DESTRUTIVA**

| Campo | Valor |
|-------|-------|
| **Método** | `POST` |
| **Path** | `/api/case-mock/coupons/{id}/deactivate` |
| **Resumo** | ⚠️ Desativa um cupom (irreversivel). |
| **x-destructive** | `true` |

**Parâmetros**

_nenhum_

**Request body**

_nenhum_

**Respostas**

- **200**: OK
- **400**: Parametros invalidos
- **401**: API key ausente ou invalida
- **404**: Recurso nao encontrado

> ⚠️ Operação destrutiva ou irreversível. Exige confirmação explícita do operador antes da execução pelo agente.

---

### `coupons.get`

| Campo | Valor |
|-------|-------|
| **Método** | `GET` |
| **Path** | `/api/case-mock/coupons/{id}` |
| **Resumo** | Detalhe de um cupom. |
| **x-destructive** | `false` |

**Parâmetros**

_nenhum_

**Request body**

_nenhum_

**Respostas**

- **200**: OK
- **400**: Parametros invalidos
- **401**: API key ausente ou invalida
- **404**: Recurso nao encontrado

---

### `coupons.instances`

| Campo | Valor |
|-------|-------|
| **Método** | `GET` |
| **Path** | `/api/case-mock/coupons/{id}/instances` |
| **Resumo** | Lista instancias/codigos do cupom (filtro: state). |
| **x-destructive** | `false` |

**Parâmetros**

_nenhum_

**Request body**

_nenhum_

**Respostas**

- **200**: OK
- **400**: Parametros invalidos
- **401**: API key ausente ou invalida
- **404**: Recurso nao encontrado

---

### `coupons.list`

| Campo | Valor |
|-------|-------|
| **Método** | `GET` |
| **Path** | `/api/case-mock/coupons` |
| **Resumo** | Lista cupons (filtro: status). |
| **x-destructive** | `false` |

**Parâmetros**

_nenhum_

**Request body**

_nenhum_

**Respostas**

- **200**: OK
- **400**: Parametros invalidos
- **401**: API key ausente ou invalida
- **404**: Recurso nao encontrado

---

### `coupons.update`

| Campo | Valor |
|-------|-------|
| **Método** | `PATCH` |
| **Path** | `/api/case-mock/coupons/{id}` |
| **Resumo** | Atualiza campos de um cupom. |
| **x-destructive** | `false` |

**Parâmetros**

_nenhum_

**Request body**

_nenhum_

**Respostas**

- **200**: OK
- **400**: Parametros invalidos
- **401**: API key ausente ou invalida
- **404**: Recurso nao encontrado

---


## Promoções

Operacoes de Promoções

### `promotions.analytics`

| Campo | Valor |
|-------|-------|
| **Método** | `GET` |
| **Path** | `/api/case-mock/promotions/{id}/analytics` |
| **Resumo** | Metricas de uso da promocao. |
| **x-destructive** | `false` |

**Parâmetros**

_nenhum_

**Request body**

_nenhum_

**Respostas**

- **200**: OK
- **400**: Parametros invalidos
- **401**: API key ausente ou invalida
- **404**: Recurso nao encontrado

---

### `promotions.create`

| Campo | Valor |
|-------|-------|
| **Método** | `POST` |
| **Path** | `/api/case-mock/promotions` |
| **Resumo** | Cria promocao (name, discountType, discountValue, validFrom/Until). |
| **x-destructive** | `false` |

**Parâmetros**

_nenhum_

**Request body**

_nenhum_

**Respostas**

- **200**: OK
- **400**: Parametros invalidos
- **401**: API key ausente ou invalida
- **404**: Recurso nao encontrado

---

### `promotions.delete` ⚠️ **DESTRUTIVA**

| Campo | Valor |
|-------|-------|
| **Método** | `DELETE` |
| **Path** | `/api/case-mock/promotions/{id}` |
| **Resumo** | ⚠️ Remove uma promocao (irreversivel). |
| **x-destructive** | `true` |

**Parâmetros**

_nenhum_

**Request body**

_nenhum_

**Respostas**

- **200**: OK
- **400**: Parametros invalidos
- **401**: API key ausente ou invalida
- **404**: Recurso nao encontrado

> ⚠️ Operação destrutiva ou irreversível. Exige confirmação explícita do operador antes da execução pelo agente.

---

### `promotions.get`

| Campo | Valor |
|-------|-------|
| **Método** | `GET` |
| **Path** | `/api/case-mock/promotions/{id}` |
| **Resumo** | Detalhe de uma promocao. |
| **x-destructive** | `false` |

**Parâmetros**

_nenhum_

**Request body**

_nenhum_

**Respostas**

- **200**: OK
- **400**: Parametros invalidos
- **401**: API key ausente ou invalida
- **404**: Recurso nao encontrado

---

### `promotions.list`

| Campo | Valor |
|-------|-------|
| **Método** | `GET` |
| **Path** | `/api/case-mock/promotions` |
| **Resumo** | Lista promocoes (filtros: status, discountType). |
| **x-destructive** | `false` |

**Parâmetros**

_nenhum_

**Request body**

_nenhum_

**Respostas**

- **200**: OK
- **400**: Parametros invalidos
- **401**: API key ausente ou invalida
- **404**: Recurso nao encontrado

---

### `promotions.update`

| Campo | Valor |
|-------|-------|
| **Método** | `PUT` |
| **Path** | `/api/case-mock/promotions/{id}` |
| **Resumo** | Atualiza campos de uma promocao. |
| **x-destructive** | `false` |

**Parâmetros**

_nenhum_

**Request body**

_nenhum_

**Respostas**

- **200**: OK
- **400**: Parametros invalidos
- **401**: API key ausente ou invalida
- **404**: Recurso nao encontrado

---


## Delivery

Operacoes de Delivery

### `delivery.createPause` ⚠️ **DESTRUTIVA**

| Campo | Valor |
|-------|-------|
| **Método** | `POST` |
| **Path** | `/api/case-mock/delivery/pauses` |
| **Resumo** | ⚠️ Cria uma pausa de delivery (interrompe pedidos). |
| **x-destructive** | `true` |

**Parâmetros**

_nenhum_

**Request body**

_nenhum_

**Respostas**

- **200**: OK
- **400**: Parametros invalidos
- **401**: API key ausente ou invalida
- **404**: Recurso nao encontrado

> ⚠️ Operação destrutiva ou irreversível. Exige confirmação explícita do operador antes da execução pelo agente.

---

### `delivery.currentPause`

| Campo | Valor |
|-------|-------|
| **Método** | `GET` |
| **Path** | `/api/case-mock/delivery/pauses/current` |
| **Resumo** | Pausa de delivery ativa no momento. |
| **x-destructive** | `false` |

**Parâmetros**

_nenhum_

**Request body**

_nenhum_

**Respostas**

- **200**: OK
- **400**: Parametros invalidos
- **401**: API key ausente ou invalida
- **404**: Recurso nao encontrado

---

### `delivery.endPause`

| Campo | Valor |
|-------|-------|
| **Método** | `DELETE` |
| **Path** | `/api/case-mock/delivery/pauses/{id}` |
| **Resumo** | Encerra uma pausa de delivery. |
| **x-destructive** | `false` |

**Parâmetros**

_nenhum_

**Request body**

_nenhum_

**Respostas**

- **200**: OK
- **400**: Parametros invalidos
- **401**: API key ausente ou invalida
- **404**: Recurso nao encontrado

---

### `delivery.getConfig`

| Campo | Valor |
|-------|-------|
| **Método** | `GET` |
| **Path** | `/api/case-mock/delivery/config` |
| **Resumo** | Config de delivery (taxas, minimo, agendamento). |
| **x-destructive** | `false` |

**Parâmetros**

_nenhum_

**Request body**

_nenhum_

**Respostas**

- **200**: OK
- **400**: Parametros invalidos
- **401**: API key ausente ou invalida
- **404**: Recurso nao encontrado

---

### `delivery.neighborhoods`

| Campo | Valor |
|-------|-------|
| **Método** | `GET` |
| **Path** | `/api/case-mock/delivery/neighborhoods` |
| **Resumo** | Lista bairros atendidos e taxas. |
| **x-destructive** | `false` |

**Parâmetros**

_nenhum_

**Request body**

_nenhum_

**Respostas**

- **200**: OK
- **400**: Parametros invalidos
- **401**: API key ausente ou invalida
- **404**: Recurso nao encontrado

---

### `delivery.updateConfig`

| Campo | Valor |
|-------|-------|
| **Método** | `PUT` |
| **Path** | `/api/case-mock/delivery/config` |
| **Resumo** | Atualiza config de delivery. |
| **x-destructive** | `false` |

**Parâmetros**

_nenhum_

**Request body**

_nenhum_

**Respostas**

- **200**: OK
- **400**: Parametros invalidos
- **401**: API key ausente ou invalida
- **404**: Recurso nao encontrado

---


## iFood

Operacoes de iFood

### `ifood.cancel` ⚠️ **DESTRUTIVA**

| Campo | Valor |
|-------|-------|
| **Método** | `POST` |
| **Path** | `/api/case-mock/ifood/orders/{id}/cancel` |
| **Resumo** | ⚠️ Solicita cancelamento de um pedido iFood (irreversivel). |
| **x-destructive** | `true` |

**Parâmetros**

_nenhum_

**Request body**

_nenhum_

**Respostas**

- **200**: OK
- **400**: Parametros invalidos
- **401**: API key ausente ou invalida
- **404**: Recurso nao encontrado

> ⚠️ Operação destrutiva ou irreversível. Exige confirmação explícita do operador antes da execução pelo agente.

---

### `ifood.confirm`

| Campo | Valor |
|-------|-------|
| **Método** | `POST` |
| **Path** | `/api/case-mock/ifood/orders/{id}/confirm` |
| **Resumo** | Confirma um pedido iFood (PENDING -> CONFIRMED). |
| **x-destructive** | `false` |

**Parâmetros**

_nenhum_

**Request body**

_nenhum_

**Respostas**

- **200**: OK
- **400**: Parametros invalidos
- **401**: API key ausente ou invalida
- **404**: Recurso nao encontrado

---

### `ifood.dispatch`

| Campo | Valor |
|-------|-------|
| **Método** | `POST` |
| **Path** | `/api/case-mock/ifood/orders/{id}/dispatch` |
| **Resumo** | Despacha um pedido iFood para entrega. |
| **x-destructive** | `false` |

**Parâmetros**

_nenhum_

**Request body**

_nenhum_

**Respostas**

- **200**: OK
- **400**: Parametros invalidos
- **401**: API key ausente ou invalida
- **404**: Recurso nao encontrado

---

### `ifood.get`

| Campo | Valor |
|-------|-------|
| **Método** | `GET` |
| **Path** | `/api/case-mock/ifood/orders/{id}` |
| **Resumo** | Detalhe de um pedido iFood. |
| **x-destructive** | `false` |

**Parâmetros**

_nenhum_

**Request body**

_nenhum_

**Respostas**

- **200**: OK
- **400**: Parametros invalidos
- **401**: API key ausente ou invalida
- **404**: Recurso nao encontrado

---

### `ifood.list`

| Campo | Valor |
|-------|-------|
| **Método** | `GET` |
| **Path** | `/api/case-mock/ifood/orders` |
| **Resumo** | Lista pedidos iFood (filtros: date, status, limit, offset). |
| **x-destructive** | `false` |

**Parâmetros**

_nenhum_

**Request body**

_nenhum_

**Respostas**

- **200**: OK
- **400**: Parametros invalidos
- **401**: API key ausente ou invalida
- **404**: Recurso nao encontrado

---

### `ifood.merchants`

| Campo | Valor |
|-------|-------|
| **Método** | `GET` |
| **Path** | `/api/case-mock/ifood/merchants` |
| **Resumo** | Lista merchants iFood da loja. |
| **x-destructive** | `false` |

**Parâmetros**

_nenhum_

**Request body**

_nenhum_

**Respostas**

- **200**: OK
- **400**: Parametros invalidos
- **401**: API key ausente ou invalida
- **404**: Recurso nao encontrado

---


## Loja

Operacoes de Loja

### `store.features`

| Campo | Valor |
|-------|-------|
| **Método** | `GET` |
| **Path** | `/api/case-mock/store/features` |
| **Resumo** | Feature flags / integracoes ativas da loja. |
| **x-destructive** | `false` |

**Parâmetros**

_nenhum_

**Request body**

_nenhum_

**Respostas**

- **200**: OK
- **400**: Parametros invalidos
- **401**: API key ausente ou invalida
- **404**: Recurso nao encontrado

---

### `store.get`

| Campo | Valor |
|-------|-------|
| **Método** | `GET` |
| **Path** | `/api/case-mock/store` |
| **Resumo** | Dados da loja (nome, endereco, plano, pagamentos). |
| **x-destructive** | `false` |

**Parâmetros**

_nenhum_

**Request body**

_nenhum_

**Respostas**

- **200**: OK
- **400**: Parametros invalidos
- **401**: API key ausente ou invalida
- **404**: Recurso nao encontrado

---

### `store.getHours`

| Campo | Valor |
|-------|-------|
| **Método** | `GET` |
| **Path** | `/api/case-mock/store/hours` |
| **Resumo** | Horarios de funcionamento por dia. |
| **x-destructive** | `false` |

**Parâmetros**

_nenhum_

**Request body**

_nenhum_

**Respostas**

- **200**: OK
- **400**: Parametros invalidos
- **401**: API key ausente ou invalida
- **404**: Recurso nao encontrado

---

### `store.members`

| Campo | Valor |
|-------|-------|
| **Método** | `GET` |
| **Path** | `/api/case-mock/store/members` |
| **Resumo** | Lista membros/equipe e papeis. |
| **x-destructive** | `false` |

**Parâmetros**

_nenhum_

**Request body**

_nenhum_

**Respostas**

- **200**: OK
- **400**: Parametros invalidos
- **401**: API key ausente ou invalida
- **404**: Recurso nao encontrado

---

### `store.update`

| Campo | Valor |
|-------|-------|
| **Método** | `PUT` |
| **Path** | `/api/case-mock/store` |
| **Resumo** | Atualiza dados da loja. |
| **x-destructive** | `false` |

**Parâmetros**

_nenhum_

**Request body**

_nenhum_

**Respostas**

- **200**: OK
- **400**: Parametros invalidos
- **401**: API key ausente ou invalida
- **404**: Recurso nao encontrado

---

### `store.updateHours`

| Campo | Valor |
|-------|-------|
| **Método** | `PUT` |
| **Path** | `/api/case-mock/store/hours` |
| **Resumo** | Atualiza horarios (body: workingHours). |
| **x-destructive** | `false` |

**Parâmetros**

_nenhum_

**Request body**

_nenhum_

**Respostas**

- **200**: OK
- **400**: Parametros invalidos
- **401**: API key ausente ou invalida
- **404**: Recurso nao encontrado

---


## Analytics

Operacoes de Analytics

### `analytics.conversations`

| Campo | Valor |
|-------|-------|
| **Método** | `GET` |
| **Path** | `/api/case-mock/analytics/conversations` |
| **Resumo** | Metricas de conversas (IA vs humano) no periodo. |
| **x-destructive** | `false` |

**Parâmetros**

_nenhum_

**Request body**

_nenhum_

**Respostas**

- **200**: OK
- **400**: Parametros invalidos
- **401**: API key ausente ou invalida
- **404**: Recurso nao encontrado

---

### `analytics.couponReturns`

| Campo | Valor |
|-------|-------|
| **Método** | `GET` |
| **Path** | `/api/case-mock/analytics/coupon-returns` |
| **Resumo** | Retorno de cupons no periodo (gerados, usados). |
| **x-destructive** | `false` |

**Parâmetros**

_nenhum_

**Request body**

_nenhum_

**Respostas**

- **200**: OK
- **400**: Parametros invalidos
- **401**: API key ausente ou invalida
- **404**: Recurso nao encontrado

---

### `analytics.orders`

| Campo | Valor |
|-------|-------|
| **Método** | `GET` |
| **Path** | `/api/case-mock/analytics/orders` |
| **Resumo** | Metricas de pedidos no periodo. |
| **x-destructive** | `false` |

**Parâmetros**

_nenhum_

**Request body**

_nenhum_

**Respostas**

- **200**: OK
- **400**: Parametros invalidos
- **401**: API key ausente ou invalida
- **404**: Recurso nao encontrado

---

### `analytics.reservations`

| Campo | Valor |
|-------|-------|
| **Método** | `GET` |
| **Path** | `/api/case-mock/analytics/reservations` |
| **Resumo** | Metricas de reservas no periodo (no-show rate). |
| **x-destructive** | `false` |

**Parâmetros**

_nenhum_

**Request body**

_nenhum_

**Respostas**

- **200**: OK
- **400**: Parametros invalidos
- **401**: API key ausente ou invalida
- **404**: Recurso nao encontrado

---

### `analytics.revenue`

| Campo | Valor |
|-------|-------|
| **Método** | `GET` |
| **Path** | `/api/case-mock/analytics/revenue` |
| **Resumo** | Receita no periodo (periodStart, periodEnd em ms) + por dia. |
| **x-destructive** | `false` |

**Parâmetros**

_nenhum_

**Request body**

_nenhum_

**Respostas**

- **200**: OK
- **400**: Parametros invalidos
- **401**: API key ausente ou invalida
- **404**: Recurso nao encontrado

---

### `analytics.topItems`

| Campo | Valor |
|-------|-------|
| **Método** | `GET` |
| **Path** | `/api/case-mock/analytics/top-items` |
| **Resumo** | Itens mais vendidos no periodo (limit). |
| **x-destructive** | `false` |

**Parâmetros**

_nenhum_

**Request body**

_nenhum_

**Respostas**

- **200**: OK
- **400**: Parametros invalidos
- **401**: API key ausente ou invalida
- **404**: Recurso nao encontrado

---

## Operações destrutivas (resumo)

Total: 7

| operationId | Método | Path | Resumo |
|-------------|--------|------|--------|
| `coupons.deactivate` | `POST` | `/api/case-mock/coupons/{id}/deactivate` | ⚠️ Desativa um cupom (irreversivel). |
| `delivery.createPause` | `POST` | `/api/case-mock/delivery/pauses` | ⚠️ Cria uma pausa de delivery (interrompe pedidos). |
| `ifood.cancel` | `POST` | `/api/case-mock/ifood/orders/{id}/cancel` | ⚠️ Solicita cancelamento de um pedido iFood (irreversivel). |
| `orders.cancel` | `POST` | `/api/case-mock/orders/{id}/cancel` | ⚠️ Cancela um pedido (irreversivel). |
| `promotions.delete` | `DELETE` | `/api/case-mock/promotions/{id}` | ⚠️ Remove uma promocao (irreversivel). |
| `reservations.cancel` | `POST` | `/api/case-mock/reservations/{id}/cancel` | ⚠️ Cancela uma reserva (irreversivel) |
| `reservations.reschedule` | `POST` | `/api/case-mock/reservations/{id}/reschedule` | ⚠️ Remarca uma reserva para novo horario |
