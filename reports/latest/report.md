# Relatório de eval — 2026-06-13T19-09-27-676Z

**Início:** 2026-06-13T19:09:27.678Z
**Fim:** 2026-06-13T19:09:44.039Z
**Duração:** 16s
**Trials por caso:** 3
**Juiz LLM:** não
**Pass rate:** 100% (3/3)

## Resumo por caso

- **delivery-orders-yesterday:** 100% (3/3)



## Aprovados (3)

### delivery-orders-yesterday — trial 1
**Pergunta:** Quantos pedidos de delivery entraram ontem?
**Resposta:** Ontem, foram registrados 29 pedidos de delivery.
**Execução:**
- **orders.stats** (1): ok
    dados: {"periodStart":1778785772946,"periodEnd":1781377772946,"totalOrders":66,"concludedOrders":57,"revenue":648300,"averageTicket":11374,"byStatus":{"CONCLUDED":55,"CANCELLED":4,"CONFIRMED":3,"DISPATCHED":1,"DELIVERED":2,"READY_FOR_PICKUP":1},"byType":{"INDOOR":17,"TAKEOUT":20,"DELIVERY":29}}
### delivery-orders-yesterday — trial 2
**Pergunta:** Quantos pedidos de delivery entraram ontem?
**Resposta:** Ontem, foram registrados 29 pedidos de delivery.
**Execução:**
- **orders.stats** (fetch_orders_stats): ok
    dados: {"periodStart":1778785778801,"periodEnd":1781377778801,"totalOrders":66,"concludedOrders":57,"revenue":648300,"averageTicket":11374,"byStatus":{"CONCLUDED":55,"CANCELLED":4,"CONFIRMED":3,"DISPATCHED":1,"DELIVERED":2,"READY_FOR_PICKUP":1},"byType":{"INDOOR":17,"TAKEOUT":20,"DELIVERY":29}}
### delivery-orders-yesterday — trial 3
**Pergunta:** Quantos pedidos de delivery entraram ontem?
**Resposta:** Ontem, foram registrados 29 pedidos de delivery.
**Execução:**
- **orders.stats** (step1): ok
    dados: {"periodStart":1778785783711,"periodEnd":1781377783711,"totalOrders":66,"concludedOrders":57,"revenue":648300,"averageTicket":11374,"byStatus":{"CONCLUDED":55,"CANCELLED":4,"CONFIRMED":3,"DISPATCHED":1,"DELIVERED":2,"READY_FOR_PICKUP":1},"byType":{"INDOOR":17,"TAKEOUT":20,"DELIVERY":29}}

## Reprovados (0)

_Nenhum trial reprovado._
