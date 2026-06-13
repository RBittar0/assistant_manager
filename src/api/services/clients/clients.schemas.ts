import { z } from "zod";

export const listSchema = z.object({
  q: z.string().optional(),
  groupId: z.string().optional(),
  limit: z.number().optional(),
  offset: z.number().optional(),
});

export const createSchema = z.object({
  name: z.string(),
  phone: z.string(),
  email: z.string().optional(),
  cpf: z.string().optional(),
  gender: z.enum(["masc", "fem"]).optional(),
  notes: z.string().optional(),
});

export const searchSchema = z.object({
  phone: z.string().optional(),
  name: z.string().optional(),
});

export const topSpendersSchema = z.object({
  period: z.enum(["month", "all"]).optional(),
  minSpent: z.number().optional(),
  limit: z.number().optional(),
});

export const inactiveSchema = z.object({
  days: z.number().optional(),
});

export const getSchema = z.object({
  id: z.string(),
});

export const updateSchema = z.object({
  id: z.string(),
  name: z.string().optional(),
  phone: z.string().optional(),
  email: z.string().optional(),
  cpf: z.string().optional(),
  gender: z.enum(["masc", "fem"]).optional(),
  notes: z.string().optional(),
  clientGroupIds: z.array(z.string()).optional(),
});

export const insightsSchema = z.object({
  id: z.string(),
});

export const reservationsSchema = z.object({
  id: z.string(),
});

export const clientGroupRulesSchema = z.object({
  inactiveDays: z.number().optional(),
  hasReservation: z.boolean().optional(),
  hasUpcomingReservation: z.boolean().optional(),
  minSpentTotal: z.number().optional(),
  minSpentThisMonth: z.number().optional(),
  minCouponsUsed: z.number().optional(),
  birthdayMonth: z.number().min(1).max(12).optional(),
});

export const listGroupsSchema = z.object({});

export const createGroupSchema = z.object({
  name: z.string(),
  description: z.string().optional(),
  rules: clientGroupRulesSchema.optional(),
});

export const addGroupMembersSchema = z.object({
  groupId: z.string(),
  clientIds: z.array(z.string()).min(1),
});

export type listInput = z.infer<typeof listSchema>;
export type createInput = z.infer<typeof createSchema>;
export type searchInput = z.infer<typeof searchSchema>;
export type topSpendersInput = z.infer<typeof topSpendersSchema>;
export type inactiveInput = z.infer<typeof inactiveSchema>;
export type getInput = z.infer<typeof getSchema>;
export type updateInput = z.infer<typeof updateSchema>;
export type insightsInput = z.infer<typeof insightsSchema>;
export type reservationsInput = z.infer<typeof reservationsSchema>;
export type listGroupsInput = z.infer<typeof listGroupsSchema>;
export type createGroupInput = z.infer<typeof createGroupSchema>;
export type addGroupMembersInput = z.infer<typeof addGroupMembersSchema>;
