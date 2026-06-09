import { z } from "zod";
import type { AgentTool } from "../../types/tool.js";

function createMockTool<TInput, TOutput>(config: {
  name: string;
  description: string;
  domain: string;
  destructive: boolean;
  inputSchema: z.ZodType<TInput>;
  mockResult: TOutput;
}): AgentTool<TInput, TOutput> {
  return {
    metadata: {
      name: config.name,
      description: config.description,
      domain: config.domain,
      destructive: config.destructive,
      requiredConfirmation: config.destructive,
    },
    inputSchema: config.inputSchema,
    execute: async () => ({
      success: true,
      data: config.mockResult,
    }),
  };
}

export const mockTools = [
  createMockTool({
    name: "list_reservations",
    description: "Lista reservas por data ou período",
    domain: "reservas",
    destructive: false,
    inputSchema: z.object({
      date: z.string().optional(),
      period: z.enum(["lunch", "dinner", "all"]).optional(),
    }),
    mockResult: { reservations: [], availableSeats: 0 },
  }),
  createMockTool({
    name: "reschedule_reservation",
    description: "Remarca uma reserva existente para nova data e horário",
    domain: "reservas",
    destructive: true,
    inputSchema: z.object({
      reservationId: z.string(),
      newDate: z.string(),
      newTime: z.string(),
    }),
    mockResult: { updated: true },
  }),
  createMockTool({
    name: "list_customers",
    description: "Lista clientes com filtros de segmentação",
    domain: "clientes",
    destructive: false,
    inputSchema: z.object({
      minSpend: z.number().optional(),
      inactiveDays: z.number().optional(),
      neverUsedCoupon: z.boolean().optional(),
    }),
    mockResult: { customers: [] },
  }),
  createMockTool({
    name: "create_coupon",
    description: "Cria um cupom de desconto",
    domain: "cupons",
    destructive: false,
    inputSchema: z.object({
      discountPercent: z.number().min(1).max(100),
      name: z.string().optional(),
    }),
    mockResult: { couponId: "mock-coupon-id" },
  }),
  createMockTool({
    name: "create_campaign",
    description: "Cria uma campanha de marketing",
    domain: "promocoes",
    destructive: false,
    inputSchema: z.object({
      name: z.string(),
      targetSegment: z.string(),
      couponId: z.string().optional(),
    }),
    mockResult: { campaignId: "mock-campaign-id" },
  }),
  createMockTool({
    name: "remove_menu_item",
    description: "Remove um item do cardápio da loja",
    domain: "loja",
    destructive: true,
    inputSchema: z.object({
      itemName: z.string(),
    }),
    mockResult: { removed: true },
  }),
  createMockTool({
    name: "get_analytics_report",
    description: "Obtém relatórios analíticos de clientes e vendas",
    domain: "analytics",
    destructive: false,
    inputSchema: z.object({
      reportType: z.string(),
      periodDays: z.number().optional(),
    }),
    mockResult: { rows: [] },
  }),
  createMockTool({
    name: "cancel_reservation",
    description: "Cancela uma reserva existente",
    domain: "reservas",
    destructive: true,
    inputSchema: z.object({
      reservationId: z.string(),
    }),
    mockResult: { cancelled: true },
  }),
] as AgentTool[];
